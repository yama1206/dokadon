"""DOKADON Studio HTTP server and persistent single GPU worker."""
import argparse
import base64
from copy import deepcopy
import ctypes
import hmac
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import mimetypes
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from threading import RLock, Thread
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, unquote, urlsplit
from uuid import UUID, uuid4, uuid5
import webbrowser

from PIL import Image, ImageOps
from armor_sheet import read_sheet, boss_sheet_boxes
from pipeline import BOSS_VIEWS, BULL, COMFY, DATA, PARTS, ROOT, SOURCE, VIEWS, Interrupted, MeshQualityError, crop, execute, sample, save_json, scaled_weapon_glb, texture_glb
from game_bridge import rig_source
import push
import content
import mixamo
import motion_library
import boss_projects
import boss_routes
import boss_paint
import hunter2d_routes

LOCK = RLock()
INSTANCE = uuid4().hex
SITE = Path(__file__).resolve().parent

def studio_version():
    return (SITE / 'VERSION').read_text(encoding='ascii').strip()


RUNNING_VERSION = studio_version()

JOBS = DATA / 'jobs'
ASSETS = DATA / 'images'
ID = re.compile(r'[a-f0-9]{32}')
PORT = 8719
HOST = '127.0.0.1'
PASSWORD = ''
REMOTE_HOST = ''
REMOTE_PASSWORD = ''
Image.MAX_IMAGE_PIXELS = 24_000_000


def init():
    for directory in (JOBS, ASSETS):
        directory.mkdir(parents=True, exist_ok=True)


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def identifier(value):
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError('識別子が無効です')
    return value


def records():
    with LOCK:
        return sorted((read(path) for path in JOBS.glob('*/job.json')), key=lambda row: row['created'])


def insert_jobs(payload, *, model_part=None, boss_crop=False):
    rows = payload['parts']
    if not isinstance(rows, list) or not 1 <= len(rows) <= len(PARTS):
        raise ValueError('部位を選択してください')
    label = str(payload.get('name', '')).strip()[:100] or '防具'
    seed = int(payload.get('seed', 20261207))
    if not 0 <= seed <= 4294967295:
        raise ValueError('シードは0〜4294967295です')
    mode = payload.get('mode', 'hunyuan')
    if mode not in ('hunyuan', 'multiview', 'silhouette'):
        raise ValueError('形状の作り方が無効です')
    batch = uuid4().hex
    accepted_parts = (model_part,) if model_part else PARTS
    prepared = []
    for row in rows:
        part = row['part']
        if part not in accepted_parts or 'front' not in row['views']:
            raise ValueError('部位と正面画像を指定してください')
        required = BOSS_VIEWS if model_part == 'boss' else VIEWS
        if mode in ('multiview', 'silhouette') and set(row['views']) != set(required):
            raise ValueError('ボス生成には正面・真横・背面・真上が必要です' if model_part == 'boss'
                             else '三面図で生成するには各部位に正面・側面・背面が必要です')
        images = {}
        for view, spec in row['views'].items():
            if view not in required:
                raise ValueError('方向が無効です')
            image = SOURCE / 'parts/bull_triview_alpha.png' if spec['image'] == 'sample' else ASSETS / (identifier(spec['image']) + '.png')
            box = spec['box']
            if (len(box) != 4 or not all(isinstance(n, (int, float)) and 0 <= n <= 1 for n in box)
                    or box[2] - box[0] < .005 or box[3] - box[1] < .005):
                raise ValueError('切り抜き範囲を確認してください')
            images[view] = image, box
        prepared.append((part, images))
    inserted = []
    with LOCK:
        for part, images in prepared:
            key = uuid4().hex
            folder = JOBS / key
            folder.mkdir()
            for view, (image, box) in images.items():
                target = folder / (view + '.png')
                crop(image, box, target)
                if boss_crop:
                    with Image.open(target) as source:
                        rgba = boss_projects.transparent(source.convert('RGBA'))
                    rgba.save(target)
            fit = {} if model_part else deepcopy(BULL[part]['fit'])
            fit.pop('coversFace', None)
            job = dict(id=key, batch=batch, part=part, name=label, created=time.time(), status='queued',
                       seed=seed, low=bool(payload.get('low')), attempt=1, fit=fit, attempts=[], views=list(images),
                       mode=mode, faceOpening=bool(payload.get('faceOpening')) and part == 'head',
                       unlit=bool(payload.get('unlit')))
            if boss_crop:
                job['bossComponent'] = True
            if model_part == 'weapon' and payload.get('weaponType'):
                job['weaponType'] = payload['weaponType']
            inserted.append((folder, job))
        for folder, job in inserted:
            save_json(folder / 'job.json', job)
    return [job for _, job in inserted]


def queue_boss(data):
    name = content.text(data.get('name'), 80, 'ボス名', True)
    images = data.get('images')
    if not isinstance(images, list) or len(images) != len(BOSS_VIEWS):
        raise ValueError('正面・真横・背面・真上の4方向を登録してください')
    views = {view: {'image': identifier(image), 'box': [0, 0, 1, 1]}
             for view, image in zip(BOSS_VIEWS, images)}
    return insert_jobs({'name': name, 'mode': 'multiview', 'parts': [{'part': 'boss', 'views': views}]}, model_part='boss')[0]


def retexture_boss(key, payload):
    boundary = payload.get('headBoundary')
    if boundary is not None and (type(boundary) not in (int, float) or not .15 <= boundary <= .55):
        raise ValueError('首の境目は画像の左から15〜55%です')
    with LOCK:
        source = JOBS / identifier(key)
        job = read(source / 'job.json')
        if job['status'] != 'done' or job['part'] != 'boss' or job.get('bossComponent') or set(job['views']) != set(BOSS_VIEWS):
            raise ValueError('4方向で生成済みの全身ボスを選んでください')
        name = job.get('textureName', job['name'])
        row_id = uuid4().hex
        folder = JOBS / row_id
        folder.mkdir()
        for file in ('raw.glb', *(view + '.png' for view in BOSS_VIEWS)):
            shutil.copyfile(source / file, folder / file)
    triangles = texture_glb(folder, job.get('unlit', False), multiview=True, full_boss=True,
                            head_boundary=boundary)
    result = {k:job[k] for k in ('part','views','mode','seed','low','fit','unlit') if k in job}
    result.update(id=row_id, batch=row_id, name=(name[:77]+'（色分け）'), textureName=name,
                  status='done', created=time.time(), attempt=1, attempts=[], triangles=triangles,
                  detectedHeadBoundary=read(folder / 'texture-regions.json')['headBoundary'])
    with LOCK:
        save_json(folder / 'job.json', result)
    return result


WEAPON_TYPES = {'sword': '片手剣', 'dual': '双剣', 'greatsword': '大剣',
                'spear': '槍', 'hammer': 'ハンマー', 'bow': '弓'}
DEFAULT_WEAPON_GRIP = [0, 0, 0, 0, 0, 0, 1, 1, 1]


def queue_weapon(data):
    name = data.get('name')
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
        raise ValueError('武器名は1〜80文字で入力してください')
    name = name.strip()
    weapon_type = data.get('weaponType')
    if 'weaponType' in data and weapon_type not in WEAPON_TYPES.values():
        raise ValueError('武器種を選択してください')
    images = data.get('images')
    if isinstance(images, list) and len(images) in (1, 3):
        images = dict(zip(VIEWS, images))
    if not isinstance(images, dict) or set(images) not in ({'front'}, set(VIEWS)):
        raise ValueError('正面1枚、または正面・側面・背面をすべて指定してください')
    views = {view: {'image': identifier(images[view]), 'box': [0, 0, 1, 1]}
             for view in VIEWS if view in images}
    if any(not (ASSETS / (spec['image'] + '.png')).is_file() for spec in views.values()):
        raise ValueError('画像をアップロードし直してください')
    mode = 'multiview' if len(views) == 3 else 'hunyuan'
    return insert_jobs({'name': name, 'weaponType': weapon_type, 'mode': mode,
                        'parts': [{'part': 'weapon', 'views': views}]},
                       model_part='weapon')[0]


WEAPON_JOINTS = {'hips', 'spine', 'chest', 'neck', 'head', 'uArmL', 'fArmL', 'handL',
                 'uArmR', 'fArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'}


def bounded(value, minimum, maximum):
    return type(value) in (int, float) and minimum <= value <= maximum


def validate_weapon_grip(grip):
    if (not isinstance(grip, list) or len(grip) != 9 or
            not all(bounded(n, -2, 2) for n in grip[:3]) or
            not all(bounded(n, -360, 360) for n in grip[3:6]) or
            not all(bounded(n, .05, 5) for n in grip[6:])):
        raise ValueError('握り位置の設定を確認してください')


def validate_weapon_anchor(anchor):
    if anchor is not None and (not isinstance(anchor, list) or len(anchor) != 3 or
                               not all(bounded(value, -1, 1) for value in anchor)):
        raise ValueError('柄の中心を確認してください')


def validate_motion_edit(asset, segments):
    if not isinstance(asset, str) or not asset.startswith('img/studio/'):
        raise ValueError('モーション素材を確認してください')
    name = asset.removeprefix('img/studio/')
    if not content.ASSET.fullmatch(name) or not name.endswith('.glb'):
        raise ValueError('モーション素材を確認してください')
    source = content.TRIAL_ASSETS / name
    if not source.is_file():
        source = content.LIVE_ASSETS / name
    if not source.is_file() or source.stat().st_size > 250_000:
        raise ValueError('モーション素材が見つかりません')
    duration = content.validate_weapon_motion(source.read_bytes())
    if segments is None:
        return None
    if not isinstance(segments, list) or not 1 <= len(segments) <= 30:
        raise ValueError('分割できるのは30区間までです')
    previous = None
    edited_duration = 0
    checked = []
    for segment in segments:
        if not isinstance(segment, dict):
            raise ValueError('モーションの区間を確認してください')
        start, end, speed = (segment.get(key) for key in ('start', 'end', 'speed'))
        if (not bounded(start, 0, duration + 1e-5) or not bounded(end, 0, duration + 1e-5)
                or not bounded(speed, .1, 4) or end <= start
                or (previous is not None and start != previous)):
            raise ValueError('区間の開始・終了と再生速度を確認してください')
        checked.append({'start': start, 'end': end, 'speed': speed})
        previous = end
        edited_duration += (end - start) / speed
    if not .001 <= edited_duration <= 30:
        raise ValueError('編集後の長さは30秒以内にしてください')
    return checked


def validate_motion_record(imported):
    if not isinstance(imported, dict):
        raise ValueError('割り当てるモーションを確認してください')
    asset = imported.get('asset')
    return {'asset': asset, 'name': content.text(imported.get('name'), 80, 'モーション名', True),
            'segments': validate_motion_edit(asset, imported.get('segments'))}


def combo_directions_overlap(first, second):
    first_sequence, second_sequence = first.get('sequence'), second.get('sequence')
    if first_sequence and second_sequence:
        return first_sequence.endswith(second_sequence) or second_sequence.endswith(first_sequence)
    if first_sequence or second_sequence:
        sequence, direction = (first_sequence, second['direction']) if first_sequence else (second_sequence, first['direction'])
        final = {'↑': ('up',), '↗': ('up', 'right'), '→': ('right',), '↘': ('down', 'right'),
                 '↓': ('down',), '↙': ('down', 'left'), '←': ('left',), '↖': ('up', 'left')}
        return direction == 'any' or direction in final[sequence[-1]]
    return 'any' in (first['direction'], second['direction']) or first['direction'] == second['direction']


def validate_weapon_combo(combo):
    if combo is None:
        return None
    if not isinstance(combo, dict):
        raise ValueError('攻撃コマンドを確認してください')
    slots = ('atk1', 'atk2', 'atk3')
    motions, rules = combo.get('motions'), combo.get('rules')
    if not isinstance(motions, dict) or not motions.keys() <= set(slots) or not isinstance(rules, list) or len(rules) > 12:
        raise ValueError('攻撃枠と派生の件数を確認してください')
    checked = []
    for rule in rules:
        if not isinstance(rule, dict):
            raise ValueError('攻撃コマンドを確認してください')
        origin, target, button, direction, start, end = (rule.get(key) for key in ('from', 'to', 'button', 'direction', 'start', 'end'))
        sequence = rule.get('sequence', '')
        if (origin not in slots or target not in slots or button not in ('attack', 'branch') or
                direction not in ('any', 'neutral', 'up', 'down', 'left', 'right') or
                not bounded(start, 0, 100) or not bounded(end, 0, 100) or end <= start):
            raise ValueError('派生元・ボタン・受付範囲・派生先を確認してください')
        if (not isinstance(sequence, str) or (sequence and (
                not re.fullmatch(r'[↑↗→↘↓↙←↖]{2,4}', sequence)
                or any(first == second for first, second in zip(sequence, sequence[1:]))))):
            raise ValueError('連続方向は矢印2〜4個で指定してください。同じ方向の連続は使えません')
        if sequence:
            direction = 'any'
        entry = {'from': origin, 'to': target, 'button': button, 'direction': direction,
                 'start': start, 'end': end}
        if sequence:
            entry['sequence'] = sequence
        for previous in checked:
            if (previous['from'] == origin and previous['button'] == button and
                    max(start, previous['start']) <= min(end, previous['end']) and
                    combo_directions_overlap(entry, previous)):
                raise ValueError('同じ入力で発動する派生の受付範囲が重なっています')
        checked.append(entry)
    if not (motions or rules):
        return None
    return {'motions': {slot: validate_motion_record(motion) for slot, motion in motions.items()}, 'rules': checked}


def save_weapon_settings(job, payload):
    grip = payload.get('grip')
    frames = payload.get('frames')
    validate_weapon_grip(grip)
    anchor = payload.get('gripAnchor', job.get('weaponSettings', {}).get('gripAnchor'))
    validate_weapon_anchor(anchor)
    if not isinstance(frames, list) or len(frames) > 60:
        raise ValueError('ポーズは60件までです')
    previous = -1
    for frame in frames:
        if not isinstance(frame, dict):
            raise ValueError('ポーズの形式を確認してください')
        seconds, joints = frame.get('time'), frame.get('joints')
        if not bounded(seconds, 0, 10) or seconds <= previous or not isinstance(joints, dict) or not joints.keys() <= WEAPON_JOINTS:
            raise ValueError('ポーズの時間と関節を確認してください')
        for angles in joints.values():
            if not isinstance(angles, list) or len(angles) != 3 or not all(bounded(n, -180, 180) for n in angles):
                raise ValueError('関節の角度を確認してください')
        previous = seconds
    imported = payload.get('motion', job.get('weaponSettings', {}).get('motion'))
    if imported is not None:
        imported = validate_motion_record(imported)
    combo = validate_weapon_combo(payload.get('combo', job.get('weaponSettings', {}).get('combo')))
    job['weaponSettings'] = {'grip': grip, 'frames': frames}
    if anchor is not None:
        job['weaponSettings']['gripAnchor'] = anchor
    if imported is not None:
        job['weaponSettings']['motion'] = imported
    if combo is not None:
        job['weaponSettings']['combo'] = combo


def draft_models():
    return {key for draft in content.read(content.DRAFTS, {}).values() for key in draft.get('models', {}).values()}


def boss_job_references():
    return {part[field] for path in boss_projects.PROJECTS.glob('*.json')
            for part in read(path)['parts'] for field in ('job', 'pending') if part[field]}


def delete_job(path, job, payload):
    if payload.get('confirmed') is not True:
        raise ValueError('削除を確認してください')
    if job['status'] == 'running':
        raise ValueError('生成中のモデルは中断後に削除してください')
    if job['id'] in boss_job_references():
        raise ValueError('ボス工房で使用中です。パーツから外して保存してください')
    if job['id'] in draft_models():
        raise ValueError('防具の下書きで使用中です。下書きからモデルを外して保存してください')
    folder = path.parent
    if folder.resolve() != JOBS.resolve() / identifier(job['id']) or folder.is_symlink() or folder.is_junction():
        raise ValueError('削除先が無効です')
    job['status'] = 'deleting'
    save_json(path, job)
    for entry in folder.iterdir():
        if entry == path:
            continue
        if entry.is_dir() and not (entry.is_symlink() or entry.is_junction()):
            if entry.resolve().parent != folder.resolve():
                raise ValueError('削除先が無効です')
            shutil.rmtree(entry)
        elif entry.is_junction():
            entry.rmdir()
        else:
            entry.unlink()
    path.unlink()
    folder.rmdir()
    return {'deleted': job['id']}


def update_job(key, action, payload):
    path = JOBS / identifier(key) / 'job.json'
    with LOCK:
        job = read(path)
        state = job['status']
        if action in ('resume', 'retry', 'regenerate') and job['part'] == 'boss' and 'top' not in job['views']:
            raise ValueError('正面・真横・背面・真上を登録して、新しく生成してください')
        if action == 'delete':
            return delete_job(path, job, payload)
        if action == 'weapon-settings' and state == 'done' and job['part'] == 'weapon':
            save_weapon_settings(job, payload)
        elif action == 'pause' and state == 'queued':
            job['status'] = 'paused'
        elif action == 'pause' and state == 'running' and job.get('prompt') and not job.get('pauseRequested'):
            prompt = job['prompt']
            job['pauseRequested'] = True
            save_json(path, job)
            try:
                COMFY.request('/queue', {'delete': [prompt]})
                COMFY.request('/interrupt', {'prompt_id': prompt})
            except OSError:
                job['pauseRequested'] = False
                save_json(path, job)
                raise
        elif action == 'resume' and state == 'paused':
            job['status'] = 'queued'
        elif action == 'retry' and state in ('done', 'failed'):
            if state == 'done' and job['id'] in boss_job_references():
                raise ValueError('ボス工房で使用中のモデルは、部位の再生成を使ってください')
            archive_attempt(job)
            job['status'] = 'queued'
            job['low'] = bool(payload.get('low', job['low']))
            job.pop('qualityRetries', None)
            job['seed'] = (job['seed'] + 1) % 2**32 if payload.get('newSeed') else job['seed']
        elif action == 'fit' and state == 'done':
            numbers = payload['transform']
            if len(numbers) != 9 or not all(isinstance(n, (int, float)) and math.isfinite(n) for n in numbers):
                raise ValueError('調整値を確認してください')
            if any(abs(n) > 2 for n in numbers[:3]) or any(not 0.05 <= n <= 5 for n in numbers[6:]):
                raise ValueError('位置または縮尺が範囲外です')
            if payload.get('mirror'):
                if not job['part'].endswith(('L', 'R')):
                    raise ValueError('左右のある部位を選択してください')
                opposite = job['part'][:-1] + ('R' if job['part'].endswith('L') else 'L')
                sibling = next((row for row in records() if row['batch'] == job['batch']
                                and row['part'] == opposite and row['status'] == 'done'), None)
                if not sibling:
                    raise ValueError('同じバッチに反対側の生成済みモデルがありません')
                sibling['transform'] = [v * sign for v, sign in zip(numbers, [-1, 1, 1, 1, -1, -1, 1, 1, 1])]
                save_json(JOBS / sibling['id'] / 'job.json', sibling)
            job.update(transform=numbers, coversFace=bool(payload.get('coversFace')))
        elif action == 'regenerate' and state == 'done':
            new_id = uuid4().hex
            folder = JOBS / new_id
            folder.mkdir()
            for view in job['views']:
                shutil.copyfile(path.parent / (view + '.png'), folder / (view + '.png'))
            fresh = {key: value for key, value in job.items() if key in (
                'part', 'name', 'seed', 'low', 'fit', 'views', 'mode', 'faceOpening', 'unlit', 'transform', 'coversFace',
                'weaponType', 'weaponSettings', 'bossComponent',
            )}
            fresh.update(id=new_id, batch=uuid4().hex, created=time.time(), status='queued', attempt=1, attempts=[])
            if fresh['mode'] != 'silhouette':
                fresh['seed'] = (fresh['seed'] + 1) % 2**32
            save_json(folder / 'job.json', fresh)
            return fresh
        else:
            raise ValueError('現在の状態では実行できません')
        save_json(path, job)
        return job


def delete_jobs(payload):
    ids = payload.get('ids')
    if payload.get('confirmed') is not True or not isinstance(ids, list) or not ids:
        raise ValueError('削除する履歴を選んで確認してください')
    ids = dict.fromkeys(identifier(key) for key in ids)
    deleted, failed = [], []
    for key in ids:
        try:
            update_job(key, 'delete', payload)
        except FileNotFoundError:
            if (JOBS / key / 'job.json').exists():
                failed.append({'id': key, 'error': '一部のファイルを削除できませんでした'})
            else:
                deleted.append(key)
        except (OSError, ValueError) as error:
            failed.append({'id': key, 'error': str(error)})
        else:
            deleted.append(key)
    return {'deleted': deleted, 'failed': failed}


def archive_attempt(job):
    fields = ('status', 'prompt', 'samples', 'seconds', 'error', 'triangles', 'started', 'connectionError', 'cached', 'cacheKey')
    job['attempts'].append({key: job.pop(key) for key in fields if key in job})
    job['attempt'] += 1


def worker(server):
    execution_state = ctypes.windll.kernel32.SetThreadExecutionState
    continuous = 0x80000000
    system_required = 0x00000001
    awake = False
    while True:
        with LOCK:
            if getattr(server, 'closing', False):
                return
            jobs = records()
            job = next((row for row in jobs if row['status'] == 'running'), None)
            if job is None:
                job = next((row for row in jobs if row['status'] == 'queued'), None)
                if job:
                    job['status'] = 'running'
                    save_json(JOBS / job['id'] / 'job.json', job)
        if not job:
            if awake:
                execution_state(continuous)
                awake = False
            time.sleep(2)
            continue
        if not awake:
            awake = bool(execution_state(continuous | system_required))
        folder = JOBS / job['id']

        def update(**fields):
            notification = None
            with LOCK:
                job.update(read(folder / 'job.json'))
                job.update(fields)
                save_json(folder / 'job.json', job)
                if fields.get('status') in ('done', 'failed') and push.SUBSCRIPTIONS.exists():
                    batch = [row['status'] for row in records() if row['batch'] == job['batch']]
                    if all(state in ('done', 'failed') for state in batch):
                        notification = (job['batch'], batch.count('done'), batch.count('failed'))
            if notification:
                Thread(target=push.send_batch, args=notification, daemon=True).start()

        try:
            completed = execute(folder, job, update)
            if not completed:
                update(status='queued')
                time.sleep(3)
        except Interrupted:
            with LOCK:
                job.update(read(folder / 'job.json'))
                job.update(status='paused', pauseRequested=False, seconds=round(time.time() - job.get('started', time.time()), 1))
                archive_attempt(job)
                job['status'] = 'paused'
                save_json(folder / 'job.json', job)
        except MeshQualityError as error:
            with LOCK:
                job.update(read(folder / 'job.json'))
                retries = job.get('qualityRetries', 0)
                if retries < 2 and not job.get('pauseRequested'):
                    job.update(status='failed', error=str(error))
                    archive_attempt(job)
                    job.update(status='queued', qualityRetries=retries + 1, seed=(job['seed'] + 1) % 2**32)
                else:
                    job.update(status='failed', pauseRequested=False,
                               error=str(error) + '。別シードでも解消しなかったため停止しました')
                save_json(folder / 'job.json', job)
        except HTTPError as error:
            update(status='failed', error=error.read(4000).decode('utf-8', 'replace'))
        except URLError as error:
            if job.get('prompt'):
                update(connectionError=str(error.reason))
            else:
                update(status='queued', connectionError=str(error.reason))
            time.sleep(5)
        except Exception as error:
            elapsed = round(time.time() - job.get('started', time.time()), 1)
            if not job['low'] and any(marker in str(error).lower() for marker in ('out of memory', 'allocation on device', 'cuda oom')):
                with LOCK:
                    job.update(read(folder / 'job.json'))
                    job.update(status='failed', seconds=elapsed, error='VRAM不足。低VRAM設定で自動再試行。 ' + str(error))
                    archive_attempt(job)
                    job.update(status='queued', low=True, pauseRequested=False)
                    save_json(folder / 'job.json', job)
            else:
                update(status='failed', seconds=elapsed, error=str(error))
        finally:
            if job.get('mode') != 'silhouette' and (job.get('started') or job.get('attempts')):
                try:
                    queue = COMFY.data('/queue')
                    if not queue['queue_running'] and not queue['queue_pending']:
                        COMFY.request('/free', {'unload_models': True, 'free_memory': True})
                except (ValueError, OSError):
                    pass


def stage_rows():
    path = DATA / 'stages.json'
    return read(path) if path.exists() else []


def store_motion(raw, fbx=False):
    if fbx:
        raw = mixamo.convert(raw)
    content.validate_weapon_motion(raw)
    with LOCK:
        return {'asset': content.asset_bytes(content.TRIAL_ASSETS, raw, '.glb')}


def content_status():
    current = content.live()
    staged = content.read(content.TRIAL, {})
    expected = staged.get('base')
    changes = []
    if expected:
        for kind in ('armor', 'stages', 'weapons'):
            old, new = current.get(kind, {}), staged['data'].get(kind, {})
            changes.extend({'kind': kind, 'id': key, 'name': row['name'],
                            'action': '追加' if key not in old else '更新'}
                           for key, row in new.items() if old.get(key) != row)
    return {'drafts': content.read(content.DRAFTS, {}), 'published': current['armor'],
            'revision': content.revision(current), 'trialBase': expected,
            'changes': changes, 'backups': content.backups()}


def active_manifest():
    current = content.live()
    base = content.revision(current)
    staged = content.read(content.TRIAL, {})
    return base, staged['data'] if staged.get('base') == base else current


def save_registered_fit(data):
    base, manifest = active_manifest()
    key, part = data['id'], data['part']
    row = content.registered_armor(key, manifest)
    fit = row['parts'][part]
    values = data['transform']
    if (not isinstance(values, list) or len(values) != 9 or
            not all(isinstance(n, (int, float)) and math.isfinite(n) for n in values) or
            any(abs(n) > 2 for n in values[:3]) or any(not 0.05 <= n <= 5 for n in values[6:])):
        raise ValueError('装着位置・縮尺を確認してください')
    if data.get('mirror'):
        other = part[:-1] + ('R' if part.endswith('L') else 'L')
        if not part.endswith(('L', 'R')) or other not in row['parts']:
            raise ValueError('反対側の部位がありません')
        row['parts'][other]['transform'] = [n * sign for n, sign in zip(values, (-1, 1, 1, 1, -1, -1, 1, 1, 1))]
    fit.update(transform=values, coversFace=bool(data.get('coversFace')))
    manifest['armor'][key] = row
    save_json(content.TRIAL, {'base': base, 'data': manifest})
    return row


def update_content(action, data):
    with LOCK:
        if action == 'trial-weapon':
            target = data.get('target', 'greatsword')
            if not isinstance(target, str) or target not in WEAPON_TYPES:
                raise ValueError('差し替える武器種を選んでください')
            shield = data.get('shield', False)
            if type(shield) is not bool or (shield and target not in ('sword', 'spear')):
                raise ValueError('盾を装備できる武器種は片手剣と槍です')
            weapon_type = WEAPON_TYPES[target]
            folder = JOBS / identifier(data['job'])
            job = read(folder / 'job.json')
            grip = data['grip']
            validate_weapon_grip(grip)
            anchor = data.get('gripAnchor')
            validate_weapon_anchor(anchor)
            row = content.compile_weapon(job, folder, weapon_type, grip, anchor)
            motion = data.get('motion')
            if motion is not None:
                segments = validate_motion_edit(motion, data.get('motionSegments'))
                row['motion'] = motion
                if segments is not None:
                    row['motionSegments'] = segments
            combo = validate_weapon_combo(data.get('combo'))
            if combo is not None:
                row['combo'] = combo
            if shield:
                row['shield'] = True
            if target == 'dual' and data.get('leftJob'):
                left_folder = JOBS / identifier(data['leftJob'])
                left = read(left_folder / 'job.json')
                settings = left.get('weaponSettings', {})
                left_grip = settings.get('grip', DEFAULT_WEAPON_GRIP)
                left_anchor = settings.get('gripAnchor')
                validate_weapon_grip(left_grip)
                validate_weapon_anchor(left_anchor)
                row['left'] = content.compile_weapon(left, left_folder, weapon_type, left_grip, left_anchor)
            base, manifest = active_manifest()
            manifest.setdefault('weapons', {})[target] = row
            save_json(content.TRIAL, {'base': base, 'data': manifest})
            return row
        if action == 'registered-fit':
            return save_registered_fit(data)
        if action == 'trial-batch':
            batch = data['batch']
            if not isinstance(batch, str) or not re.fullmatch(r'[a-f0-9]{32}', batch):
                raise ValueError('生成した防具一式を選んでください')
            jobs = records()
            required = {part for parts in content.SLOTS.values() for part in parts}
            models = {job['part']: job for job in jobs if job['batch'] == batch and job['status'] == 'done'}
            if not required <= models.keys():
                raise ValueError('一式の9部位すべての生成完了を待ってください')
            meta = content.metadata()
            stage = content.integer(data['stage'], 1, len(meta['stages']), 'ステージ')
            monster = data['monster']
            index = meta['stages'][stage]['bossMaterials'].get(monster)
            if index is None:
                raise ValueError('ステージと対応するボスを選んでください')
            count = content.integer(data['count'], 1, 999, '必要素材数')
            name = content.text(data['name'], 75, '防具一式の名前', True)
            current = content.live()
            base = content.revision(current)
            staged = content.read(content.TRIAL, {})
            manifest = staged['data'] if staged.get('base') == base else current
            drafts = content.read(content.DRAFTS, {})
            ids = {}
            for slot, parts in content.SLOTS.items():
                armor_id = 'studio_' + uuid5(UUID(hex=batch), slot).hex
                row = {**drafts.get(armor_id, {}), 'id': armor_id, 'slot': slot,
                       'name': name + 'の' + content.SLOT_NAMES[slot], 'stage': stage, 'monster': monster,
                       'materials': {f's{stage}_{index}': count},
                       'models': {part: models[part]['id'] for part in parts}}
                row.setdefault('hp', 0)
                draft = content.validate(row, jobs, complete=True)
                manifest['armor'][armor_id] = content.compile_armor(draft, jobs, content.TRIAL_ASSETS)
                drafts[armor_id] = draft
                ids[slot] = armor_id
            save_json(content.TRIAL, {'base': base, 'data': manifest})
            save_json(content.DRAFTS, drafts)
            return {'ids': ids}
        if action in ('draft', 'check', 'trial'):
            armor = content.validate(data, records(), complete=action != 'draft')
            if action == 'check':
                content.compile_armor(armor, records(), content.TRIAL_ASSETS)
                return {'valid': True}
            drafts = content.read(content.DRAFTS, {})
            if action == 'trial':
                current = content.live()
                base = content.revision(current)
                staged = content.read(content.TRIAL, {})
                manifest = staged['data'] if staged.get('base') == base else current
                manifest['armor'][armor['id']] = content.compile_armor(armor, records(), content.TRIAL_ASSETS, manifest['armor'].get(armor['id']))
                save_json(content.TRIAL, {'base': base, 'data': manifest})
            drafts[armor['id']] = armor
            save_json(content.DRAFTS, drafts)
            return armor
        if action == 'release':
            staged = read(content.TRIAL)
            return {'revision': content.release(staged['data'], staged['base'], data['confirmation'])}
        if action == 'backup':
            current = content.live()
            content.BACKUPS.mkdir(parents=True, exist_ok=True)
            save_json(content.BACKUPS / (content.revision(current) + '.json'), current)
            return content_status()
        if action == 'rollback':
            snapshot = data['snapshot']
            if data['confirmation'] != 'ロールバック' or snapshot not in content.backups():
                raise ValueError('バックアップと確認文字を指定してください')
            return {'revision': content.save_live(read(content.BACKUPS / (snapshot + '.json')))}
        if action == 'discard-trial':
            content.TRIAL.unlink(missing_ok=True)
            return content_status()
    raise ValueError('操作が見つかりません')


def save_stage(data):
    fields = ('id', 'name', 'desc', 'theme', 'unlock', 'length', 'relief', 'weather', 'time',
              'background', 'props', 'pool', 'boss', 'condition', 'reward', 'template')
    row = {field: data[field] for field in fields}
    lengths = {'name': 80, 'desc': 2000, 'theme': 30, 'unlock': 500, 'weather': 12, 'time': 12,
               'boss': 60, 'condition': 500, 'reward': 500}
    if any(not isinstance(row[field], str) or len(row[field]) > limit for field, limit in lengths.items()):
        raise ValueError('ステージの入力欄が長すぎるか、形式が無効です')
    if (not row['name'].strip() or not isinstance(row['length'], int) or not 200 <= row['length'] <= 12000
            or not isinstance(row['relief'], int) or not 0 <= row['relief'] <= 100):
        raise ValueError('ステージ名・長さ・起伏を確認してください')
    if row['template'] not in range(1, 9) or row['background'] not in range(5):
        raise ValueError('ひな形または背景素材が無効です')
    if not isinstance(row['pool'], list) or len(row['pool']) > 64:
        raise ValueError('雑魚の一覧が無効です')
    enemy_id = re.compile(r'[A-Za-z][A-Za-z0-9_]{0,59}')
    if any(not isinstance(key, str) or not enemy_id.fullmatch(key) for key in row['pool']) or (row['boss'] and not enemy_id.fullmatch(row['boss'])):
        raise ValueError('敵のIDを確認してください')
    if not isinstance(row['props'], list) or len(row['props']) > 100:
        raise ValueError('配置は100件までです')
    for entry in row['props']:
        kind = entry['kind']
        if kind not in ('tree', 'rock', 'obstacle', 'enemy', 'boss') or not 0 <= entry['x'] <= 1:
            raise ValueError('配置物の種類または位置が無効です')
        if kind in ('enemy', 'boss') and not enemy_id.fullmatch(entry['enemy']):
            raise ValueError('配置する敵のIDを確認してください')
    row['id'] = identifier(row['id']) if row['id'] else uuid4().hex
    with LOCK:
        rows = [item for item in stage_rows() if item['id'] != row['id']]
        save_json(DATA / 'stages.json', [*rows, row])
    return row


SESSION_COOKIE = '__Host-DokadonStudio'
SESSION_SECONDS = 30 * 24 * 60 * 60


def session_signature(expiry):
    message = f'dokadon-studio:{REMOTE_HOST}:{expiry}'.encode()
    return hmac.digest(REMOTE_PASSWORD.encode(), message, 'sha256').hex()


def valid_remote_session(header):
    cookie = SimpleCookie()
    try:
        cookie.load(header)
    except CookieError:
        return False
    session = cookie.get(SESSION_COOKIE)
    if not session:
        return False
    expiry, _, signature = session.value.partition('.')
    if not re.fullmatch(r'[0-9]{1,12}', expiry) or int(expiry) <= time.time():
        return False
    if not re.fullmatch(r'[0-9a-f]{64}', signature):
        return False
    return hmac.compare_digest(signature, session_signature(expiry))


class Handler(BaseHTTPRequestHandler):
    session_cookie = None

    def log_message(self, format, *args):
        if args and ('HTTP/1.' in str(args[0])) and str(args[1]) not in ('400', '500'):
            return
        super().log_message(format, *args)

    def send(self, data, content_type, status=200):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'SAMEORIGIN' if urlsplit(self.path).path == '/trial/hunt3d.html' else 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        if self.session_cookie:
            self.send_header('Set-Cookie', self.session_cookie)
        try:
            self.end_headers()
            self.wfile.write(data)
        except ConnectionError:
            # Reloading or closing a tab can cancel a request during a GPU sample.
            self.close_connection = True

    def json(self, data, status=200):
        self.send(json.dumps(data, ensure_ascii=False).encode(), 'application/json; charset=utf-8', status)

    def authorized(self):
        self.session_cookie = None
        allowed = {f'localhost:{PORT}', f'127.0.0.1:{PORT}', f'{HOST}:{PORT}'}
        host = self.headers.get('Host')
        remote = bool(REMOTE_HOST and self.client_address[0] == '127.0.0.1' and (
            host == REMOTE_HOST or (
                host in allowed and self.headers.get('X-Forwarded-Host') == REMOTE_HOST
            )
        ) and self.headers.get('X-Forwarded-Proto') == 'https')
        if not remote and host not in allowed:
            self.json({'error': '接続先が無効です'}, 403)
            return False
        origin = self.headers.get('Origin')
        expected_origin = f'https://{REMOTE_HOST}' if remote else f'http://{host}'
        if origin and origin != expected_origin:
            self.json({'error': '別のサイトからの操作は無効です'}, 403)
            return False
        password = REMOTE_PASSWORD if remote else PASSWORD
        if remote and valid_remote_session(self.headers.get('Cookie', '')):
            return True
        if password:
            expected = 'Basic ' + base64.b64encode(f'studio:{password}'.encode()).decode()
            actual = self.headers.get('Authorization', '').encode()
            if not hmac.compare_digest(actual, expected.encode()):
                self.send_response(401)
                self.send_header('WWW-Authenticate', 'Basic realm="DOKADON Studio", charset="UTF-8"')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return False
            if remote:
                expiry = str(int(time.time()) + SESSION_SECONDS)
                self.session_cookie = (f'{SESSION_COOKIE}={expiry}.{session_signature(expiry)}; '
                                       f'Max-Age={SESSION_SECONDS}; Path=/; Secure; HttpOnly; SameSite=Lax')
        return True

    def file(self, path):
        if not path.is_file():
            raise FileNotFoundError(path)
        mime = mimetypes.guess_type(path)[0] or 'application/octet-stream'
        if path.suffix in ('.js', '.html', '.css'):
            mime += '; charset=utf-8'
        data = path.read_bytes()
        if path in (SITE / 'index.html', SITE / 'offline.html', SITE / 'sw.js'):
            data = data.replace(b'{{STUDIO_VERSION}}', RUNNING_VERSION.encode('ascii'))
        self.send(data, mime)

    def published_armor(self, payload=None):
        catalog_path = ROOT / 'img/3d/hunter/catalog.json'
        sources_path = ROOT / 'tools/armor3d/sources.json'
        with LOCK:
            catalog = json.loads(catalog_path.read_bytes())
            if payload is None:
                return self.json(catalog)
            key, part = payload.get('set'), payload.get('part')
            if not isinstance(key, str) or not isinstance(part, str):
                raise ValueError('防具セットと部位を選んでください')
            parts = catalog['sets'].get(key, {}).get('parts', {})
            if part not in parts or 'bounds' not in parts[part]:
                raise ValueError('編集できる防具を選んでください')
            fit = deepcopy(parts[part])
            if payload.get('previous') != fit:
                raise ValueError('設定が更新されています。画面を再読み込みしてください')
            values = payload.get('values')
            limits = {'armPitch': (-180, 180), 'waistFollow': (0, 1)}
            optional = {'upperOffset', 'wristOffset', 'frontOffset', 'outerOffset', *limits}
            if not isinstance(values, dict) or not set(map(str, range(6))) <= values.keys():
                raise ValueError('装着設定を確認してください')
            for name, value in values.items():
                low, high = limits.get(name, (.01, 2) if name in ('0', '1', '2') else (-2, 2))
                if type(value) not in (int, float) or not low <= value <= high:
                    raise ValueError('装着設定が範囲外です')
                if name in ('0','1','2','3','4','5'):
                    fit['bounds'][int(name)] = value
                elif name in optional and (name in fit or name == 'armPitch' and part.startswith(('arm', 'upperArm'))):
                    fit[name] = value
                else:
                    raise ValueError('編集できない項目です')
            sources = json.loads(sources_path.read_bytes())
            previous_sources = deepcopy(sources)
            sources['sets'][key]['parts'][part]['fit'] = fit
            parts[part] = fit
            save_json(sources_path, sources)
            try:
                save_json(catalog_path, catalog)
            except OSError:
                save_json(sources_path, previous_sources)
                raise
            return self.json(fit)

    def do_GET(self):
        if not self.authorized():
            return
        request = urlsplit(self.path)
        path = unquote(request.path)
        try:
            routed = hunter2d_routes.get(path, DATA, ROOT)
            if routed:
                kind, value = routed
                return self.json(value) if kind == 'json' else self.file(value)
            if path == '/api/motion-library':
                return self.json(motion_library.catalog())
            match = re.fullmatch(r'/api/bosses/([a-f0-9]{32})', path)
            if match:
                job = read(JOBS / match[1] / 'job.json')
                if job['part'] != 'boss' or job['status'] != 'done' or job.get('bossComponent'):
                    raise FileNotFoundError(path)
                return self.json({'id': job['id'], 'name': job['name'],
                                  'model': '/jobs/' + job['id'] + '/armor.glb?attempt=' + str(job['attempt'])})
            if path == '/api/boss-paint':
                return self.json([{'enemy': file.parent.name, 'name':read(file)['name']}
                                  for file in sorted(boss_projects.GAME.glob('*/boss.json'))])
            if path.startswith('/api/boss-paint/'):
                return self.json(boss_paint.get(path.rsplit('/',1)[-1],read))
            if path == '/api/boss-registration':
                with LOCK:
                    return self.json(boss_routes.registration_options(read))
            if path == '/api/boss-projects':
                with LOCK:
                    return self.json([read(file) for file in sorted(boss_projects.PROJECTS.glob('*.json'))])
            if path == '/api/jobs':
                with LOCK:
                    in_draft = draft_models()
                    in_boss = boss_job_references()
                    return self.json([{**job, 'inDraft': job['id'] in in_draft,
                                       'inBoss': job['id'] in in_boss} for job in records()])
            if path == '/api/published-armor':
                return self.published_armor()
            if path == '/api/armor-options':
                return self.json(content.metadata())
            match = re.fullmatch(r'/api/registered-armor/([A-Za-z0-9_]+)', path)
            if match:
                with LOCK:
                    return self.json(content.registered_armor(match[1], active_manifest()[1]))
            if path == '/api/content':
                with LOCK:
                    return self.json(content_status())
            if path == '/api/models':
                with LOCK:
                    status = content_status()
                    rows = {job['id']: dict(job, bytes=(JOBS / job['id'] / 'armor.glb').stat().st_size)
                            for job in records() if job['status'] == 'done' and job['part'] in PARTS and (JOBS / job['id'] / 'armor.glb').is_file()}
                    for refs, flag in (
                        (status['drafts'].values(), '下書き'),
                        (status['published'].values(), '使用中'),
                    ):
                        for armor in refs:
                            models = armor.get('models', {}) or {key: part.get('sourceJob') for key, part in armor.get('parts', {}).items()}
                            for job_id in models.values():
                                if job_id in rows:
                                    rows[job_id].update(usage=flag, stage=armor['stage'], monster=armor['monster'])
                    return self.json(list(rows.values()))
            if path == '/api/stages':
                with LOCK:
                    return self.json(stage_rows())
            if path == '/game-rig.js':
                return self.send(rig_source().encode(), 'text/javascript; charset=utf-8')
            if path == '/stage-templates.js':
                source = (ROOT / 'index.html').read_text(encoding='utf-8')
                start = source.index('const STAGES=[')
                end = source.index('\n];', start) + len('\n];')
                return self.send(('export ' + source[start:end]).encode(), 'text/javascript; charset=utf-8')
            if path == '/api/sample':
                return self.json({part: {view: {'image': 'sample', 'box': spec[view + 'Box']}
                                        for view in VIEWS} for part, spec in BULL.items()})
            if path == '/api/alive':
                return self.json({'studio': True, 'instance': INSTANCE, 'version': RUNNING_VERSION,
                                  'availableVersion': studio_version()})
            if path == '/api/push-key':
                try:
                    return self.json({'key': push.public_key()})
                except ImportError:
                    return self.json({'error': '通知を使うにはStudioの依存ライブラリを更新してください'}, 503)
            if path == '/api/status':
                try:
                    queue = COMFY.data('/queue')
                    online = True
                    busy = len(queue['queue_running']) + len(queue['queue_pending'])
                except OSError:
                    online, busy = False, 0
                return self.json(dict(online=online, busy=busy, gpu=sample()))
            if path == '/offline':
                return self.file(SITE / 'offline.html')
            if path in ('/blender/hunter-attack.blend', '/blender/hunter-attack.motion.glb'):
                return self.file(SITE / path.lstrip('/'))
            if path in ('/offline.js', '/offline-store.js', '/', '/app.js', '/preview.js', '/fit-controls.js', '/weapon.js', '/weapon-motions.js', '/motion-editor.js', '/weapon-combo.js', '/published-fit.js', '/content.js', '/boss-editor.js', '/boss-templates.js', '/boss-paint.js', '/style.css', '/sw.js', '/manifest.webmanifest'):
                return self.file(SITE / ('index.html' if path == '/' else path[1:]))
            if path == '/trial/game-content.js':
                staged = content.read(content.TRIAL, {})
                source = 'globalThis.DOKADON_TRIAL = true;\n' + content.script(staged['data'] if staged else content.live())
                return self.send(source.encode(), 'text/javascript; charset=utf-8')
            if path in ('/trial/', '/trial/index.html', '/trial/hunt3d.html'):
                return self.file(ROOT / ('hunt3d.html' if path.endswith('hunt3d.html') else 'index.html'))
            match = re.fullmatch(r'/trial/boss-project-data/([a-f0-9]{32})/(boss\.json|[a-f0-9]{32}/[a-f0-9]{32}\.glb)', path)
            if match:
                return self.file(boss_projects.TRIALS / match[1] / match[2])
            if path in ('/trial/boss-rig.js', '/boss-rig.js'):
                return self.file(ROOT / 'boss-rig.js')
            if path.startswith('/trial/'):
                relative = path.removeprefix('/trial/')
                if relative.startswith('img/studio/'):
                    name = relative.removeprefix('img/studio/')
                    if content.ASSET.fullmatch(name):
                        candidate = content.TRIAL_ASSETS / name
                        return self.file(candidate if candidate.is_file() else content.LIVE_ASSETS / name)
                if relative.split('/')[0] in ('img', 'lib', 'sound'):
                    asset = (ROOT / relative).resolve()
                    if asset.is_relative_to(ROOT / relative.split('/')[0]):
                        return self.file(asset)
            if path == '/assets/sample.png':
                return self.file(SOURCE / 'parts/bull_triview_alpha.png')
            if re.fullmatch(r'/assets/[a-f0-9]{32}\.png', path):
                return self.file(ASSETS / path.split('/')[-1])
            match = re.fullmatch(r'/jobs/([a-f0-9]{32})/weapon\.glb', path)
            if match:
                folder = JOBS / match[1]
                job = read(folder / 'job.json')
                if job['part'] != 'weapon' or job['status'] != 'done':
                    raise FileNotFoundError(path)
                try:
                    scale = [float(value) for value in parse_qs(request.query).get('scale', [''])[0].split(',')]
                except ValueError:
                    raise ValueError('武器の寸法を確認してください') from None
                if len(scale) != 3 or not all(.05 <= value <= 5 for value in scale):
                    raise ValueError('武器の寸法を確認してください')
                return self.send(scaled_weapon_glb(folder / 'armor.glb', scale), 'model/gltf-binary')
            if re.fullmatch(r'/jobs/[a-f0-9]{32}/(armor\.glb|side\.webp|(front|side|back|top)\.png)', path):
                return self.file(JOBS.joinpath(*path.split('/')[2:]))
            if path.startswith('/lib/') or re.fullmatch(r'/img/3d/hunter/(?:base|[a-z0-9_]+_[A-Za-z]+)(?:_(?:front|back|side)\.webp|\.glb)', path) or re.fullmatch(r'/img/bg/stage[1-4]_(near|mid|far)\.png', path):
                asset = (ROOT / path.lstrip('/')).resolve()
                if asset.is_relative_to(ROOT / 'lib') or asset.is_relative_to(ROOT / 'img/3d/hunter') or asset.is_relative_to(ROOT / 'img/bg'):
                    return self.file(asset)
            raise FileNotFoundError(path)
        except FileNotFoundError:
            self.json({'error': 'ファイルがありません'}, 404)
        except ValueError as error:
            self.json({'error': str(error)}, 400)

    def do_POST(self):
        if not self.authorized():
            return
        try:
            request = urlsplit(self.path)
            path = request.path
            length = int(self.headers.get('Content-Length', '0'))
            limit = 24_000_000 if path == '/api/image' else 200_000
            if path == '/api/weapon-motion':
                limit = 250_000
            if path == '/api/weapon-motion/mixamo':
                limit = mixamo.MAX_FBX
            if path in ('/api/boss-projects/save', '/api/boss-paint'):
                limit = 1_500_000
            if path.startswith('/api/hunter2d'):
                limit = hunter2d_routes.MAX_UPLOAD
            if not 0 < length <= limit:
                raise ValueError('送信サイズを確認してください')
            if path.startswith('/api/hunter2d'):
                result = hunter2d_routes.post(path, parse_qs(request.query), self.rfile.read(length),
                                              self.headers.get_content_type(), DATA, ROOT)
                if result is None:
                    return self.json({'error': '操作が見つかりません'}, 404)
                return self.json(result)
            if path == '/api/weapon-motion':
                return self.json(store_motion(self.rfile.read(length)), 201)
            if path == '/api/weapon-motion/mixamo':
                return self.json(store_motion(self.rfile.read(length), fbx=True), 201)
            if path == '/api/image':
                from io import BytesIO
                key = uuid4().hex
                with Image.open(BytesIO(self.rfile.read(length))) as source:
                    if source.format not in ('PNG', 'JPEG', 'WEBP') or source.width * source.height > Image.MAX_IMAGE_PIXELS:
                        raise ValueError('画像はPNG、JPEG、WebPで2400万画素以下にしてください')
                    image = ImageOps.exif_transpose(source).convert('RGBA')
                    if request.query == 'layout=boss':
                        boxes = boss_sheet_boxes(image, count=len(BOSS_VIEWS))
                        images = {}
                        for view, box in zip(BOSS_VIEWS, boxes):
                            image_id = uuid4().hex
                            view_image = image.crop(tuple(round(n * size) for n, size in zip(box, image.size * 2)))
                            view_image.save(ASSETS / (image_id + '.png'))
                            images[view] = image_id
                        return self.json({'images': images})
                    crops = None
                    if request.query in ('layout=parts', 'layout=auto'):
                        try:
                            crops = read_sheet(image)
                        except ValueError:
                            if request.query == 'layout=parts':
                                raise
                    image.save(ASSETS / (key + '.png'))
                return self.json({'id': key, 'crops': crops})
            if self.headers.get_content_type() != 'application/json':
                raise ValueError('送信形式が無効です')
            data = json.loads(self.rfile.read(length))
            if getattr(self.server, 'closing', False):
                return self.json({'error': 'Studioの終了処理中です'}, 409)
            if path == '/api/motion-library/load':
                raw, suffix = motion_library.read_file(data.get('path'))
                return self.json(store_motion(raw, fbx=suffix == '.fbx'), 201)
            if path in ('/api/shutdown', '/api/restart'):
                host = self.headers.get('Host')
                restart = path == '/api/restart'
                local = (self.client_address[0] == '127.0.0.1'
                         and host in {f'localhost:{PORT}', f'127.0.0.1:{PORT}'}
                         and self.headers.get('Origin') == f'http://{host}'
                         and not self.headers.get('X-Forwarded-Host')
                         and not self.headers.get('X-Forwarded-Proto'))
                remote = (REMOTE_HOST and REMOTE_PASSWORD
                          and self.headers.get('Origin') == f'https://{REMOTE_HOST}'
                          and self.headers.get('X-Forwarded-Proto') == 'https')
                if not (local or restart and remote):
                    return self.json({'error': 'PCのStudioまたは認証済みのスマホ接続から操作してください'}, 403)
                with LOCK:
                    if getattr(self.server, 'closing', False):
                        return self.json({'error': 'Studioの終了処理中です'}, 409)
                    if any(job['status'] in ('queued', 'running', 'deleting') for job in records()):
                        return self.json({'error': '生成や削除が完了してから操作してください'}, 409)
                    self.server.closing = True
                    self.server.restart_requested = restart
                try:
                    self.json({'ok': True, 'instance': INSTANCE, 'version': RUNNING_VERSION,
                               'availableVersion': studio_version()})
                finally:
                    Thread(target=self.server.shutdown, daemon=True).start()
                return
            if path == '/api/published-armor':
                return self.published_armor(data)
            if path == '/api/boss-paint':
                with LOCK:
                    return self.json(boss_paint.save(data,read))
            if path.startswith('/api/boss-projects/'):
                with LOCK:
                    return self.json(boss_routes.post(path.rsplit('/', 1)[-1], data, assets=ASSETS,
                                                     jobs=JOBS, read=read, token=identifier, insert=insert_jobs))
            if path == '/api/boss-registration':
                with LOCK:
                    return self.json(boss_routes.register_model(data,JOBS,read,identifier),201)
            if path == '/api/bosses':
                return self.json(queue_boss(data), 201)
            if path == '/api/weapons':
                return self.json(queue_weapon(data), 201)
            if path == '/api/jobs':
                return self.json(insert_jobs(data), 201)
            if path == '/api/jobs/delete':
                return self.json(delete_jobs(data))
            if path.startswith('/api/content/'):
                action = path.removeprefix('/api/content/')
                if action in ('commit', 'push'):
                    if data.get('confirmation') != ('コミット' if action == 'commit' else 'プッシュ'):
                        raise ValueError('Git操作の確認文字を指定してください')
                    return self.json(content.git_release(action))
                return self.json(update_content(action, data))
            if path == '/api/push-subscription':
                push.subscribe(data, f'https://{REMOTE_HOST}' if REMOTE_HOST else 'https://localhost')
                return self.json({'saved': True})
            if path == '/api/stages':
                return self.json(save_stage(data))
            match = re.fullmatch(r'/api/jobs/([a-f0-9]{32})/retexture', path)
            if match:
                return self.json(retexture_boss(match[1], data),201)
            match = re.fullmatch(r'/api/jobs/([a-f0-9]{32})/(pause|resume|retry|fit|regenerate|delete|weapon-settings)', path)
            if match:
                return self.json(update_job(*match.groups(), data))
            self.json({'error': '操作が見つかりません'}, 404)
        except (KeyError, ValueError, TypeError, OSError, AttributeError, Image.DecompressionBombError) as error:
            self.json({'error': str(error)}, 400)


def main():
    global PORT, HOST, PASSWORD, REMOTE_HOST, REMOTE_PASSWORD
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=PORT)
    parser.add_argument('--bind', default=HOST)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    PORT, HOST = args.port, args.bind
    REMOTE_HOST = os.environ.get('DOKADON_STUDIO_TAILSCALE_HOST', '').strip().lower()
    if REMOTE_HOST:
        if HOST != '127.0.0.1' or not re.fullmatch(
            r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.ts\.net',
            REMOTE_HOST,
        ):
            parser.error('Tailscale Serveにはループバック起動と端末の完全な .ts.net ホスト名が必要です')
        REMOTE_PASSWORD = os.environ.get('DOKADON_STUDIO_PASSWORD', '')
        if len(REMOTE_PASSWORD) < 16:
            parser.error('DOKADON_STUDIO_PASSWORD に16文字以上のパスワードを設定してください')
    if HOST != '127.0.0.1':
        from ipaddress import ip_address, IPv4Network
        local_ranges = ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10')
        if not any(ip_address(HOST) in IPv4Network(net) for net in local_ranges):
            parser.error('接続先にPCのプライベートIPv4アドレスを指定してください')
        PASSWORD = os.environ.get('DOKADON_STUDIO_PASSWORD', '')
        if len(PASSWORD) < 16:
            parser.error('DOKADON_STUDIO_PASSWORD に16文字以上のパスワードを設定してください')
    init()
    # A single data directory must never have two workers, even on different ports.
    import msvcrt
    with (DATA / 'worker.lock').open('a+b') as lease:
        lease.seek(0)
        try:
            msvcrt.locking(lease.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            parser.error('同じ保存先でDOKADON Studioが起動済みです')
        with ThreadingHTTPServer((HOST, PORT), Handler) as server:
            server.daemon_threads = False
            Thread(target=worker, args=(server,), daemon=True).start()
            if args.open:
                webbrowser.open(f'http://{HOST}:{PORT}/')
            server.serve_forever()

    if getattr(server, 'restart_requested', False):
        subprocess.Popen([sys.executable, '-u', str(Path(__file__).resolve()),
                          '--port', str(PORT), '--bind', HOST],
                         cwd=Path(__file__).parent, stdin=subprocess.DEVNULL,
                         creationflags=subprocess.CREATE_NO_WINDOW)


if __name__ == '__main__':
    main()
