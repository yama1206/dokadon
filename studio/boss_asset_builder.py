"""Build model parts and reference views for editable Studio bosses."""
import time
from uuid import uuid4

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
import trimesh

import boss_projects as studio
from server import ASSETS, JOBS, init, read


def decorate(mesh, color, roughness=.45, texture=None):
    uv = None
    if texture is not None:
        normalized = (mesh.vertices - mesh.bounds[0]) / mesh.extents
        uv = normalized[:, [0, 2]] * .96 + .02
    mesh.visual = trimesh.visual.texture.TextureVisuals(
        uv=uv, material=trimesh.visual.material.PBRMaterial(
            baseColorFactor=(*color, 255), baseColorTexture=texture,
            metallicFactor=0, roughnessFactor=roughness))
    return mesh


def oval(center, dimensions, color, texture=None):
    mesh = trimesh.creation.uv_sphere(count=[24, 24])
    mesh.apply_scale(np.asarray(dimensions) / 2)
    mesh.apply_translation(center)
    return decorate(mesh, color, texture=texture)


def tube(points, radii, color, height=1):
    points = np.asarray(points, dtype=float)
    tangents = np.gradient(points, axis=0)
    vertices = []
    sides = 12
    for point, tangent, radius in zip(points, tangents, radii):
        side = np.cross(tangent, [0, 1, 0])
        side /= np.linalg.norm(side)
        up = np.cross(side, tangent)
        up /= np.linalg.norm(up)
        for angle in np.linspace(0, 2*np.pi, sides, endpoint=False):
            vertices.append(point + radius*(side*np.cos(angle) + height*up*np.sin(angle)))
    faces = []
    for ring in range(len(points)-1):
        for i in range(sides):
            a = ring*sides+i
            b = ring*sides+(i+1)%sides
            faces.extend(((a,b,b+sides), (a,b+sides,a+sides)))
    end = (len(points)-1)*sides
    faces.extend((0,i+1,i) for i in range(1,sides-1))
    faces.extend((end,end+i,end+i+1) for i in range(1,sides-1))
    mesh = trimesh.Trimesh(vertices, faces, process=False)
    mesh.fix_normals()
    return decorate(mesh, color)


def shell_texture(image, box, ellipse):
    patch = np.array(image.crop(box).convert('RGB'))
    y, x = np.ogrid[-1:1:complex(0, patch.shape[0]), -1:1:complex(0, patch.shape[1])]
    valid = (x/ellipse[0])**2 + (y/ellipse[1])**2 <= 1
    valid &= patch.max(axis=2) < 219
    indices = distance_transform_edt(~valid, return_distances=False, return_indices=True)
    return Image.fromarray(patch[tuple(indices)])


def start_project(sheet, enemy, name, view_boxes, form):
    init()
    if any(read(path)['enemy'] == enemy for path in studio.PROJECTS.glob('*.json')):
        raise ValueError('Studioに同じ敵IDの編集プロジェクトがすでにあります')
    if sheet.size != (1280, 720):
        raise ValueError('1280×720の設定画を指定してください')

    project_id = uuid4().hex
    project = dict(id=project_id, name=name, enemy=enemy, revision=0,
                   ground=0, form=form, template=False, images={}, parts=[], clips={})
    for view, box in view_boxes.items():
        key = uuid4().hex
        studio.transparent(sheet.crop(box).convert('RGBA')).save(ASSETS / (key + '.png'))
        project['images'][view] = key

    return project, part_builder(project)


def part_builder(project):
    def part(label, role, parent, position, meshes, axis=(1,0,0), radius=0):
        key, job = uuid4().hex, uuid4().hex
        folder = JOBS / job
        folder.mkdir()
        model = trimesh.Scene(meshes)
        model.export(file_obj=folder / 'armor.glb')
        studio.save_json(folder / 'job.json', dict(
            id=job, batch=project['id'], part='boss', name=project['name'] + ' / ' + label,
            created=time.time(), status='done', seed=20261209, mode='multiview',
            fit={}, bossComponent=True, views=[], attempt=1, attempts=[],
            triangles=sum(len(mesh.faces) for mesh in meshes)))
        project['parts'].append(dict(
            id=key, name=label, role=role, parent=parent, position=list(position),
            size=model.extents.tolist(), offset=model.bounds.mean(axis=0).tolist(),
            pivot=[0,0,0], rotation=[0,0,0], axis=list(axis), limits=[-90,90],
            radius=radius, mirror=False, crops={}, job=job, pending=''))
        return key

    return part
