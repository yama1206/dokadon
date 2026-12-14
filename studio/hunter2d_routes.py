"""HTTP routes for the Studio 2.5D hunter workshop (#hunter2d).

Data lives in <Studio data>/hunter2d/. The game tree is only read
(img/2d/hunter/*.png atlases and img/3d/hunter/motions/*.glb).
"""
from __future__ import annotations

from copy import deepcopy
from io import BytesIO
import json
from pathlib import Path
import re
import shutil
import time
from threading import RLock
from uuid import uuid4

from PIL import Image, ImageOps

import hunter2d as h

LOCK = RLock()
ID = re.compile(r'[a-f0-9]{32}')
SET = re.compile(r'[a-z0-9_]{1,48}')
PART = re.compile(r'[A-Za-z0-9_]{1,32}')
MAX_UPLOAD = 24_000_000
EDITABLE = ('name', 'turn', 'settings', 'skeleton', 'parts', 'notes')


class Store:
    def __init__(self, data: Path, root: Path):
        self.base = data / 'hunter2d'
        self.projects = self.base / 'projects'
        self.root = root
        self.projects.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------ helpers
    def folder(self, project_id):
        if not ID.fullmatch(project_id or ''):
            raise ValueError('プロジェクトIDが無効です')
        folder = self.projects / project_id
        if not (folder / 'project.json').is_file():
            raise FileNotFoundError(project_id)
        return folder

    def load(self, project_id):
        return json.loads((self.folder(project_id) / 'project.json').read_text(encoding='utf-8'))

    def save(self, project):
        project['updated'] = time.strftime('%Y-%m-%dT%H:%M:%S')
        h.save_project(self.projects / project['id'], project)
        return project

    def image(self, project_id, relative):
        if not relative:
            return None
        path = (self.folder(project_id) / relative).resolve()
        if not path.is_relative_to(self.folder(project_id)):
            raise ValueError('パスが無効です')
        return h.load_rgba(path) if path.is_file() else None

    def write_image(self, project_id, relative, image):
        path = self.folder(project_id) / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, optimize=False)
        return relative

    def game_atlases(self):
        rows = []
        for path in sorted((self.root / 'img/2d/hunter').glob('*.png')):
            with Image.open(path) as image:
                size = image.size
            count = next((n for n, (c, r) in h.LAYOUT.items() if size == (c * h.CELL_W, r * h.CELL_H)), None)
            stem = re.sub(r'_(16|32)$', '', path.stem)
            rows.append({'file': path.name, 'set': stem, 'directions': count, 'size': list(size)})
        return rows

    def presets(self):
        path = self.base / 'presets.json'
        return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {}

    # ------------------------------------------------------------ actions
    def summary(self):
        rows = []
        for file in sorted(self.projects.glob('*/project.json')):
            p = json.loads(file.read_text(encoding='utf-8'))
            counts = {}
            for s in p['slots']:
                counts[s['status']] = counts.get(s['status'], 0) + 1
            rows.append({'id': p['id'], 'name': p['name'], 'set': p['set'], 'directions': p['directions'],
                         'updated': p.get('updated'), 'status': counts})
        return {'projects': rows, 'atlases': self.game_atlases(), 'presets': self.presets(),
                'rife': {'available': bool(h.rife_executable()), 'path': h.rife_executable()},
                'parts': [dict(zip(('id', 'label', 'bone', 'slot', 'parent', 'optional'), p)) for p in h.PARTS]}

    def create(self, data):
        name = str(data.get('name') or '').strip()[:80] or '新しい2.5D防具'
        set_name = str(data.get('set') or '')
        if not SET.fullmatch(set_name):
            raise ValueError('セットIDは英小文字・数字・_で指定してください（例: forest_rabbit）')
        count = int(data.get('directions') or 8)
        project = h.new_project(uuid4().hex, name, set_name, count, data.get('turn') or 'right')
        preset = data.get('preset')
        if preset:
            settings = self.presets().get(preset)
            if not settings:
                raise ValueError('プリセットが見つかりません')
            project['settings'].update(settings.get('settings', {}))
            if settings.get('skeleton'):
                project['skeleton']['parents'].update(settings['skeleton'].get('parents', {}))
            if settings.get('partDefs'):
                project['parts']['defs'] = settings['partDefs']
        (self.projects / project['id']).mkdir(parents=True)
        self.save(project)
        source = data.get('importAtlas')
        if source:
            project = self.import_atlas(project, source)
        return project

    def import_atlas(self, project, file_name):
        if not re.fullmatch(r'[a-z0-9_]+\.png', file_name or ''):
            raise ValueError('アトラス名が無効です')
        path = self.root / 'img/2d/hunter' / file_name
        if not path.is_file():
            raise FileNotFoundError(file_name)
        with Image.open(path) as atlas:
            size = atlas.size
            count = next((n for n, (c, r) in h.LAYOUT.items() if size == (c * h.CELL_W, r * h.CELL_H)), None)
            if not count:
                raise ValueError('アトラスの寸法が契約と一致しません')
            cells = h.split_atlas(atlas, count)
        requested = project['directions']
        if count != requested:
            h.resize_directions(project, count)
        for i, cell in enumerate(cells):
            slot = project['slots'][i]
            slot.update(image=self.write_image(project['id'], f'slots/{i:02d}.png', cell),
                        status='approved', method='source', origin=f'img/2d/hunter/{file_name}#{i}',
                        checks=h.check_cell(cell))
        project.setdefault('history', []).append({'at': time.strftime('%Y-%m-%dT%H:%M:%S'),
                                                  'action': 'import', 'source': file_name})
        self.save(project)
        if count != requested:
            return self.directions(project['id'], {'count': requested})
        return project

    def update(self, project_id, data):
        project = self.load(project_id)
        if data.get('updated') and project.get('updated') and data['updated'] != project['updated']:
            raise ValueError('別の画面で更新されています。再読み込みしてください')
        for key in EDITABLE:
            if key in data:
                project[key] = data[key]
        return self.save(project)

    def upload(self, project_id, index, raw, matte=True, normalize=True):
        project = self.load(project_id)
        index = int(index)
        slot = self._slot(project, index)
        with Image.open(BytesIO(raw)) as source:
            if source.format not in ('PNG', 'JPEG', 'WEBP') or source.width * source.height > 24_000_000:
                raise ValueError('画像はPNG、JPEG、WebPで2400万画素以下にしてください')
            image = ImageOps.exif_transpose(source).convert('RGBA')
        stamp = uuid4().hex[:8]
        self.write_image(project_id, f'raw/{index:02d}_{stamp}.png', image)
        if matte:
            image = h.remove_background(image, project['settings'].get('matteTolerance', 28))
        fits, width = h.fits_cell(image, None if not project['settings'].get('wideScale') else project['settings']['wideScale'] / h.measure(image)['height'])
        if normalize and not fits and not project['settings'].get('allowWide'):
            raise ValueError(f'絵の横幅が{width}pxになり、256pxのセルに収まりません。腕を広げた絵（Tポーズ）は部位用として別のプロジェクトで「横に広い絵を許可」をオンにしてください')
        if normalize:
            scale = self._shared_scale(project, image, index)
            if project['settings'].get('allowWide'):
                # wide (T-pose) art: one figure height for every direction so the widest
                # arm span fits the cell; the foot line stays the contract's
                m = h.measure(image)
                target = project['settings'].get('wideScale')
                scale = target / m['height'] if target else min(h.HEIGHT / m['height'], (h.CELL_W - 8) / m['width'])
            image = h.normalize(image, scale)
        elif image.size != (h.CELL_W, h.CELL_H):
            image = h.normalize(image, None)
        slot.update(image=self.write_image(project_id, f'slots/{index:02d}.png', image),
                    status='approved' if slot['kind'] == 'original' else 'pending',
                    method='manual' if slot['kind'] != 'original' else 'source',
                    raw=f'raw/{index:02d}_{stamp}.png', checks=h.check_cell(image, self._ref_height(project)))
        slot.pop('mirroredFrom', None)
        return self.save(project)

    def sheet(self, project_id, query, raw):
        """Register every figure of one sheet: first index, step between figures."""
        project = self.load(project_id)
        count = project['directions']
        expected = int(query.get('figures', ['0'])[0]) or None
        with Image.open(BytesIO(raw)) as source:
            if source.format not in ('PNG', 'JPEG', 'WEBP') or source.width * source.height > 24_000_000:
                raise ValueError('画像はPNG、JPEG、WebPで2400万画素以下にしてください')
            image = ImageOps.exif_transpose(source).convert('RGBA')
        figures, rows = h.split_sheet(image, expected, project['settings'].get('matteTolerance', 28))
        step = int(query.get('step', ['0'])[0]) or max(1, count // len(figures))
        first = int(query.get('first', ['0'])[0])
        if len(figures) * step > count:
            raise ValueError(f'{len(figures)}体 × 間隔{step} が方向数{count}を超えます')
        if project['settings'].get('allowWide'):
            ms = [h.measure(f) for f in figures]
            half = lambda m: max(m['footX'] - m['bbox'][0], m['bbox'][2] - m['footX'])
            project['settings']['wideScale'] = round(min([h.HEIGHT] + [(h.CELL_W / 2 - 4) * m['height'] / half(m) for m in ms]), 1)
            self.save(project)
        stamp = uuid4().hex[:8]
        self.write_image(project_id, f'raw/sheet_{stamp}.png', image)
        for k, figure in enumerate(figures):
            buf = BytesIO()
            figure.save(buf, 'PNG')
            project = self.upload(project_id, (first + k * step) % count, buf.getvalue(), matte=False,
                                  normalize=query.get('normalize', ['1'])[0] == '1')
        ref = self._ref_height(project)
        for slot in project['slots']:
            if slot.get('image'):
                slot['checks'] = h.check_cell(self.image(project_id, slot['image']), ref)
        project['lastSheet'] = {'figures': len(figures), 'rows': rows, 'first': first, 'step': step,
                                'raw': f'raw/sheet_{stamp}.png'}
        return self.save(project)

    def _slot(self, project, index):
        index = int(index)
        if not 0 <= index < project['directions']:
            raise ValueError('方向番号が範囲外です')
        return project['slots'][index]

    def _ref_height(self, project):
        heights = [h.measure(self.image(project['id'], s['image']))['height']
                   for s in project['slots'] if s.get('image') and s['kind'] == 'original']
        return float(sorted(heights)[len(heights) // 2]) if heights else h.HEIGHT

    def _shared_scale(self, project, image, index):
        """Scale for a newly uploaded raw image.

        Uses the median raw height of the other originals when they were
        uploaded raw, so every direction shares one scale; falls back to the
        target height.
        """
        if project['settings'].get('normalize') != 'shared':
            return None
        m = h.measure(image)
        return h.HEIGHT / m['height'] if m else None

    def slot_op(self, project_id, data):
        project = self.load(project_id)
        op = data.get('op')
        indices = [int(i) for i in data.get('indices', [])]
        ref = self._ref_height(project)
        for index in indices:
            slot = self._slot(project, index)
            image = self.image(project_id, slot.get('image'))
            if op in ('matte', 'normalize') and image is None:
                continue
            if op == 'matte':
                image = h.remove_background(image, int(data.get('tolerance', project['settings'].get('matteTolerance', 28))))
                self.write_image(project_id, slot['image'], image)
            elif op == 'normalize':
                image = h.normalize(image, h.HEIGHT / h.measure(image)['height'] if data.get('fitHeight') else 1.0)
                self.write_image(project_id, slot['image'], image)
            elif op == 'approve':
                if image is None:
                    raise ValueError(f'方向{index}に画像がありません')
                slot['status'] = 'approved'
            elif op == 'reject':
                slot['status'] = 'rejected'
            elif op == 'clear':
                if slot['kind'] == 'original':
                    raise ValueError('原画の方向は差し替えで更新してください')
                slot.update(image=None, status='missing', method=None, quality=None, candidates={})
            elif op == 'use':
                method = data.get('method')
                candidate = (slot.get('candidates') or {}).get(method)
                if not candidate:
                    raise ValueError('候補がありません')
                image = self.image(project_id, candidate['image'])
                slot.update(image=self.write_image(project_id, f'slots/{index:02d}.png', image),
                            method=method, status='pending', quality=candidate.get('quality'),
                            **{'from': candidate.get('from')})
                slot.pop('mirroredFrom', None)
            elif op == 'mirror':
                source = project['slots'][h.mirror_index(index, project['directions'])]
                source_image = self.image(project_id, source.get('image'))
                if source_image is None:
                    raise ValueError('反転元の方向に画像がありません')
                image = source_image.transpose(Image.FLIP_LEFT_RIGHT)
                slot.update(image=self.write_image(project_id, f'slots/{index:02d}.png', image),
                            method='mirror', status='pending', mirroredFrom=source['index'])
            else:
                raise ValueError('操作が無効です')
            if image is not None:
                slot['checks'] = h.check_cell(image, ref)
        return self.save(project)

    def directions(self, project_id, data):
        project = self.load(project_id)
        h.resize_directions(project, int(data.get('count')))
        for slot in project['slots']:
            if slot.get('image') and not (self.folder(project_id) / slot['image']).is_file():
                slot.update(image=None, status='missing')
        # Re-file images to their new index names.
        moved = {}
        for slot in project['slots']:
            if slot.get('image'):
                image = self.image(project_id, slot['image'])
                moved[slot['index']] = image
        for index, image in moved.items():
            project['slots'][index]['image'] = self.write_image(project_id, f'slots/{index:02d}.png', image)
        return self.save(project)

    def interpolate(self, project_id, data):
        """Make candidates for one between-slot. Returns the project."""
        project = self.load(project_id)
        index = int(data.get('index'))
        slot = self._slot(project, index)
        count = project['directions']
        methods = data.get('methods') or [project['settings'].get('interpolation', 'rife')]
        sources = {s['index'] for s in project['slots']
                   if s.get('image') and (s['kind'] == 'original' or data.get('useApproved') and s['status'] == 'approved')}
        sources.discard(index)
        pair = h.neighbours(index, count, sources)
        if not pair:
            raise ValueError('両隣の原画がありません')
        i0, i1, t = pair
        a, b = self.image(project_id, project['slots'][i0]['image']), self.image(project_id, project['slots'][i1]['image'])
        candidates = slot.setdefault('candidates', {})
        errors = {}
        for method in methods:
            started = time.time()
            try:
                if method == 'crossfade':
                    image, info = h.crossfade(a, b, t), {'method': 'crossfade', 'reference': True}
                else:
                    options = {'model': project['settings'].get('rifeModel', 'rife-v4.6')} if method == 'rife' else {}
                    image, info = h.interpolate(a, b, t, method, **options)
            except (FileNotFoundError, RuntimeError, OSError) as error:
                errors[method] = str(error)
                continue
            quality = {**info, **h.quality_score(image, a, b), 'seconds': round(time.time() - started, 2)}
            candidates[method] = {'image': self.write_image(project_id, f'candidates/{index:02d}_{method}.png', image),
                                  'from': [i0, i1, round(t, 4)], 'quality': quality,
                                  'at': time.strftime('%Y-%m-%dT%H:%M:%S')}
        if not candidates:
            raise ValueError('補間できませんでした: ' + ' / '.join(errors.values()))
        if data.get('adopt', True) and slot.get('status') in ('missing', 'rejected', None):
            best = next((m for m in ('rife', 'flow') if m in candidates), None)
            if best:
                c = candidates[best]
                slot.update(image=self.write_image(project_id, f'slots/{index:02d}.png', self.image(project_id, c['image'])),
                            method=best, status='pending', quality=c['quality'], **{'from': c['from']})
        project = self.save(project)
        project['errors'] = errors
        return project

    def part_upload(self, project_id, query, raw):
        project = self.load(project_id)
        direction = int(query.get('dir', ['-1'])[0])
        kind = query.get('kind', ['part'])[0]
        self._slot(project, direction)
        with Image.open(BytesIO(raw)) as source:
            if source.format != 'PNG' or source.size[0] > 2048 or source.size[1] > 2048:
                raise ValueError('部位画像はPNGで送ってください')
            image = source.convert('RGBA') if kind != 'labels' else source.convert('L')
        if kind == 'labels':
            if image.size != (h.CELL_W, h.CELL_H):
                raise ValueError('ラベル画像の寸法が違います')
            relative = self.write_image(project_id, f'parts/{direction:02d}/labels.png', image)
            entry = project['parts']['directions'].setdefault(str(direction), {})
            entry['labels'] = relative
        else:
            part = query.get('part', [''])[0]
            if not PART.fullmatch(part):
                raise ValueError('部位名が無効です')
            relative = self.write_image(project_id, f'parts/{direction:02d}/{part}{"_art" if kind == "art" else ""}.png', image)
            entry = project['parts']['directions'].setdefault(str(direction), {}).setdefault('art', {})
            if kind == 'art':
                entry[part] = relative
        return self.save(project)

    def export(self, project_id, data):
        project = self.load(project_id)
        count = project['directions']
        cells = [self.image(project_id, s.get('image')) for s in project['slots']]
        missing = [s['index'] for s, c in zip(project['slots'], cells) if c is None]
        if missing:
            raise ValueError('画像のない方向があります: ' + ', '.join(map(str, missing)))
        pending = [s['index'] for s in project['slots'] if s['status'] != 'approved']
        folder = self.folder(project_id) / 'export'
        folder.mkdir(exist_ok=True)
        name = h.export_name(project['set'], count)
        h.build_atlas(cells, count).save(folder / name, optimize=True)
        meta = h.atlas_metadata(project, count)
        meta['draft'] = bool(pending)
        meta['unapproved'] = pending
        meta['studioProject'] = project_id
        meta['exported'] = time.strftime('%Y-%m-%dT%H:%M:%S')
        (folder / (Path(name).stem + '.json')).write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding='utf-8')
        files = [name, Path(name).stem + '.json']
        parts = self.export_parts(project, folder)
        if parts:
            files.append(parts)
        project.setdefault('history', []).append({'at': meta['exported'], 'action': 'export', 'files': files,
                                                  'draft': meta['draft']})
        self.save(project)
        return {'files': [f'/hunter2d-data/{project_id}/export/{f}' for f in files], 'draft': meta['draft'],
                'unapproved': pending}

    def export_parts(self, project, folder):
        """Editing-side parts JSON (draft format v1, not yet a runtime contract)."""
        directions = project['parts'].get('directions', {})
        if not directions:
            return None
        out = {'format': 'dokadon-hunter2d-parts', 'version': 1, 'draft': True, 'set': project['set'],
               'directions': project['directions'], 'cell': project['cell'], 'turn': project.get('turn'),
               'defs': project['parts']['defs'], 'skeleton': project['skeleton'], 'frames': {}}
        target = folder / f'{project["set"]}_parts'
        if target.exists():
            shutil.rmtree(target)
        target.mkdir()
        for direction, entry in directions.items():
            frame = {k: entry.get(k) for k in ('order', 'pivots', 'offsets', 'edits', 'status', 'overlap', 'hidden') if k in entry}
            frame['joints'] = project['skeleton'].get('joints', {}).get(direction)
            frame['images'] = {}
            src = self.folder(project['id']) / 'parts' / f'{int(direction):02d}'
            for png in sorted(src.glob('*.png')):
                if png.name == 'labels.png' or png.stem.endswith('_art'):
                    continue
                part = png.stem
                art = (entry.get('art') or {}).get(part)
                chosen = self.folder(project['id']) / art if art else png
                if art:
                    frame.setdefault('offsets', {})[part] = (entry.get('artOffsets') or {}).get(part, [0, 0])
                shutil.copyfile(chosen, target / f'd{int(direction):02d}_{part}.png')
                frame['images'][part] = f'{project["set"]}_parts/d{int(direction):02d}_{part}.png'
            frame['anchors'] = runtime_anchors(frame.get('joints'))
            out['frames'][direction] = frame
        out['runtimeIds'] = RUNTIME_IDS
        name = f'{project["set"]}_parts.json'
        (folder / name).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
        return name

    def save_preset(self, data):
        name = str(data.get('name') or '').strip()[:60]
        if not name:
            raise ValueError('プリセット名を入力してください')
        project = self.load(data.get('project'))
        presets = self.presets()
        presets[name] = {'settings': project['settings'], 'partDefs': project['parts']['defs'],
                         'skeleton': {'parents': project['skeleton'].get('parents', {})},
                         'saved': time.strftime('%Y-%m-%dT%H:%M:%S')}
        (self.base / 'presets.json').write_text(json.dumps(presets, ensure_ascii=False, indent=1), encoding='utf-8')
        return presets

    def batch(self, data):
        """Run steps over several projects: matte, normalize, interpolate, export."""
        report = []
        for project_id in data.get('projects', []):
            row = {'id': project_id, 'steps': {}}
            try:
                project = self.load(project_id)
                filled = [s['index'] for s in project['slots'] if s.get('image')]
                for step in data.get('steps', []):
                    if step in ('matte', 'normalize'):
                        project = self.slot_op(project_id, {'op': step, 'indices': filled})
                        row['steps'][step] = len(filled)
                    elif step == 'interpolate':
                        made = 0
                        for slot in project['slots']:
                            if slot['kind'] != 'original' and slot['status'] in ('missing', 'rejected'):
                                project = self.interpolate(project_id, {'index': slot['index'],
                                                                        'methods': data.get('methods')})
                                made += 1
                        row['steps'][step] = made
                    elif step == 'export':
                        row['steps'][step] = self.export(project_id, {})['files']
            except (ValueError, FileNotFoundError, OSError) as error:
                row['error'] = str(error)
            report.append(row)
        return report

    def delete(self, project_id):
        folder = self.folder(project_id)
        trash = self.base / 'trash'
        trash.mkdir(exist_ok=True)
        folder.rename(trash / f'{project_id}-{int(time.time())}')
        return {'deleted': project_id}


# Studio part id -> PART_SEGMENTS id in lib/jsm/dokadon/hunter-2d-rig.js (game side)
RUNTIME_IDS = {'head': 'head', 'torso': 'body', 'waist': 'waist', 'upperArmL': 'uArmL', 'forearmL': 'fArmL',
               'handL': 'handL', 'upperArmR': 'uArmR', 'forearmR': 'fArmR', 'handR': 'handR',
               'thighL': 'thighL', 'shinL': 'shinL', 'footL': 'footL', 'thighR': 'thighR', 'shinR': 'shinR',
               'footR': 'footR'}
# [from, to] in Studio 2D joints, matching PART_SEGMENTS from/to on the rig
ANCHOR_JOINTS = {'head': ('neck', 'headTop'), 'body': ('chest', 'hips'), 'waist': ('hips', 'waistTip'),
                 'uArmL': ('shoulderL', 'elbowL'), 'fArmL': ('elbowL', 'wristL'), 'handL': ('wristL', 'fingerL'),
                 'uArmR': ('shoulderR', 'elbowR'), 'fArmR': ('elbowR', 'wristR'), 'handR': ('wristR', 'fingerR'),
                 'thighL': ('hipL', 'kneeL'), 'shinL': ('kneeL', 'ankleL'), 'footL': ('ankleL', 'toeL'),
                 'thighR': ('hipR', 'kneeR'), 'shinR': ('kneeR', 'ankleR'), 'footR': ('ankleR', 'toeR')}


def runtime_anchors(joints):
    """Two-point source anchors (cell px) for the game's partTransform()."""
    if not joints:
        return None
    joints = dict(joints)
    # waistTip: 0.23 m below the hips on the rig; scale from shoulder->ankle (1.37 m on the template)
    k = ((joints['ankleL'][1] + joints['ankleR'][1]) / 2 - (joints['shoulderL'][1] + joints['shoulderR'][1]) / 2) / 1.37
    joints['waistTip'] = [joints['hips'][0], joints['hips'][1] + .23 * k]
    return {rid: [joints[a], joints[b]] for rid, (a, b) in ANCHOR_JOINTS.items()}


# ---------------------------------------------------------------- dispatch

STORE: Store | None = None


def store(data, root):
    global STORE
    if STORE is None or STORE.base != data / 'hunter2d':
        STORE = Store(data, root)
    return STORE


def get(path, data, root):
    """Return ('json', obj) | ('file', Path) or None when not ours."""
    s = store(data, root)
    if path == '/api/hunter2d':
        with LOCK:
            return 'json', s.summary()
    match = re.fullmatch(r'/api/hunter2d/([a-f0-9]{32})', path)
    if match:
        with LOCK:
            return 'json', s.load(match[1])
    match = re.fullmatch(r'/hunter2d-data/([a-f0-9]{32})/((?:slots|candidates|raw|export|parts)/[A-Za-z0-9_./-]+\.(?:png|json))', path)
    if match:
        file = (s.folder(match[1]) / match[2]).resolve()
        if not file.is_relative_to(s.folder(match[1])) or '..' in match[2]:
            raise ValueError('パスが無効です')
        return 'file', file
    match = re.fullmatch(r'/game-atlas/([a-z0-9_]+\.png)', path)
    if match:
        return 'file', root / 'img/2d/hunter' / match[1]
    match = re.fullmatch(r'/img/3d/hunter/motions/([a-z0-9-]+\.glb)', path)
    if match:
        return 'file', root / 'img/3d/hunter/motions' / match[1]
    if path in ('/hunter2d.js', '/hunter2d-parts.js', '/hunter2d-anim.js', '/hunter2d.css'):
        return 'file', Path(__file__).resolve().parent / path[1:]
    return None


def post(path, query, body, content_type, data, root):
    """Return a JSON-able object or None when not ours."""
    if not path.startswith('/api/hunter2d'):
        return None
    s = store(data, root)
    binary = re.fullmatch(r'/api/hunter2d/([a-f0-9]{32})/(upload|part|sheet)', path)
    with LOCK:
        if binary:
            if binary[2] == 'upload':
                return s.upload(binary[1], query.get('index', ['-1'])[0], body,
                                matte=query.get('matte', ['1'])[0] == '1',
                                normalize=query.get('normalize', ['1'])[0] == '1')
            if binary[2] == 'sheet':
                return s.sheet(binary[1], query, body)
            return s.part_upload(binary[1], query, body)
        if content_type != 'application/json':
            raise ValueError('送信形式が無効です')
        payload = json.loads(body or b'{}')
        if path == '/api/hunter2d/create':
            return s.create(payload)
        if path == '/api/hunter2d/presets':
            return s.save_preset(payload)
        if path == '/api/hunter2d/batch':
            return s.batch(payload)
        match = re.fullmatch(r'/api/hunter2d/([a-f0-9]{32})/(save|slot|directions|interpolate|export|delete|import)', path)
        if not match:
            raise FileNotFoundError(path)
        project_id, action = match.groups()
        if action == 'save':
            return s.update(project_id, payload)
        if action == 'slot':
            return s.slot_op(project_id, payload)
        if action == 'directions':
            return s.directions(project_id, payload)
        if action == 'interpolate':
            return s.interpolate(project_id, payload)
        if action == 'export':
            return s.export(project_id, payload)
        if action == 'delete':
            return s.delete(project_id)
        if action == 'import':
            return s.import_atlas(s.load(project_id), payload.get('file'))
    return None
