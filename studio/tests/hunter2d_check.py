"""Checks for the 2.5D hunter workshop (core, API and optional browser UI).

Runs the Studio HTTP handler in-process on a temporary data folder, so it
works on Windows and Linux and never touches the real Studio data:

    python studio/tests/hunter2d_check.py            # core + API
    python studio/tests/hunter2d_check.py --browser  # + Playwright UI (Chromium)
    python studio/tests/hunter2d_check.py --browser --shots out_dir
"""
import argparse
import json
import os
from pathlib import Path
import sys
import tempfile
from threading import Thread
import urllib.error
import urllib.request

STUDIO = Path(__file__).resolve().parents[1]
ROOT = STUDIO.parent
DATA = Path(tempfile.mkdtemp(prefix='dokadon-h2d-'))
os.environ['DOKADON_STUDIO_DATA'] = str(DATA)
os.environ.setdefault('LOCALAPPDATA', str(DATA))
sys.path.insert(0, str(STUDIO))

import hunter2d as h  # noqa: E402
from PIL import Image  # noqa: E402

PASSED = []


def check(name, condition, detail=''):
    if not condition:
        raise AssertionError(f'{name} {detail}')
    PASSED.append(name)
    print('ok', name)


def core():
    atlas = ROOT / 'img/2d/hunter/forest_rabbit.png'
    cells = h.split_atlas(atlas, 8)
    check('split 8 cells', len(cells) == 8 and all(c.size == (256, 512) for c in cells))
    for count, size in ((8, (1024, 1024)), (16, (1024, 2048)), (32, (2048, 2048))):
        cols, rows = h.layout(count)
        check(f'layout {count}', (cols * 256, rows * 512) == size)
    check('source index 16', [h.source_index(i, 16) for i in range(4)] == [0, None, 1, None])
    check('source index 32', [h.source_index(i, 32) for i in range(5)] == [0, None, None, None, 1])
    check('mirror index', h.mirror_index(2, 8) == 6 and h.mirror_index(0, 16) == 0 and h.mirror_index(3, 16) == 13)
    check('neighbours wrap', h.neighbours(15, 16, {0, 2, 14}) == (14, 0, .5))
    # matte: figure on white with enclosed white stays opaque
    img = Image.new('RGBA', (200, 300), (255, 255, 255, 255))
    for x in range(60, 140):
        for y in range(40, 280):
            edge = x in (60, 139) or y in (40, 279)
            img.putpixel((x, y), (30, 30, 30, 255) if edge else (255, 255, 255, 255))
    matte = h.remove_background(img)
    check('matte removes outside', matte.getpixel((5, 5))[3] == 0)
    check('matte keeps enclosed white', matte.getpixel((100, 150))[3] == 255)
    cell = h.normalize(matte)
    m = h.measure(cell)
    check('normalize foot line', abs(m['foot'] - (512 - 16)) <= 1, m)
    check('normalize height', abs(m['height'] - 464) <= 2, m)
    check('normalize centred', abs(m['footX'] - 128) <= 2, m)
    check('check clean cell', not [i for i in h.check_cell(cell) if i[0] == 'error'])
    check('check opaque bg', any(i[0] == 'error' for i in h.check_cell(Image.new('RGBA', (256, 512), (255, 255, 255, 255)))))
    # interpolation: flow candidate beats crossfade on ghosting heuristics
    mid, quality = h.interpolate_flow(cells[0], cells[1])
    q_flow = h.quality_score(mid, cells[0], cells[1])
    q_cross = h.quality_score(h.crossfade(cells[1], cells[2]), cells[1], cells[2])
    check('flow keeps silhouette', q_flow['ok'], q_flow)
    check('crossfade flagged', not q_cross['ok'], q_cross)
    # 45°→90° is too far for any in-between; the method-independent check must flag it
    side, _ = h.interpolate_flow(cells[1], cells[2])
    q_side = h.quality_score(side, cells[1], cells[2])
    check('side in-between flagged', not q_side['ok'] and q_side['unexplained'] > .06, q_side)
    check('front in-between passes motion check', q_flow['unexplained'] < .06, q_flow)
    check('flow moved pixels', quality['meanFlow'] > 1, quality)
    atlas16 = h.build_atlas([cells[i // 2] for i in range(16)], 16)
    check('atlas16 size', atlas16.size == (1024, 2048))


def serve():
    import server
    from http.server import ThreadingHTTPServer
    server.init()
    httpd = ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
    server.PORT = httpd.server_address[1]
    Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f'http://127.0.0.1:{server.PORT}'


def call(base, path, body=None, raw=None, content='application/json'):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    request = urllib.request.Request(base + path, data=data, method='POST' if data is not None else 'GET',
                                     headers={'Content-Type': content} if data is not None else {})
    try:
        response = urllib.request.urlopen(request, timeout=120)
    except urllib.error.HTTPError as error:
        raise AssertionError(f'{path}: {error.code} {error.read().decode(errors="replace")}') from None
    with response:
        payload = response.read()
        return json.loads(payload) if response.headers.get_content_type() == 'application/json' else payload


def api(base):
    summary = call(base, '/api/hunter2d')
    check('summary lists atlas', any(a['file'] == 'forest_rabbit.png' and a['directions'] == 8 for a in summary['atlases']))
    before = (ROOT / 'img/2d/hunter/forest_rabbit.png').read_bytes()
    p = call(base, '/api/hunter2d/create', {'name': 'ウサギ防具', 'set': 'forest_rabbit', 'directions': 8,
                                             'importAtlas': 'forest_rabbit.png'})
    check('import 8 originals', sum(s['status'] == 'approved' for s in p['slots']) == 8)
    p = call(base, f'/api/hunter2d/{p["id"]}/directions', {'count': 16})
    check('16 keeps originals', [s['status'] for s in p['slots']][:4] == ['approved', 'missing', 'approved', 'missing'])
    check('16 angles', p['slots'][1]['angle'] == 22.5)
    p = call(base, f'/api/hunter2d/{p["id"]}/interpolate', {'index': 1, 'methods': ['flow', 'crossfade', 'rife']})
    s = p['slots'][1]
    check('flow candidate', 'flow' in s['candidates'] and s['status'] == 'pending' and s['method'] == 'flow')
    check('crossfade is reference only', s['method'] != 'crossfade')
    check('rife reported when missing', 'rife' in p['errors'] or 'rife' in s['candidates'])
    png = call(base, f'/hunter2d-data/{p["id"]}/{s["image"]}')
    check('candidate served', png[:8] == b'\x89PNG\r\n\x1a\n')
    p = call(base, f'/api/hunter2d/{p["id"]}/slot', {'op': 'mirror', 'indices': [15]})
    check('mirror from 1', p['slots'][15]['mirroredFrom'] == 1 and p['slots'][15]['status'] == 'pending')
    from io import BytesIO
    buf = BytesIO()
    white = Image.new('RGB', (300, 600), 'white')
    for x in range(100, 200):
        for y in range(50, 560):
            white.putpixel((x, y), (200, 120, 120))
    white.save(buf, 'PNG')
    p = call(base, f'/api/hunter2d/{p["id"]}/upload?index=3&matte=1&normalize=1', raw=buf.getvalue(), content='image/png')
    check('manual replace', p['slots'][3]['method'] == 'manual' and p['slots'][3]['status'] == 'pending')
    try:
        call(base, f'/api/hunter2d/{p["id"]}/export', {})
        check('export refuses gaps', False)
    except AssertionError as error:
        check('export refuses gaps', '画像のない方向' in str(error))
    preset = call(base, '/api/hunter2d/presets', {'name': 'ウサギ標準', 'project': p['id']})
    check('preset saved', 'ウサギ標準' in preset)
    report = call(base, '/api/hunter2d/batch', {'projects': [p['id']], 'steps': ['interpolate'], 'methods': ['flow']})
    check('batch interpolated rest', report[0]['steps']['interpolate'] >= 4, report)
    exported = call(base, f'/api/hunter2d/{p["id"]}/export', {})
    check('export draft lists unapproved', exported['draft'] and 3 in exported['unapproved'])
    meta = call(base, exported['files'][1])
    check('export meta 16', meta['directions'] == 16 and meta['size'] == {'w': 1024, 'h': 2048} and meta['frames'][1]['source'] == 'flow')
    check('game atlas untouched', (ROOT / 'img/2d/hunter/forest_rabbit.png').read_bytes() == before)
    # one sheet with 8 figures fills the originals of a 16-direction project
    sheet = Image.new('RGBA', (1024 + 64, 1024 + 64), (255, 255, 255, 255))
    for i, c in enumerate(h.split_atlas(ROOT / 'img/2d/hunter/forest_rabbit.png', 8)):
        sheet.alpha_composite(c, ((i % 4) * 272, (i // 4) * 544))
    buf = BytesIO(); sheet.convert('RGB').save(buf, 'PNG')
    q = call(base, '/api/hunter2d/create', {'name': 'シート', 'set': 'sheet_test', 'directions': 16})
    q = call(base, f'/api/hunter2d/{q["id"]}/sheet', raw=buf.getvalue(), content='image/png')
    check('sheet 8 figures step 2', q['lastSheet']['figures'] == 8 and q['lastSheet']['step'] == 2 and q['slots'][2]['image'] and not q['slots'][1]['image'])
    motion = call(base, '/img/3d/hunter/motions/run.glb')
    check('motion glb served', motion[:4] == b'glTF')
    return p['id']


def browser(base, project_id, shots):
    from playwright.sync_api import sync_playwright, expect
    with sync_playwright() as pw:
        exe = os.environ.get('DOKADON_CHROMIUM')
        b = pw.chromium.launch(**({'executable_path': exe} if exe else {}))
        page = b.new_page(viewport={'width': 1400, 'height': 1000})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: r.status >= 400 and errors.append(f'{r.status} {r.url}'))
        page.on('requestfailed', lambda r: errors.append(f'failed {r.url}'))
        page.goto(base + '/#hunter2d')
        expect(page.locator('#hunter2d h1')).to_have_text('2.5D防具制作', timeout=15000)
        page.locator('[data-k=project]').select_option(project_id)
        expect(page.locator('.h2d-slot')).to_have_count(16)
        page.locator('[data-k=spin-angle]').fill('90')
        page.locator('[data-k=spin-angle]').dispatch_event('input')
        expect(page.locator('[data-k=spin-info]')).to_contain_text('方向4')
        if shots:
            page.screenshot(path=str(Path(shots) / 'dirs.png'), full_page=False)
        page.get_by_role('button', name='方向補間').click()
        expect(page.locator('.h2d-compare figure').first).to_be_visible()
        if shots:
            page.locator('.h2d-compare').screenshot(path=str(Path(shots) / 'compare.png'))
        page.get_by_role('button', name='部位・関節').click()
        expect(page.locator('.h2d-part').first).to_be_visible(timeout=15000)
        page.get_by_role('button', name='自動で切り分け').click()
        page.get_by_role('button', name='部位を保存').click()
        expect(page.locator('#notice')).to_contain_text('部位を保存しました', timeout=20000)
        if shots:
            page.locator('.h2d-parts').screenshot(path=str(Path(shots) / 'parts.png'))
        page.get_by_role('button', name='モーション確認').click()
        page.wait_for_function("document.querySelector('[data-k=motion]').options.length > 3", timeout=30000)
        for motion in ('idle', 'walk', 'run', 'dodge', 'attack', 'guard'):
            page.locator('[data-k=motion]').select_option(motion)
            page.wait_for_timeout(400)
            info = page.locator('[data-k=anim-info]').inner_text()
            check(f'motion {motion} plays', '秒' in info and ('待機' in info or 'クリップ' in info), info)
            if shots:
                page.locator('[data-k=anim]').screenshot(path=str(Path(shots) / f'anim_{motion}.png'))
        page.goto(base + '/#armor')
        expect(page.locator('#armor h1')).to_have_text('防具生成')
        # Studio's own 3D tabs poll ComfyUI/GPU endpoints that do not exist in a test sandbox.
        ours = [e for e in errors if 'hunter2d' in e or 'motions' in e or 'game-atlas' in e or not e.startswith(('4', '5', 'failed'))]
        print('other request errors (not 2.5D):', [e for e in errors if e not in ours])
        check('no 2.5D page errors', not ours, ours)
        b.close()


def parts_roundtrip(base, project_id):
    """Parts saved by the UI re-compose to the original direction cell."""
    exported = call(base, f'/api/hunter2d/{project_id}/export', {})
    meta = call(base, next(f for f in exported['files'] if f.endswith('_parts.json')))
    frame = meta['frames']['0']
    from io import BytesIO
    import numpy as np
    canvas = Image.new('RGBA', (256, 512))
    for part in frame['order']:
        if part not in frame['images']:
            continue
        piece = Image.open(BytesIO(call(base, f'/hunter2d-data/{project_id}/export/' + frame['images'][part]))).convert('RGBA')
        canvas.alpha_composite(piece, tuple(int(v) for v in frame['offsets'][part]))
    project = call(base, f'/api/hunter2d/{project_id}')
    cell = Image.open(BytesIO(call(base, f'/hunter2d-data/{project_id}/' + project['slots'][0]['image']))).convert('RGBA')
    a, b = np.asarray(canvas)[..., 3] > 24, np.asarray(cell)[..., 3] > 24
    iou = (a & b).sum() / (a | b).sum()
    colour = np.abs(np.asarray(canvas).astype(int) - np.asarray(cell).astype(int))[..., :3][b].mean()
    check('parts recompose silhouette', iou > .97, iou)
    check('parts recompose colour', colour < 6, colour)
    missing = [d['id'] for d in meta['defs'] if not d['optional'] and d['id'] not in frame['images']]
    check('front has every core part', not missing, missing)
    check('runtime anchors for 15 parts', len(frame['anchors']) == 15 and set(meta['runtimeIds'].values()) == set(frame['anchors']))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--browser', action='store_true')
    parser.add_argument('--shots')
    args = parser.parse_args()
    core()
    httpd, base = serve()
    try:
        project_id = api(base)
        if args.browser:
            browser(base, project_id, args.shots)
            parts_roundtrip(base, project_id)
    finally:
        httpd.shutdown()
    print(f'{len(PASSED)} checks passed (data {DATA})')


if __name__ == '__main__':
    main()
