"""DOKADON Studio HTTP server and persistent single GPU worker."""
import argparse
import base64
from copy import deepcopy
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import mimetypes
import os
from pathlib import Path
import re
from threading import RLock, Thread
import time
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlsplit
from uuid import uuid4
import webbrowser

from PIL import Image
from pipeline import BULL, COMFY, DATA, PARTS, ROOT, SOURCE, VIEWS, Interrupted, crop, execute, sample, save_json
from game_bridge import rig_source

LOCK = RLock()
SITE = Path(__file__).resolve().parent
JOBS = DATA / 'jobs'
ASSETS = DATA / 'images'
ID = re.compile(r'[a-f0-9]{32}')
PORT = 8719
HOST = '127.0.0.1'
PASSWORD = ''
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


def insert_jobs(payload, *, model_part=None):
    rows = payload['parts']
    if not isinstance(rows, list) or not 1 <= len(rows) <= len(PARTS):
        raise ValueError('部位を選択してください')
    label = str(payload.get('name', '')).strip()[:100] or '防具'
    seed = int(payload.get('seed', 20261207))
    if not 0 <= seed <= 4294967295:
        raise ValueError('シードは0〜4294967295です')
    mode = payload.get('mode', 'hunyuan')
    if mode not in ('hunyuan', 'silhouette', 'multiview'):
        raise ValueError('形状の作り方が無効です')
    batch = uuid4().hex
    prepared = []
    for row in rows:
        part = row['part']
        if part not in ((model_part,) if model_part else PARTS) or 'front' not in row['views']:
            raise ValueError('部位と正面画像を指定してください')
        if mode in ('silhouette', 'multiview') and set(row['views']) != set(VIEWS):
            raise ValueError('三面図の輪郭で生成するには各部位に正面・側面・背面が必要です')
        images = {}
        for view, spec in row['views'].items():
            if view not in VIEWS:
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
                crop(image, box, folder / (view + '.png'))
            fit = {} if model_part else deepcopy(BULL[part]['fit'])
            fit.pop('coversFace', None)
            job = dict(id=key, batch=batch, part=part, name=label, created=time.time(), status='queued',
                       seed=seed, low=bool(payload.get('low')), attempt=1, fit=fit, attempts=[], views=list(images),
                       mode=mode, faceOpening=bool(payload.get('faceOpening')) and part == 'head')
            inserted.append((folder, job))
        for folder, job in inserted:
            save_json(folder / 'job.json', job)
    return [job for _, job in inserted]


def queue_weapon(data):
    name = data.get('name')
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
        raise ValueError('武器名は1〜80文字で入力してください')
    name = name.strip()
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
    return insert_jobs({'name': name, 'mode': mode, 'parts': [{'part': 'weapon', 'views': views}]},
                       model_part='weapon')[0]


WEAPON_JOINTS = {'hips', 'spine', 'chest', 'neck', 'head', 'uArmL', 'fArmL', 'handL',
                 'uArmR', 'fArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'}


def save_weapon_settings(job, payload):
    grip = payload.get('grip')
    frames = payload.get('frames')
    def bounded(value, minimum, maximum):
        return type(value) in (int, float) and minimum <= value <= maximum
    if (not isinstance(grip, list) or len(grip) != 9 or
            not all(bounded(n, -2, 2) for n in grip[:3]) or
            not all(bounded(n, -360, 360) for n in grip[3:6]) or
            not all(bounded(n, .05, 5) for n in grip[6:])):
        raise ValueError('握り位置の設定を確認してください')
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
    job['weaponSettings'] = {'grip': grip, 'frames': frames}


def update_job(key, action, payload):
    path = JOBS / identifier(key) / 'job.json'
    with LOCK:
        job = read(path)
        state = job['status']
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
            archive_attempt(job)
            job['status'] = 'queued'
            job['low'] = bool(payload.get('low', job['low']))
            job['seed'] = (job['seed'] + 1) % 2**32 if payload.get('newSeed') else job['seed']
        elif action == 'fit' and state == 'done':
            numbers = payload['transform']
            if len(numbers) != 9 or not all(isinstance(n, (int, float)) and math.isfinite(n) for n in numbers):
                raise ValueError('調整値を確認してください')
            if any(abs(n) > 2 for n in numbers[:3]) or any(not 0.05 <= n <= 5 for n in numbers[6:]):
                raise ValueError('位置または縮尺が範囲外です')
            job.update(transform=numbers, coversFace=bool(payload.get('coversFace')))
        else:
            raise ValueError('現在の状態では実行できません')
        save_json(path, job)
        return job


def archive_attempt(job):
    fields = ('status', 'prompt', 'samples', 'seconds', 'error', 'triangles', 'started', 'connectionError')
    job['attempts'].append({key: job.pop(key) for key in fields if key in job})
    job['attempt'] += 1


def worker():
    while True:
        with LOCK:
            jobs = records()
            job = next((row for row in jobs if row['status'] == 'running'), None)
            if job is None:
                job = next((row for row in jobs if row['status'] == 'queued'), None)
                if job:
                    job['status'] = 'running'
                    save_json(JOBS / job['id'] / 'job.json', job)
        if not job:
            time.sleep(2)
            continue
        folder = JOBS / job['id']

        def update(**fields):
            with LOCK:
                job.update(read(folder / 'job.json'))
                job.update(fields)
                save_json(folder / 'job.json', job)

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


class Handler(BaseHTTPRequestHandler):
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
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        try:
            self.end_headers()
            self.wfile.write(data)
        except ConnectionError:
            # Reloading or closing a tab can cancel a request during a GPU sample.
            self.close_connection = True

    def json(self, data, status=200):
        self.send(json.dumps(data, ensure_ascii=False).encode(), 'application/json; charset=utf-8', status)

    def authorized(self):
        allowed = {f'localhost:{PORT}', f'127.0.0.1:{PORT}', f'{HOST}:{PORT}'}
        host = self.headers.get('Host')
        if host not in allowed:
            self.json({'error': '接続先が無効です'}, 403)
            return False
        origin = self.headers.get('Origin')
        if origin and origin != f'http://{host}':
            self.json({'error': '別のサイトからの操作は無効です'}, 403)
            return False
        if PASSWORD:
            expected = 'Basic ' + base64.b64encode(f'studio:{PASSWORD}'.encode()).decode()
            actual = self.headers.get('Authorization', '').encode()
            if not hmac.compare_digest(actual, expected.encode()):
                self.send_response(401)
                self.send_header('WWW-Authenticate', 'Basic realm="DOKADON Studio", charset="UTF-8"')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return False
        return True

    def file(self, path):
        if not path.is_file():
            raise FileNotFoundError(path)
        mime = mimetypes.guess_type(path)[0] or 'application/octet-stream'
        if path.suffix in ('.js', '.html', '.css'):
            mime += '; charset=utf-8'
        self.send(path.read_bytes(), mime)

    def do_GET(self):
        if not self.authorized():
            return
        path = unquote(urlsplit(self.path).path)
        try:
            if path == '/api/jobs':
                return self.json(records())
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
                return self.json({'studio': True})
            if path == '/api/status':
                try:
                    queue = COMFY.data('/queue')
                    online = True
                    busy = len(queue['queue_running']) + len(queue['queue_pending'])
                except OSError:
                    online, busy = False, 0
                return self.json(dict(online=online, busy=busy, gpu=sample()))
            if path in ('/', '/app.js', '/preview.js', '/weapon.js', '/fit-controls.js', '/style.css'):
                return self.file(SITE / ('index.html' if path == '/' else path[1:]))
            if path == '/assets/sample.png':
                return self.file(SOURCE / 'parts/bull_triview_alpha.png')
            if re.fullmatch(r'/assets/[a-f0-9]{32}\.png', path):
                return self.file(ASSETS / path.split('/')[-1])
            if re.fullmatch(r'/jobs/[a-f0-9]{32}/(armor\.glb|(front|side|back)\.png)', path):
                return self.file(JOBS.joinpath(*path.split('/')[2:]))
            if path.startswith('/lib/') or path.startswith('/img/3d/hunter/base') or re.fullmatch(r'/img/bg/stage[1-4]_(near|mid|far)\.png', path):
                asset = (ROOT / path.lstrip('/')).resolve()
                if asset.is_relative_to(ROOT / 'lib') or asset.is_relative_to(ROOT / 'img/3d/hunter') or asset.is_relative_to(ROOT / 'img/bg'):
                    return self.file(asset)
            raise FileNotFoundError(path)
        except FileNotFoundError:
            self.json({'error': 'ファイルがありません'}, 404)

    def do_POST(self):
        if not self.authorized():
            return
        try:
            path = urlsplit(self.path).path
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= (24_000_000 if path == '/api/image' else 200_000):
                raise ValueError('送信サイズを確認してください')
            if path == '/api/image':
                from io import BytesIO
                key = uuid4().hex
                with Image.open(BytesIO(self.rfile.read(length))) as source:
                    if source.format not in ('PNG', 'JPEG', 'WEBP') or source.width * source.height > Image.MAX_IMAGE_PIXELS:
                        raise ValueError('画像はPNG、JPEG、WebPで2400万画素以下にしてください')
                    from PIL import ImageOps
                    ImageOps.exif_transpose(source).convert('RGBA').save(ASSETS / (key + '.png'))
                return self.json({'id': key})
            if self.headers.get_content_type() != 'application/json':
                raise ValueError('送信形式が無効です')
            data = json.loads(self.rfile.read(length))
            if path == '/api/weapons':
                return self.json(queue_weapon(data), 201)
            if path == '/api/jobs':
                return self.json(insert_jobs(data), 201)
            if path == '/api/stages':
                return self.json(save_stage(data))
            match = re.fullmatch(r'/api/jobs/([a-f0-9]{32})/(pause|resume|retry|fit|weapon-settings)', path)
            if match:
                return self.json(update_job(*match.groups(), data))
            self.json({'error': '操作が見つかりません'}, 404)
        except (KeyError, ValueError, TypeError, OSError, AttributeError, Image.DecompressionBombError) as error:
            self.json({'error': str(error)}, 400)


def main():
    global PORT, HOST, PASSWORD
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=PORT)
    parser.add_argument('--bind', default=HOST)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    PORT, HOST = args.port, args.bind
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
            Thread(target=worker, daemon=True).start()
            if args.open:
                webbrowser.open(f'http://{HOST}:{PORT}/')
            server.serve_forever()


if __name__ == '__main__':
    main()
