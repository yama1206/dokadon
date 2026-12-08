"""Prepare compact, registered hunter assets from cached or imported GLBs."""
import argparse
import json
from functools import partial
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from scipy.ndimage import distance_transform_edt

from generate import SOURCE, generation, models, reference

OUTPUT = SOURCE / 'hunter'


def project_texture(path, box, target, size, mirror=False, read_reference=reference, exposure=1):
    image = read_reference(path, box)
    if mirror:
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    pixels = np.asarray(image)
    backdrop = pixels[..., 3] < 128
    nearest = distance_transform_edt(backdrop, return_distances=False, return_indices=True)
    texture = Image.fromarray(pixels[nearest[0], nearest[1], :3])
    if exposure != 1:
        curve = [round(255*(value/255)**exposure) for value in range(256)]
        texture = texture.point(curve*3)
    texture.save(target, 'WEBP', quality=86)


def source_model(name, spec, legacy):
    if 'generatedMesh' in spec:
        return SOURCE / spec['generatedMesh']
    if 'side' in spec:
        from views import prepare_view_mesh
        return prepare_view_mesh(name, spec)
    _, _, cached = generation(name, spec)
    if cached.is_file():
        return cached
    if name == 'base' and legacy:
        return legacy / 'hunter_base_raw_00001_.glb'
    inherited = spec.get('inherited')
    return SOURCE / inherited if inherited else cached


def curved_lining(mesh, levels, start, stop, hem_size):
    sections = 40
    angle = np.linspace(start, stop, sections+1)
    vertices = []
    for height, width, depth, offset in levels:
        hem = hem_size*np.cos(11*angle) if height == levels[0][0] else 0
        vertices.extend(zip(width*np.sin(angle), np.broadcast_to(height+hem, angle.shape), depth*np.cos(angle)+offset))
    faces = []
    for row in range(len(levels)-1):
        for column in range(sections):
            a = row*(sections+1)+column
            b = a+sections+1
            faces.extend(((a,a+1,b), (a+1,b+1,b)))
    vertices = np.asarray(vertices)*mesh.extents + mesh.bounds.mean(axis=0)
    return trimesh.Trimesh(vertices=vertices, faces=faces, process=True)


def armor_lining(mesh, style):
    if style == 'hood':
        # Wrap the rear and temples behind the front relief, leaving the face open.
        levels = [(-0.47, 0.23, 0.30, -0.04), (-0.34, 0.32, 0.40, -0.04),
                  (-0.14, 0.34, 0.45, -0.04), (0.07, 0.33, 0.44, -0.04),
                  (0.22, 0.25, 0.33, -0.04), (0.32, 0.13, 0.19, -0.04),
                  (0.35, 0.01, 0.01, -0.04)]
        return curved_lining(mesh, levels, 0.83, 2*np.pi-0.83, 0.013)
    if style == 'vambrace':
        # Back the sculpted plates with an open sleeve that stops short of the elbow.
        levels = [(-0.29, 0.30, 0.27, -0.025), (-0.16, 0.36, 0.33, -0.025),
                  (0.07, 0.45, 0.38, -0.01), (0.26, 0.47, 0.41, 0.03),
                  (0.48, 0.42, 0.38, 0.07)]
        return curved_lining(mesh, levels, 0, 2*np.pi, 0)
    if style == 'rerebrace':
        # Keep the inner upper-arm plates continuous close to the elbow joint.
        levels = [(-0.47, 0.38, 0.34, -0.06), (-0.31, 0.43, 0.39, -0.055),
                  (-0.10, 0.44, 0.40, -0.04), (0.16, 0.42, 0.37, -0.025),
                  (0.29, 0.35, 0.31, -0.025)]
        return curved_lining(mesh, levels, 0, 2*np.pi, 0)
    if style == 'backplate':
        # Span the shoulder blades and flanks, leaving the front and neck open.
        levels = [(-0.30, 0.36, 0.365, -0.015), (-0.10, 0.39, 0.42, -0.015),
                  (0.14, 0.46, 0.43, -0.015), (0.31, 0.45, 0.39, -0.015),
                  (0.40, 0.33, 0.34, -0.015)]
        return curved_lining(mesh, levels, 1.15, 2*np.pi-1.15, 0)
    if style == 'tassets':
        # Two overlapping hip guards wrap the sides and can follow each thigh.
        levels = [(-0.46, 0.46, 0.37, -0.025), (-0.33, 0.49, 0.40, -0.025),
                  (-0.12, 0.48, 0.41, -0.025), (0.10, 0.43, 0.39, -0.025),
                  (0.31, 0.39, 0.35, -0.025)]
        spans = [(0.64, 2.50), (3.78, 5.64)]
        guards = [curved_lining(mesh, levels, start, end, 0.018) for start, end in spans]
        # The overlapping top band stays around the waist as the side plates swing.
        band = [(0.10, 0.43, 0.38, -0.01), (0.23, 0.455, 0.40, -0.015),
                (0.37, 0.46, 0.41, -0.017), (0.55, 0.43, 0.385, -0.018)]
        return trimesh.util.concatenate([*guards, curved_lining(mesh, band, 0, 2*np.pi, 0)])
    if style == 'skirt':
        # Cloth under the segmented plates. The open lower rim clears the legs.
        levels = [(-0.43, 0.37, 0.35, -0.045), (-0.25, 0.38, 0.40, -0.045),
                  (0.03, 0.36, 0.40, -0.04), (0.26, 0.33, 0.36, -0.034),
                  (0.44, 0.30, 0.30, -0.03)]
        return curved_lining(mesh, levels, 0, 2*np.pi, 0.035)
    raise ValueError(f'Unknown lining style: {style}')


def pack(name, spec, raw):
    mesh = trimesh.load(raw, force='mesh', process=False)
    inherited_cut = spec.get('inheritedMinY')
    if inherited_cut is not None and raw == SOURCE / spec.get('inherited', ''):
        vertices, faces = trimesh.intersections.slice_faces_plane(
            mesh.vertices, mesh.faces, [0, 1, 0], [0, inherited_cut, 0]
        )[:2]
        mesh = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
    mesh.merge_vertices()
    mesh.update_faces(mesh.nondegenerate_faces())
    mesh.remove_unreferenced_vertices()
    components = mesh.split(only_watertight=False, repair=False)
    if components:
        # Discard isolated fragments while retaining independent horns and plates.
        threshold = max(piece.area for piece in components) * 0.003
        mesh = trimesh.util.concatenate([piece for piece in components if piece.area >= threshold])
    lining = armor_lining(mesh, spec['lining']) if 'lining' in spec else None
    budget = 15000 if name == 'base' else 1600 if '_upperArm' in name else 3500
    if lining is not None:
        budget -= len(lining.faces)
    if len(mesh.faces) > budget:
        mesh = mesh.simplify_quadric_decimation(face_count=budget)
    if not len(mesh.faces) or min(mesh.extents) <= 0:
        raise ValueError(f'{raw}: invalid mesh')
    if lining is not None:
        mesh = trimesh.util.concatenate((mesh, lining))
    mesh.export(OUTPUT / f'{name}.glb')
    read_reference = reference
    read_tips = None
    if spec.get('sourceAlpha'):
        read_reference = partial(reference, use_alpha=True)
    elif 'side' in spec:
        from views import isolated_reference
        read_reference = isolated_reference
        if spec.get('preserveTips') == 'drape':
            read_tips = partial(isolated_reference, include_ears=True)
    for view in ('front', 'back', 'side'):
        if view not in spec:
            continue
        read_view = read_tips if read_tips and view != 'side' else read_reference
        project_texture(SOURCE / spec[view], spec.get(f'{view}Box'), OUTPUT / f'{name}_{view}.webp',
                        512 if name == 'base' else 256, spec.get('mirror', False) and view != 'side', read_view,
                        exposure=spec.get('textureGamma', 1))
    print(f'{name}: {len(mesh.faces):,} triangles', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy', type=Path, help='ComfyUI output directory with the inherited base mesh')
    parser.add_argument('--manifest', type=Path, default=Path(__file__).with_name('sources.json'))
    parser.add_argument('--available', action='store_true', help='Pack available meshes without publishing a partial catalog')
    args = parser.parse_args()
    data = json.loads(args.manifest.read_text(encoding='utf-8'))
    entries = [(name, spec, source_model(name, spec, args.legacy)) for name, spec in models(data)]
    missing = [name for name, _, path in entries if not path.is_file()]
    if missing and not args.available:
        parser.error('Generate meshes first: ' + ', '.join(missing))
    OUTPUT.mkdir(exist_ok=True)
    for name, spec, path in entries:
        if path.is_file():
            pack(name, spec, path)
    if not missing:
        catalog = {'sets': {name: {'label': item['label'], 'parts': {part: spec.get('fit', {}) for part, spec in item['parts'].items()}} for name, item in data['sets'].items()}}
        (OUTPUT / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
