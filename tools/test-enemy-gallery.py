"""敵ギャラリーの通し試験：全部の敵を開き、全部の動きを再生して、エラーがないことを確かめる。
使い方（リポジトリ直下）: python tools/test-enemy-gallery.py [画像の保存先フォルダー]"""
import functools, http.server, io, pathlib, sys, threading
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'
errors = []
VIEW = "document.getElementById('view').contentWindow.ENEMY_VIEW"
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', args=['--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 and 'favicon' not in r.url else None)
    page.goto(base+'enemy-gallery.html')
    page.wait_for_selector('#enemies option', state='attached')
    ids = page.eval_on_selector_all('#enemies option', 'els=>els.map(e=>e.value)')
    assert len(ids) >= 24, ids
    for i, enemy in enumerate(ids):
        if i: page.click('#next')
        try: page.wait_for_function(f"{VIEW}?.id==='{enemy}'&&document.querySelectorAll('#motions button').length>0", timeout=40000)
        except Exception:
            errors.append(enemy+' が開きません'); continue
        before = len(errors)
        info = page.evaluate(f"{VIEW}.info")
        assert info['height'] > .2 and info['triangles'] > 50, (enemy, info)
        motions = page.evaluate(f"{VIEW}.motions.map(m=>m.id)")
        for motion in motions:
            page.click(f'#motions [data-motion="{motion}"]')
            # 実時間を待たずに、ひと回り分を進める
            page.evaluate(f"()=>{{const v={VIEW};for(let k=0;k<90;k++)v.nudge(.05);v.set({{paused:false}})}}")
        if shots:
            shots.mkdir(parents=True, exist_ok=True)
            page.evaluate(f"()=>{VIEW}.set({{motion:'idle',yaw:.65,pitch:.12}})"); page.wait_for_timeout(250)
            page.locator('#stage').screenshot(path=str(shots/f'{i:02d}_{enemy}.png'))
        print(enemy, f"{info['height']:.2f}m", info['triangles'], ' '.join(motions), 'NG' if len(errors) > before else 'ok', flush=True)
    # 引き継ぎと大きさ比べ、リンクからの復元
    page.goto(base+'enemy-gallery.html?enemy=wolf&motion=roar&yaw=1.57&pitch=0.1&zoom=1.2&compare=1')
    page.wait_for_function(f"{VIEW}?.id==='wolf'&&{VIEW}.state.motion==='roar'", timeout=40000)
    state = page.evaluate(f"{VIEW}.state"); assert abs(state['yaw']-1.57) < .01 and state['compare'], state
    page.wait_for_timeout(3000)
    if shots: page.screenshot(path=str(shots/'compare.png'))
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(400)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), '横にはみ出しています'
    if shots: page.screenshot(path=str(shots/'phone.png'), full_page=True)
    # ふつうの狩りも今までどおり始まる
    for query in ('', '?enemy=boar', '?quest=min_goblin'):
        page.goto(base+'hunt3d.html'+query); page.wait_for_function('window.HUNT?.M.o', timeout=60000); page.wait_for_timeout(800)
        print('hunt', query or '(暴角獣)', 'ok')
    browser.close()
server.shutdown()
print('\n'.join(errors) or '全部成功'); sys.exit(bool(errors))
