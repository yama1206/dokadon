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


def mesh_from_views(front, side, back, opening=None):
    # Flip the rear view into the front camera's coordinates. Front is +Z.
    front_outline, side_outline, back_outline = map(signed_outline, (front, side, back))
    cross_section = np.maximum(front_outline, back_outline[:, ::-1])
    field = smooth_intersection(cross_section[:, :, None], side_outline[:, None, ::-1])
    if opening:
        height, horizontal, depth = np.ogrid[-3:RESOLUTION+3, -3:RESOLUTION+3, -3:RESOLUTION+3]
        center_y, radius_x, radius_y, start_z = opening
        aperture = ((horizontal/RESOLUTION-0.5)/radius_x)**2 + ((height/RESOLUTION-center_y)/radius_y)**2
        cut = smooth_intersection((1-np.sqrt(aperture))*radius_x*RESOLUTION, depth-RESOLUTION*start_z)
        field = np.minimum(field, -cut)
    field = ndimage.gaussian_filter(field, 1.05)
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
        mesh_from_views(images['front'], images['side'], images['back'], spec.get('faceOpening')).export(target)
    return target
