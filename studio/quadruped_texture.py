"""Bake colors for quadrupeds, keeping head and body samples separate."""
import math
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter1d

from boss_texture import depth_buffer

DIRECTIONS = (
    ('front', 0, 1, 2, 1, False), ('side', 2, 1, 0, 1, True),
    ('side', 2, 1, 0, -1, True), ('back', 0, 1, 2, -1, True),
    ('top', 0, 2, 1, 1, False),
)


def head_boundary(side_reference):
    side = np.asarray(side_reference.resize((256, 256)))[..., 3] > 96
    thickness = gaussian_filter1d(side.sum(axis=0).astype(float), 4)
    shoulder = np.argmax(thickness[64:144]) + 64
    return float(np.clip(shoulder/255-.10, .24, .38))


def head_region(x, y, boundary):
    # The shoulder rises behind the muzzle. Pull the boundary forward near the
    # top of the silhouette so the high shoulder stays part of the torso.
    return x < boundary - .10*np.clip((y-.64)/.36, 0, 1)


def source_region(view, x, y, boundary):
    if view == 'side':
        return head_region(x, y, boundary)
    if view == 'top':
        return y > 1-boundary
    return np.ones_like(x, dtype=bool) if view == 'front' else np.zeros_like(x, dtype=bool)


def valid_pixels(reference, view, boundary):
    rgba = np.asarray(reference.resize((256,256),Image.Resampling.LANCZOS))
    x,y = np.meshgrid(np.linspace(0,1,256),np.linspace(1,0,256))
    mask = source_region(view,x,y,boundary)
    color_maps = []
    for head in (False,True):
        valid = (rgba[...,3]>96)&(head==mask)
        if not valid.any():
            color_maps.append(None)
            continue
        nearest = distance_transform_edt(~valid,return_distances=False,return_indices=True)
        color_maps.append(rgba[nearest[0],nearest[1],:3])
    return color_maps


def bake_regions(mesh, xyz, references, boundary=None):
    if boundary is None:
        boundary = head_boundary(references['side'])
    faces = np.clip(xyz.reshape(-1,3,3),0,1)
    side_x, side_y = 1-faces[...,2], faces[...,1]
    head = head_region(side_x.mean(axis=1),side_y.mean(axis=1),boundary)
    maps = {key:valid_pixels(ref,key,boundary) for key,ref in references.items()}
    prepared = []
    for view,horiz,vert,axis,sign,flip in DIRECTIONS:
        u = 1-faces[...,horiz] if flip else faces[...,horiz]
        v = faces[...,vert]
        projected = np.stack((u,v,faces[...,axis]*sign),axis=-1)
        depth = depth_buffer(projected,192)
        samples = (projected+projected.mean(axis=1,keepdims=True))*.5
        points = np.rint(samples[...,:2]*191).astype(int)
        visible = (samples[...,2]>=depth[points[...,1],points[...,0]]-.025).mean(axis=1)
        direction = mesh.vertex_normals[mesh.faces][:,:,axis]*sign
        prepared.append((view,u,v,visible,direction,depth if view == 'top' else None))

    count = len(faces)
    tile = 24
    columns = math.ceil(math.sqrt(count))
    rows = math.ceil(count/columns)
    atlas = np.zeros((rows*tile,columns*tile,3),dtype=np.uint8)
    coords = np.arange(tile)+.5
    dx,dy = np.meshgrid((coords-3)/(tile-6),(coords-3)/(tile-6))
    weights = np.stack((1-dx-dy,dx,dy),axis=-1).clip(0,1)
    weights /= weights.sum(axis=-1,keepdims=True)
    neutral = np.array([np.median(table.reshape(-1,3),axis=0) for table in maps['side']])
    fallback = neutral[head.astype(int)]
    top_alpha = np.asarray(references['top'].resize((256,256),Image.Resampling.LANCZOS))[...,3]
    for start in range(0,count,96):
        end = min(start+96,count)
        color_sum = np.zeros((end-start,tile,tile,3),dtype=np.float32)
        total = np.zeros((end-start,tile,tile),dtype=np.float32)
        region = head[start:end]
        top_layer = np.zeros_like(color_sum)
        top_opacity = np.zeros_like(total)
        for view,u,v,visible,normal,depth in prepared:
            xp = np.einsum('fV,yxV->fyx',u[start:end],weights)
            yp = np.einsum('fV,yxV->fyx',v[start:end],weights)
            px,py = np.rint(xp*255).astype(int),np.rint((1-yp)*255).astype(int)
            facing = np.einsum('fV,yxV->fyx',normal[start:end],weights).clip(0,1)
            same = source_region(view,xp,yp,boundary)==region[:,None,None]
            if view == 'top':
                x_depth = np.rint(xp*191).astype(int)
                y_depth = np.rint(yp*191).astype(int)
                height = np.einsum('fV,yxV->fyx',faces[start:end,:,1],weights)
                in_front = height >= depth[y_depth,x_depth]-.018
                angle = np.clip((facing-.22)/.46,0,1)
                coverage = np.clip((top_alpha[py,px].astype(float)-96)/140,0,1)
                top_opacity = angle**2*(3-2*angle)*coverage*same*in_front
                for is_head,table in zip((False,True),maps[view]):
                    selected = region==is_head
                    if table is None:
                        top_opacity[selected] = 0
                    else:
                        top_layer[selected] = table[py[selected],px[selected]]
                continue

            score = facing**2 * visible[start:end,None,None]
            score *= np.where(same,1,.06)
            score *= {'front':.65,'side':1.,'back':.72}[view]
            for is_head, table in zip((False,True),maps[view]):
                if table is None:
                    continue
                selected = region==is_head
                strength = score[selected]
                color_sum[selected] += table[py[selected],px[selected]]*strength[...,None]
                total[selected] += strength
        result = np.broadcast_to(fallback[start:end,None,None,:],color_sum.shape).copy()
        np.divide(color_sum,total[...,None],out=result,where=total[...,None]>.006)
        result = result * (1-top_opacity[...,None]) + top_layer * top_opacity[...,None]
        for i, pixels in enumerate(result.astype(np.uint8),start):
            x,y = i%columns*tile,i//columns*tile
            atlas[y:y+tile,x:x+tile] = pixels
    index = np.arange(count)
    x,y = index%columns*tile,index//columns*tile
    uv = np.stack(((x[:,None]+np.array([3,tile-3,3]))/atlas.shape[1],
                   1-(y[:,None]+np.array([3,3,tile-3]))/atlas.shape[0]),axis=-1)
    return Image.fromarray(atlas),uv.reshape(-1,2),boundary
