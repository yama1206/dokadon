"""Update the editable stag beetle with the provided flight sheet."""
import argparse
from pathlib import Path
from uuid import uuid4

import numpy as np
from PIL import Image
from scipy.spatial import Delaunay
import trimesh

import boss_projects as studio
from boss_asset_builder import oval, part_builder, shell_texture
from server import ASSETS, JOBS, identifier, read


UPPER = [(378,325),(395,306),(428,295),(468,295),(510,310),(538,334),
         (553,361),(560,386),(559,405),(530,394),(493,378),(451,362),(409,344)]
LOWER = [(390,341),(413,350),(456,370),(512,395),(559,419),(603,446),
         (636,474),(653,495),(659,511),(643,516),(602,511),(552,501),
         (500,485),(463,464),(447,437),(431,409),(409,373)]


def wing(sheet, outline, origin, side, shell):
    edge = np.asarray(outline)
    center = edge.mean(axis=0)
    points = np.vstack((edge, (edge+center)/2, center))
    x, z = ((points - origin) * [.0104, -.013]).T
    y = (.21 if shell else .06)*np.r_[np.zeros(len(edge)), np.full(len(edge),.72), 1.]
    mesh = trimesh.Trimesh(np.column_stack((side*x,y,z)), Delaunay(points).simplices, process=False)
    if side < 0:
        mesh.invert()
    if shell:
        mesh.apply_transform(trimesh.transformations.rotation_matrix(side*1.07, [0,1,0]))
    x0,y0 = edge.min(axis=0)-1
    x1,y1 = edge.max(axis=0)+2
    uv = np.column_stack(((points[:,0]-x0)/(x1-x0), 1-(points[:,1]-y0)/(y1-y0)))
    texture = sheet.crop((x0,y0,x1,y1)).convert('RGB')
    mesh.visual = trimesh.visual.texture.TextureVisuals(
        uv=uv, material=trimesh.visual.material.PBRMaterial(
            baseColorTexture=texture, doubleSided=True, roughnessFactor=.62))
    return mesh


def upgrade(sheet):
    if sheet.size != (1280,640):
        raise ValueError('1280×640の飛行設定画を指定してください')
    project = next((row for path in studio.PROJECTS.glob('*.json')
                    if (row := read(path))['enemy'] == 'stag_beetle'), None)
    if project is None or 'takeoff' in project['clips']:
        raise ValueError('飛行部位のないクワガタの下書きを用意してください')
    for view, box in {'top': (25,58,665,542), 'side': (682,200,1263,450)}.items():
        key = uuid4().hex
        studio.transparent(sheet.crop(box).convert('RGBA')).save(ASSETS / (key+'.png'))
        project.setdefault('flightImages', {})[view] = key

    add = part_builder(project)
    body = next(p for p in project['parts'] if p['role']=='body')
    head = next(p for p in project['parts'] if p['role']=='head')
    belly = shell_texture(sheet, (285,338,408,501), (.87,.95))
    collar = shell_texture(sheet, (287,252,406,310), (.90,.93))
    add(body['name'], 'body', '', body['position'], [
        oval((0,-.04,-.67), (1.72,.87,2.74), (255,255,255), belly),
        oval((0,.03,.72), (1.82,.94,1.13), (255,255,255), collar),
    ], radius=body['radius'])
    replacement = project['parts'].pop()
    for field in ('job', 'size', 'offset'):
        body[field] = replacement[field]

    pairs = []
    for side,label in ((-1,'左'),(1,'右')):
        cover = add(label+'上翅', 'joint', body['id'], (side*.29,.38,.44),
                    [wing(sheet,UPPER,(385,322),side,True)], axis=(0,-side,0))
        flight = add(label+'後翅', 'wing', body['id'], (side*.40,.29,.28),
                     [wing(sheet,LOWER,(391,341),side,False)], axis=(0,0,side))
        project['parts'][-1]['flightWing'] = True
        pairs.append((cover,flight))

    def clip(duration, height, cover, flap):
        tracks = {}
        for upper,lower in pairs:
            for key, angles in ((upper,cover),(lower,flap)):
                tracks[key] = [[duration*i/(len(angles)-1),angle]
                               for i,angle in enumerate(angles)]
        return dict(duration=duration, tracks=tracks, flight=True, lift=height, events=[])

    clips = project['clips']
    clips['takeoff'] = clip(1.1, [[0,0],[.32,0],[.75,.48],[1.1,1.02]],
                            [0,39,61,70], [65,43,-28,27,0])
    flight = clip(.54, [[0,1.02],[.27,.94],[.54,1.02]],
                  [66,72,66], [0,39,0,-40,0])
    for part in project['parts']:
        if part['role'] in ('leg','foot'):
            flight['tracks'][part['id']] = [[0,13],[.54,13]]
    flight['events'].append(dict(part=head['id'], kind='hit', time=0, length=.53,
                                 radius=1.26, damage=36, offset=[0,-.58,1.30]))
    clips['run'] = flight
    clips['land'] = clip(.9, [[0,1.02],[.48,.20],[.62,0],[.9,0]],
                         [70,62,42,0], [0,25,-23,70])
    clips['land']['events'].append(dict(part=body['id'], kind='dust', time=.63, length=.12,
                                        radius=.8, damage=0, offset=[0,-1.24,0]))
    return studio.save(project, ASSETS, JOBS, read, identifier)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sheet', type=Path)
    args = parser.parse_args()
    with Image.open(args.sheet) as image:
        project = upgrade(image)
    studio.publish(project, JOBS, trial=True)
    print(project['id'])
