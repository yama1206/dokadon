"""Studio drafts and versioned game-content snapshots."""
from copy import deepcopy
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from uuid import uuid4

from PIL import Image, ImageOps

from pipeline import DATA, ROOT, VIEWS, save_json, texture_glb, valid_glb

SLOTS = {
    'head': ('head',), 'body': ('body',), 'arms': ('upperArmL', 'upperArmR', 'armL', 'armR'),
    'waist': ('waist',), 'legs': ('legL', 'legR'),
}
SLOT_NAMES = {'head': '兜', 'body': '胴鎧', 'arms': '腕防具', 'waist': '腰当て', 'legs': '脚防具'}
KEY = re.compile(r'[a-f0-9]{32}')
ASSET = re.compile(r'[a-f0-9]{64}\.(?:glb|webp)')
PREFIX = 'globalThis.DOKADON_CONTENT = '
LIVE = ROOT / 'game-content.js'
DRAFTS = DATA / 'armor-drafts.json'
TRIAL = DATA / 'trial-content.json'
BACKUPS = DATA / 'content-backups'
LIVE_ASSETS = ROOT / 'img/studio'
TRIAL_ASSETS = DATA / 'trial-assets'
EMPTY = {'version': 1, 'armor': {}, 'stages': {}}


def read(path, default):
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else deepcopy(default)


def script(data):
    return PREFIX + json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + ';\n'


def live():
    if not LIVE.exists():
        return deepcopy(EMPTY)
    return json.loads(LIVE.read_text(encoding='utf-8').removeprefix(PREFIX).strip().removesuffix(';'))


def revision(data):
    return hashlib.sha256(script(data).encode()).hexdigest()


def metadata():
    """Read the owning game's built-in IDs and armor values."""
    source = (ROOT / 'index.html').read_text(encoding='utf-8')
    armor = json.loads(re.search(r'const ARMOR_DATA=(.*?);\n', source).group(1))
    enemies_block = source.split('const ENEMIES={', 1)[1].split('\n};', 1)[0]
    enemies = dict(re.findall(r"^\s*(\w+):\{name:'([^']+)'", enemies_block, re.M))
    skills_block = source.split('const SKILLS={', 1)[1].split('\n};', 1)[0]
    skills = dict(re.findall(r"(\w+):\{n:'([^']+)'", skills_block))
    extras = json.loads(re.search(r'const EXB=(\{.*?\})\[s\]', source).group(1))
    block = source.split('const STAGES=[', 1)[1].split('\n];', 1)[0]
    stages = {}
    for stage, (name, pool, boss, mats) in enumerate(re.findall(
        r"\{name:'([^']+)'.*?pool:\[([^\]]+)\],boss:'([^']+)',mats:\[([^\]]+)\]", block,
    ), 1):
        first, second = (row[0] for row in extras[str(stage)])
        stages[stage] = {'name': name, 'enemies': list(dict.fromkeys(re.findall(r"'([^']+)'", pool) + [boss, first, second])),
                         'materials': re.findall(r"'([^']+)'", mats), 'bossMaterials': {boss: 2, first: 3, second: 4}}
    existing = {}
    for key, series in armor.items():
        stage, tag = int(key[0]), key[1]
        points = sum(item['d'] for item in series['p'].values())
        total = {'a': 30, 'b': 36, 'c': 33}[tag] * stage
        amount = math.ceil((2 + (stage >> 2)) / 2)
        boss_mat = {'a': 3, 'b': 2, 'c': 4}[tag]
        monster = next(k for k, index in stages[stage]['bossMaterials'].items() if index == boss_mat)
        for slot, item in series['p'].items():
            item_id = slot + key
            existing[item_id] = dict(id=item_id, slot=slot, name=item['n'], stage=stage, monster=monster,
                                     hp=math.floor(total * item['d'] / points + .5), skills=item['sk'],
                                     materials={f's{stage}_0': amount, f's{stage}_1': amount, f's{stage}_{boss_mat}': 1})
    return {'slots': SLOTS, 'slotNames': SLOT_NAMES, 'skills': skills, 'enemies': enemies, 'stages': stages, 'existing': existing}


def integer(value, low, high, name):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f'{name}は{low}～{high}の整数で指定してください')
    return value


def text(value, limit, name, required=False):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValueError(f'{name}を確認してください')
    return value.strip()


def validate(data, jobs, complete=False):
    meta = metadata()
    original = meta['existing'].get(data.get('id'))
    key = data.get('id') or 'studio_' + uuid4().hex
    if not original and not re.fullmatch(r'studio_[a-f0-9]{32}', key):
        raise ValueError('防具IDが無効です')
    slot = data['slot']
    if slot not in SLOTS or (original and slot != original['slot']):
        raise ValueError('装備部位を確認してください。既存防具の部位は固定です')
    stage = integer(data['stage'], 1, len(meta['stages']), 'ステージ')
    monster = data.get('monster', '')
    if monster and monster not in meta['stages'][stage]['enemies']:
        raise ValueError('選択したステージに対応するモンスターを指定してください')
    unlock = data.get('unlock', '')
    if unlock and not re.fullmatch(r's[1-8](?:k[12]|ex|x[12]|u)', unlock):
        raise ValueError('解放する依頼を確認してください')
    skills = data.get('skills', {})
    for skill, count in skills.items():
        if skill not in meta['skills']:
            raise ValueError('ゲームにないスキルが設定されています')
        integer(count, 1, 100, 'スキルポイント')
    materials = data.get('materials', {})
    for item, count in materials.items():
        match = re.fullmatch(r's([1-8])_([0-9])', item)
        if not match or int(match[2]) >= len(meta['stages'][int(match[1])]['materials']):
            raise ValueError('ゲームにない素材が設定されています')
        integer(count, 1, 999, '必要素材数')
    models = data.get('models', {})
    ready = {job['id']: job for job in jobs if job['status'] == 'done'}
    for part, job_id in models.items():
        if part not in SLOTS[slot] or job_id not in ready or ready[job_id]['part'] != part:
            raise ValueError('生成済みモデルと防具の部位が一致しません')
    icon = data.get('icon', '')
    if icon and (not KEY.fullmatch(icon) or not (DATA / 'images' / (icon + '.png')).is_file()):
        raise ValueError('アイコン画像が見つかりません')
    if complete:
        if not materials:
            raise ValueError('作成に必要な素材を1種類以上設定してください')
        if models and not all((p in models) == (p[:-1] + ('R' if p.endswith('L') else 'L') in models)
                              for p in SLOTS[slot] if p.endswith(('L', 'R'))):
            raise ValueError('腕・脚のモデルは左右を揃えてください')
        required = ('armL', 'armR') if slot == 'arms' else SLOTS[slot]
        published = live()['armor'].get(key)
        if (models or not (original or published)) and not all(p in models for p in required):
            raise ValueError('ゲームに反映する部位のモデルを設定してください')
        if published and published['slot'] != slot:
            raise ValueError('正式登録済みの装備部位は変更できません。複製してください')
        index = meta['stages'][stage]['bossMaterials'].get(monster)
        if index is not None and f's{stage}_{index}' not in materials:
            raise ValueError('対応モンスターの討伐素材を必要素材に加えてください')
    return dict(id=key, slot=slot, stage=stage, monster=monster, unlock=unlock, skills=skills,
                materials=materials, models=models, icon=icon,
                name=text(data['name'], 80, '防具名', complete),
                description=text(data.get('description', ''), 500, '説明文'),
                hp=integer(data['hp'], 0, 500, '部位の体力'),
                rarity=integer(data.get('rarity', 0), 0, 5, '表示用レアリティ'))


def registered_armor(key, manifest):
    row = manifest['armor'].get(key)
    if row and row.get('parts'):
        return deepcopy(row)
    existing = metadata()['existing'].get(key)
    if not existing:
        raise ValueError('登録済みの防具を選んでください')
    catalog = read(ROOT / 'img/3d/hunter/catalog.json', {'sets': {}})['sets']
    monster = existing['monster']
    native_id = {'meadow_bull': 'bull', 'giant_frog': 'swamp_frog', 'venomKing': 'venom_king',
                 'aquarios': 'sea_dragon', 'thunderEel': 'thunder_eel', 'grados': 'crystal_king'}.get(monster, monster)
    native = catalog.get(native_id, {}).get('parts', {})
    parts = SLOTS[existing['slot']]
    if existing['slot'] == 'body':
        parts += ('shoulderL', 'shoulderR')
    models = {part: {'nativeSet': native_id, 'fit': native[part], 'coversFace': bool(native[part].get('coversFace'))}
              for part in parts if part in native}
    if not models:
        raise ValueError('この防具に登録済みの3Dモデルがありません')
    return {**existing, 'fitOnly': not row, **(row or {}), 'parts': deepcopy(models)}


def asset_bytes(folder, data, extension):
    name = hashlib.sha256(data).hexdigest() + extension
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / name
    if not target.exists():
        temporary = target.with_suffix('.tmp')
        temporary.write_bytes(data)
        os.replace(temporary, target)
    return 'img/studio/' + name


def compile_armor(row, jobs, folder, previous=None):
    from io import BytesIO
    verified = validate(row, jobs, complete=True)
    ready = {job['id']: job for job in jobs}
    if previous is None:
        previous = live()['armor'].get(verified['id'], {})
    parts = {} if verified['models'] else previous.get('parts', {})
    image = DATA / 'images' / (verified['icon'] + '.png') if verified['icon'] else None
    for part, job_id in verified['models'].items():
        job = ready[job_id]
        path = DATA / 'jobs' / job_id
        model = (path / 'armor.glb').read_bytes()
        triangles = job.get('triangles', 0)
        if triangles > 4000 and (path / 'raw.glb').is_file():
            with TemporaryDirectory() as temporary:
                export = Path(temporary)
                for filename in ('raw.glb', *(view + '.png' for view in VIEWS)):
                    source = path / filename
                    if source.is_file():
                        (export / filename).write_bytes(source.read_bytes())
                multiview = job.get('mode') == 'multiview'
                triangles = texture_glb(export, job.get('unlit', False), multiview=multiview,
                                        repair_normals=multiview and part == 'body')
                model = (export / 'armor.glb').read_bytes()
        if model[:4] != b'glTF' or len(model) != int.from_bytes(model[8:12], 'little'):
            raise ValueError(f'{part}のGLBが破損しています')
        if len(model) > 3_000_000 or triangles > 4000:
            raise ValueError(f'{part}のモデルがスマートフォン向けの上限を超えています')
        parts[part] = dict(fit=job['fit'], transform=job.get('transform'), coversFace=bool(job.get('coversFace')),
                           model=asset_bytes(folder, model, '.glb'), sourceJob=job_id)
        if image is None:
            image = path / 'front.png'
    icon = previous.get('icon', '')
    if image:
        with Image.open(image) as source:
            thumb = ImageOps.contain(source.convert('RGBA'), (256, 256))
            encoded = BytesIO()
            thumb.save(encoded, 'WEBP', quality=85)
            icon = asset_bytes(folder, encoded.getvalue(), '.webp')
    return {**{key: value for key, value in verified.items() if key not in ('models', 'icon')},
            'icon': icon, 'parts': parts}


def save_live(data):
    BACKUPS.mkdir(parents=True, exist_ok=True)
    previous = live()
    snapshot = revision(previous)
    save_json(BACKUPS / (snapshot + '.json'), previous)
    temp = LIVE.with_suffix('.tmp')
    temp.write_text(script(data), encoding='utf-8')
    os.replace(temp, LIVE)
    return revision(data)


def backups():
    if not BACKUPS.exists():
        return []
    return [entry.stem for entry in sorted(BACKUPS.glob('*.json'), key=lambda p: p.stat().st_mtime, reverse=True)]


def release(data, current_revision, confirmation):
    if confirmation != '正式登録' or revision(live()) != current_revision:
        raise ValueError('正式登録の確認が一致しません。変更内容を読み直してください')
    assets = [asset for item in data['armor'].values()
              for asset in (item.get('icon'), *(part.get('model') for part in item.get('parts', {}).values()))]
    for item in data.get('weapons', {}).values():
        assets.append(item['model'])
        assets.append(item.get('motion'))
        assets.extend(motion['asset'] for motion in item.get('combo', {}).get('motions', {}).values())
        if item.get('left'):
            assets.append(item['left']['model'])
    for asset in filter(None, assets):
        name = asset.removeprefix('img/studio/')
        if not ASSET.fullmatch(name):
            raise ValueError('素材の参照先が無効です')
        if not (LIVE_ASSETS / name).is_file():
            asset_bytes(LIVE_ASSETS, (TRIAL_ASSETS / name).read_bytes(), Path(name).suffix)
    return save_live(data)


def compile_weapon(job, folder, weapon_type, grip, anchor):
    if job['part'] != 'weapon' or job['status'] != 'done' or job.get('weaponType') not in (None, weapon_type):
        raise ValueError('武器種に対応する生成済みのモデルを選んでください')
    path = folder / 'armor.glb'
    if path.stat().st_size > 3_000_000 or job.get('triangles', 0) > 4000:
        raise ValueError('武器のモデルがスマートフォン向けの上限を超えています')
    model = path.read_bytes()
    if not valid_glb(model):
        raise ValueError('武器のGLBが破損しています')
    row = {'name': job['name'], 'model': asset_bytes(TRIAL_ASSETS, model, '.glb'),
           'grip': grip, 'sourceJob': job['id']}
    if anchor is not None:
        row['gripAnchor'] = anchor
    return row


def validate_weapon_motion(raw):
    if len(raw) > 250_000 or not valid_glb(raw) or raw[4:8] != b'\x02\x00\x00\x00':
        raise ValueError('BlenderモーションのGLBを確認してください')
    size = int.from_bytes(raw[12:16], 'little')
    if raw[16:20] != b'JSON' or size > len(raw) - 28:
        raise ValueError('BlenderモーションのGLBを確認してください')
    data = json.loads(raw[20:20 + size])
    if (data.get('extras', {}).get('dokadonMotion') != 1 or len(data.get('animations', [])) != 1
            or data.get('meshes') or data.get('images') or data.get('extensionsRequired')
            or len(data.get('buffers', [])) != 1 or 'uri' in data['buffers'][0]):
        raise ValueError('StudioのBlenderテンプレートから書き出したGLBを指定してください')
    try:
        time_input = data['animations'][0]['samplers'][0]['input']
        duration = data['accessors'][time_input]['max'][0]
    except (IndexError, KeyError, TypeError) as error:
        raise ValueError('モーションの再生時間を読み込めません') from error
    if type(duration) not in (int, float) or not 0 < duration <= 10:
        raise ValueError('素材のモーションは10秒以下にしてください')
    return duration


def git_release(action):
    def git(*args):
        result = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True,
                                encoding='utf-8', errors='replace', timeout=45,
                                env={**os.environ, 'GIT_TERMINAL_PROMPT': '0', 'GCM_INTERACTIVE': 'Never'})
        if result.returncode:
            raise ValueError((result.stderr or result.stdout)[-1500:])
        return result.stdout.strip()

    branch = git('branch', '--show-current')
    if not branch.startswith(('codex/', 'dev/')):
        raise ValueError('Git操作は開発ブランチ上で実行してください')
    if action == 'commit':
        paths = ['game-content.js', *(str(path.relative_to(ROOT)) for path in LIVE_ASSETS.glob('*') if ASSET.fullmatch(path.name))]
        git('add', '--', *paths)
        git('commit', '--only', '-m', 'Register approved Studio game content', '--', *paths)
    elif action == 'push':
        git('push', 'origin', f'HEAD:refs/heads/{branch}')
    else:
        raise ValueError('Git操作が無効です')
    return {'branch': branch, 'commit': git('rev-parse', '--short', 'HEAD')}
