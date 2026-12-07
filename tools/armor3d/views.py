"""Build independent armor meshes from three orthographic reference crops."""
import hashlib
import json

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage
from skimage.measure import marching_cubes

from generate import CACHE, SOURCE, reference

RESOLUTION = 80


def isolated_reference(path, box):
    image = reference(path, box)
    labels, count = ndimage.label(np.asarray(image.getchannel('A')) > 128, structure=np.ones((3, 3)))
    if not count:
        raise ValueError(f'No armor found in {path}')
    histogram = np.bincount(labels.ravel())
    histogram[0] = 0
    image.putalpha(Image.fromarray((255*(labels == histogram.argmax())).astype(np.uint8)))
    return image.crop(image.getbbox())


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


def mesh_from_views(front, side, back, opening=None, preserve_tips=False):
    # Flip the rear view into the front camera's coordinates. Front is +Z.
    front_outline, side_outline, back_outline = map(signed_outline, (front, side, back))
    cross_section = np.maximum(front_outline, back_outline[:, ::-1])
    side_outline = side_outline[:, ::-1]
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
    if opening or preserve_tips:
        height, horizontal, depth = np.ogrid[-3:RESOLUTION+3, -3:RESOLUTION+3, -3:RESOLUTION+3]
    if preserve_tips:
        # The two raised tusks sit off-axis in the front view but overlap in profile.
        off_axis = np.abs(horizontal-RESOLUTION*0.5)-RESOLUTION*0.18
        upper = RESOLUTION*0.50-height
        if preserve_tips == 'profile':
            projection = smooth_intersection(front_outline[:, :, None], side_outline[:, None, :], radius=2)
        elif preserve_tips == 'drape':
            # One ear is visible in profile; carry that depth along both front silhouettes.
            y = height/RESOLUTION
            off_axis = np.abs(horizontal-RESOLUTION*0.5)-RESOLUTION*(0.045 + 0.72*np.maximum(y-0.29, 0))
            upper = RESOLUTION*0.68-height
            z_center = RESOLUTION*(0.46 + 0.39*np.clip(y, 0, 0.68))
            thickness = RESOLUTION*(0.042 + 0.025*(1-np.clip(y, 0, 1)))
            projection = np.minimum(front_outline[:, :, None], thickness-np.abs(depth-z_center))
            allowed_head = np.maximum(height-RESOLUTION*0.35,
                                      RESOLUTION*0.25-np.abs(horizontal-RESOLUTION*0.5))
            field = np.minimum(field, allowed_head)
            field = np.where(y<0.68, np.minimum(field, front_outline[:, :, None]), field)
        else:
            center = RESOLUTION*0.72 + RESOLUTION*0.12*(0.5-height/RESOLUTION)
            thickness = RESOLUTION*(0.036 + 0.082*np.clip(height/RESOLUTION, 0, 0.5))
            projection = np.minimum(front_outline[:, :, None], thickness-np.abs(depth-center))
        field = np.maximum(field, np.minimum(projection, np.minimum(off_axis, upper)))
    if opening:
        center_y, radius_x, radius_y, start_z = opening
        aperture = ((horizontal/RESOLUTION-0.5)/radius_x)**2 + ((height/RESOLUTION-center_y)/radius_y)**2
        cut = smooth_intersection((1-np.sqrt(aperture))*radius_x*RESOLUTION, depth-RESOLUTION*start_z)
        field = np.minimum(field, -cut)
    field = ndimage.gaussian_filter(field, 0.80)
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
                        spec.get('preserveTips', False)).export(target)
    return target
