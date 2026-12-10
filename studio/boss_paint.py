"""Bake Studio face paint into registered boss models."""
import re
from pathlib import Path
from uuid import uuid4

import numpy as np
from PIL import Image, ImageColor
import trimesh

from boss_projects import ENEMY, GAME
from pipeline import save_json


def manifest(enemy, read):
    if not isinstance(enemy, str) or not ENEMY.fullmatch(enemy):
        raise ValueError('敵IDを確認してください')
    path = GAME / enemy / 'boss.json'
    return path, read(path)


def model_rows(data):
    if data.get('skinnedModel'):
        return [{'id': 'whole', 'name': '全身', 'model': data['skinnedModel']}]
    return [part for part in data['parts'] if part.get('model')]


def get(enemy, read):
    _, data = manifest(enemy, read)
    paint = data.get('paint', {})
    return {'name':data['name'], 'models':[
        {'id':row['id'], 'name':row['name'], 'current':row['model'],
         **paint.get(row['id'], {'base':row['model'], 'faces':{}})}
        for row in model_rows(data)]}


def bake(source, destination, colors):
    mesh = trimesh.load(source, force='mesh', process=False)
    visual = mesh.visual
    if visual.kind != 'texture' or len(visual.uv) != len(mesh.vertices):
        raise ValueError('このモデルには編集できるテクスチャがありません')
    material = visual.material
    image = getattr(material, 'baseColorTexture', None)
    if image is None:
        raise ValueError('このモデルには編集できるテクスチャがありません')
    faces = {}
    for key, value in colors.items():
        if not re.fullmatch(r'0|[1-9][0-9]{0,5}', key) or int(key) >= len(mesh.faces):
            raise ValueError('塗る面の番号が無効です')
        if not isinstance(value, str) or not re.fullmatch(r'#[a-fA-F0-9]{6}', value):
            raise ValueError('色の形式を確認してください')
        faces[int(key)] = value.lower()
    palette = {value:i for i,value in enumerate(dict.fromkeys(faces.values()))}
    if len(palette) > 256:
        raise ValueError('1モデルで使える色は256色までです')
    width, height = image.size
    atlas_width = max(width, 512)
    atlas = Image.new('RGBA', (atlas_width, height+32))
    atlas.paste(image.convert('RGBA'), (0,0))
    uv = np.array(visual.uv[mesh.faces].reshape(-1,3,2))
    uv[...,0] *= width/atlas_width
    uv[...,1] = 1-(1-uv[...,1])*height/atlas.height
    columns = atlas_width//4
    for value,i in palette.items():
        x,y = i%columns*4, height+i//columns*4
        atlas.paste((*ImageColor.getrgb(value),255), (x,y,x+4,y+4))
    for face,value in faces.items():
        i = palette[value]
        uv[face] = [(i%columns*4+2)/atlas_width, 1-(height+i//columns*4+2)/atlas.height]
    material.baseColorTexture = atlas
    vertices = mesh.vertices[mesh.faces].reshape(-1,3)
    texture = trimesh.visual.texture.TextureVisuals(uv=uv.reshape(-1,2),material=material)
    result = trimesh.Trimesh(vertices, np.arange(len(vertices)).reshape(-1,3),
                             vertex_normals=mesh.vertex_normals[mesh.faces].reshape(-1,3),
                             visual=texture, process=False)
    destination.write_bytes(result.export(file_type='glb'))


def save(payload, read):
    path, data = manifest(payload['enemy'], read)
    row = next((row for row in model_rows(data) if row['id']==payload['part']), None)
    if row is None or row['model'] != payload['current']:
        raise ValueError('モデルが更新されています。読み込み直してください')
    paint = data.setdefault('paint', {})
    base = paint.get(row['id'], {}).get('base', row['model'])
    source = (path.parent / base).resolve()
    if not source.is_relative_to(path.parent.resolve()):
        raise ValueError('参照モデルが無効です')
    colors = payload['faces']
    if not isinstance(colors, dict) or len(colors)>100_000:
        raise ValueError('塗装データが無効です')
    name = base
    if colors:
        name = 'paint_' + uuid4().hex + '.glb'
        bake(source,path.parent/name,colors)
        paint[row['id']] = {'base':base,'faces':colors}
    else:
        paint.pop(row['id'],None)
    if row['id']=='whole':
        data['skinnedModel'] = name
    else:
        row['model'] = name
    save_json(path,data)
    return get(payload['enemy'],read)
