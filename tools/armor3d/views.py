"""Build independent armor meshes from three orthographic reference crops."""
import hashlib
import json

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage
from skimage.measure import marching_cubes

from generate import CACHE, SOURCE, reference

RESOLUTION = 80


def rabbit_ear_mask(size):
    # Coordinates on the front artwork. Trace the pale rim and the drooping red end.
    points = [(0.54,0.43),(0.55,0.29),(0.56,0.16),(0.60,0.065),(0.65,0.012),
              (0.68,0.023),(0.74,0.091),(0.81,0.194),(0.87,0.31),(0.93,0.43),
              (0.98,0.56),(0.995,0.635),(0.962,0.624),(0.904,0.58),(0.835,0.508),
              (0.777,0.426),(0.727,0.34),(0.691,0.247),(0.676,0.154),
              (0.655,0.177),(0.639,0.292),(0.598,0.38)]
    mask = Image.new('L', size)
    draw = ImageDraw.Draw(mask)
    width, height = size
    for flip in (False, True):
        draw.polygon([((1-x if flip else x)*(width-1), y*(height-1)) for x,y in points], fill=255)
    return mask


def isolated_reference(path, box, include_ears=False):
    image = reference(path, box)
    labels, count = ndimage.label(np.asarray(image.getchannel('A')) > 128, structure=np.ones((3, 3)))
    if not count:
        raise ValueError(f'No armor found in {path}')
    histogram = np.bincount(labels.ravel())
    histogram[0] = 0
    image.putalpha(Image.fromarray((255*(labels == histogram.argmax())).astype(np.uint8)))
    image = image.crop(image.getbbox())
    if include_ears:
        alpha = np.maximum(np.asarray(image.getchannel('A')), np.asarray(rabbit_ear_mask(image.size)))
        image.putalpha(Image.fromarray(alpha))
    return image


def signed_outline(image):
    mask = np.asarray(image.getchannel('A').resize((RESOLUTION, RESOLUTION), Image.Resampling.LANCZOS)) >= 128
    labels, count = ndimage.label(mask)
    if not count:
        raise ValueError('Armor view is empty')
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    mask = sizes[labels] >= max(3, int(sizes.max()*0.006))
    mask = np.pad(mask, 3)
    return ndimage.distance_transform_edt(mask) - ndimage.distance_transform_edt(~mask)


def smooth_intersection(a, b, radius=4):
    return np.minimum(a, b) - 0.25*np.maximum(radius-np.abs(a-b), 0)**2/radius


def section_axis(outline):
    inside = outline > 0
    coordinates = np.arange(outline.shape[1])
    left = np.where(inside, coordinates, outline.shape[1]).min(axis=1)
    right = np.where(inside, coordinates, -1).max(axis=1)
    valid = right >= left
    rows = np.arange(len(left))
    center = np.interp(rows, rows[valid], (left[valid]+right[valid])/2)
    radius = np.interp(rows, rows[valid], np.maximum((right[valid]-left[valid]+1)/2, 1))
    return (coordinates-center[:, None])/radius[:, None], radius


def rounded_sections(front, side):
    # The silhouette intersection alone makes a rectangular cross-section.
    x, rx = section_axis(front)
    z, rz = section_axis(side)
    outline = (np.abs(x[:, :, None])**2.6 + np.abs(z[:, None, :])**2.6)**(1/2.6)
    return (1.045-outline)*np.minimum(rx, rz)[:, None, None]


def plate_relief(image, outline):
    pixels = np.asarray(image.convert('L').resize((RESOLUTION, RESOLUTION), Image.Resampling.LANCZOS), dtype=float)
    pixels = np.pad(pixels/255, 3, mode='edge')
    shading = ndimage.gaussian_filter(pixels, 0.8)-ndimage.gaussian_filter(pixels, 3.1)
    return np.clip(shading*10, -1.2, 1.2)*np.clip((outline-2)/4, 0, 1)


def boot_side_outline(outline):
    # The source shows an angled greave. Build a side profile for the ankle, heel and toe.
    rows, columns = np.indices(outline.shape, dtype=float)
    y = (rows-3)/RESOLUTION
    z = (columns-3)/RESOLUTION
    ankle_side = ndimage.map_coordinates(outline, (rows, 3 + RESOLUTION*(0.5+(z-0.5)/0.78)),
                                           order=1, mode='constant', cval=-4)
    levels = [0.72, 0.78, 0.84, 0.89, 0.94, 0.976, 0.993]
    front = np.interp(y, levels, [0.63, 0.67, 0.79, 0.94, 0.984, 0.983, 0.964])
    rear = np.interp(y, levels, [0.33, 0.30, 0.275, 0.252, 0.246, 0.247, 0.266])
    boot = RESOLUTION*np.minimum(np.minimum(front-z, z-rear), 0.994-y)
    weight = np.clip((y-0.72)/0.12, 0, 1)
    weight = weight*weight*(3-2*weight)
    return ankle_side*(1-weight)+boot*weight


def mesh_from_views(front, side, back, opening=None, preserve_tips=False, collar=None, boot_toe=False, face_plate=False):
    # Flip the rear view into the front camera's coordinates. Front is +Z.
    front_outline, side_outline, back_outline = map(signed_outline, (front, side, back))
    cross_section = np.maximum(front_outline, back_outline[:, ::-1])
    side_outline = side_outline[:, ::-1]
    if boot_toe:
        side_outline = boot_side_outline(side_outline)
    field = smooth_intersection(cross_section[:, :, None], side_outline[:, None, :])
    field = smooth_intersection(field, rounded_sections(cross_section, side_outline), radius=2.2)
    x_axis, _ = section_axis(cross_section)
    z_axis, _ = section_axis(side_outline)
    front_relief = plate_relief(front, front_outline)
    back_relief = plate_relief(back, back_outline)[:, ::-1]
    blend = np.clip(z_axis[:, None, :], -1, 1)
    face_weight = np.clip(1-np.abs(x_axis[:, :, None])**2, 0, 1)
    field += face_weight*(front_relief[:, :, None]*np.maximum(blend, 0)**2 +
                          back_relief[:, :, None]*np.minimum(blend, 0)**2)
    if opening or preserve_tips or collar:
        height, horizontal, depth = np.ogrid[-3:RESOLUTION+3, -3:RESOLUTION+3, -3:RESOLUTION+3]
    if preserve_tips == 'rhino':
        # A single pointed horn curves forward from the brow in the side drawing.
        y = height/RESOLUTION
        t = np.clip(y/0.61, 0, 1)
        x = horizontal/RESOLUTION-0.5
        z = depth/RESOLUTION
        width = 0.009+0.149*t
        depth_radius = 0.021+0.128*t
        curve = 0.965-0.295*t+0.035*t*t
        horn = (1-np.sqrt((x/width)**2+((z-curve)/depth_radius)**2))*width*RESOLUTION
        horn = np.minimum(horn, np.minimum(height-0.6, RESOLUTION*(0.61-y)))
        # Keep the pointed outline of each rear plate and the outer cheek spikes.
        sharp = smooth_intersection(cross_section[:, :, None], side_outline[:, None, :], radius=1.25)
        rear = np.minimum(RESOLUTION*(0.41-z), height-RESOLUTION*0.27)
        outer = np.minimum(RESOLUTION*(np.abs(x)-0.26), RESOLUTION*(0.79-y))
        ridge = np.minimum(sharp, np.maximum(rear, outer))
        field = np.maximum(np.maximum(field, horn), ridge)
        # Separate the rear plate ends instead of rounding them into one shell.
        for tip_y, tip_z in ((0.37, 0.053), (0.52, 0.022), (0.68, 0.06)):
            length = 0.205
            f = np.clip((z-tip_z)/length, 0, 1)
            plate_width = 0.024+0.255*f
            plate_height = 0.012+0.052*f
            center_y = tip_y-0.075*f
            point = (1-np.sqrt((x/plate_width)**2+((y-center_y)/plate_height)**2))*plate_height*RESOLUTION
            point = np.minimum(point, np.minimum(z-tip_z, tip_z+length-z)*RESOLUTION)
            field = np.maximum(field, point)
    elif preserve_tips:
        # The two raised tusks sit off-axis in the front view but overlap in profile.
        off_axis = np.abs(horizontal-RESOLUTION*0.5)-RESOLUTION*0.18
        upper = RESOLUTION*0.50-height
        if preserve_tips == 'profile':
            projection = smooth_intersection(front_outline[:, :, None], side_outline[:, None, :], radius=2)
        elif preserve_tips == 'drape':
            # Use the front ear outline and bend both ears towards the muzzle.
            y = height/RESOLUTION
            ear_x = np.abs(horizontal/RESOLUTION-0.5)
            off_axis = RESOLUTION*(ear_x-0.024)
            upper = RESOLUTION*(0.66-y)
            z_center = RESOLUTION*(0.43 + 1.28*(ear_x-0.065)+0.10*(0.42-y))
            thickness = RESOLUTION*(0.037+0.026*np.clip(1-ear_x*2, 0, 1))
            ear_source = Image.new('RGBA', (RESOLUTION, RESOLUTION))
            ear_source.putalpha(rabbit_ear_mask(ear_source.size))
            ear_outline = signed_outline(ear_source)
            projection = np.minimum(ear_outline[:, :, None], thickness-np.abs(depth-z_center))
            # Isolate the head dome below the ears and remove side-image overlap.
            dome_edge = RESOLUTION*(0.32+np.maximum(ear_x-0.16, 0)*1.26)
            field = smooth_intersection(field, height-dome_edge, radius=1.5)
        else:
            center = RESOLUTION*0.72 + RESOLUTION*0.12*(0.5-height/RESOLUTION)
            thickness = RESOLUTION*(0.036 + 0.082*np.clip(height/RESOLUTION, 0, 0.5))
            projection = np.minimum(front_outline[:, :, None], thickness-np.abs(depth-center))
        field = np.maximum(field, np.minimum(projection, np.minimum(off_axis, upper)))
    if opening:
        center_y, radius_x, radius_y, start_z = opening
        if face_plate:
            # Bring the lower visor across the mouth while leaving the eye aperture open.
            plate_y = height/RESOLUTION
            taper = np.clip((0.98-plate_y)/0.22, 0, 1)
            plate_x = (horizontal/RESOLUTION-0.5)/(0.115+0.115*taper)
            plate_z = (depth/RESOLUTION-0.75)/0.162
            plate = 1-(np.abs(plate_x)**2.8 + np.abs(plate_z)**2.8)**(1/2.8)
            edge = np.minimum(plate_y-0.57, 0.973-plate_y)
            field = np.maximum(field, np.minimum(plate*0.13, edge)*RESOLUTION)
        if preserve_tips == 'drape':
            # The side view has a plate below the ear root, behind the face opening.
            plate_x = np.abs(horizontal/RESOLUTION-0.5)/0.31
            plate_y = np.abs(height/RESOLUTION-0.615)/0.147
            plate_z = np.abs(depth/RESOLUTION-0.342)/0.224
            plate = 1-(plate_x**3+plate_y**3+plate_z**3)**(1/3)
            field = np.maximum(field, plate*RESOLUTION*0.147)
        aperture = ((horizontal/RESOLUTION-0.5)/radius_x)**2 + ((height/RESOLUTION-center_y)/radius_y)**2
        cut = smooth_intersection((1-np.sqrt(aperture))*radius_x*RESOLUTION, depth-RESOLUTION*start_z)
        field = np.minimum(field, -cut)
    if collar:
        # Keep the collar rim while cutting through the molded surface above the undershirt.
        width, drop = collar
        x = (horizontal/RESOLUTION-0.5)/width
        z = depth/RESOLUTION
        front_cut = np.clip((z-0.31)/0.62, 0, 1)
        neck = 1-np.sqrt(x*x+((z-0.57)/0.53)**2)
        opening_field = smooth_intersection(neck*width*RESOLUTION,
                                           (drop*(0.59+0.41*front_cut))*RESOLUTION-height, radius=2)
        field = np.minimum(field, -opening_field)
    field = ndimage.gaussian_filter(field, 0.48 if preserve_tips == 'rhino' else 0.80)
    vertices, faces, _, _ = marching_cubes(field, level=0, step_size=1, allow_degenerate=False)
    positions = vertices[:, [1, 0, 2]]
    positions[:, 1] *= -1
    mesh = trimesh.Trimesh(vertices=positions, faces=faces, process=False)
    mesh.fix_normals()
    return mesh


def prepare_view_mesh(name, spec):
    paths = {view: SOURCE/spec[view] for view in ('front', 'side', 'back')}
    digest = hashlib.sha256(json.dumps(spec, sort_keys=True).encode())
    digest.update(__loader__.get_data(__file__))
    for path in dict.fromkeys(paths.values()):
        digest.update(path.read_bytes())
    CACHE.mkdir(exist_ok=True)
    target = CACHE / f'{name}-views-{digest.hexdigest()[:18]}.glb'
    if not target.is_file():
        images = {view: isolated_reference(path, spec[view+'Box']) for view, path in paths.items()}
        if spec.get('mirror'):
            for view in ('front', 'back'):
                images[view] = images[view].transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        mesh_from_views(images['front'], images['side'], images['back'], spec.get('faceOpening'),
                        spec.get('preserveTips', False), spec.get('collarOpening'),
                        spec.get('bootToe', False), spec.get('facePlate', False)).export(target)
    return target
