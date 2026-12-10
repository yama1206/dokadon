# 防具登録の通し試験：下書き→検査→仮反映→2Dで作成・装備→3Dで装着→正式登録→ロールバック。
# 実行: リポジトリの直下で python studio/tests/verify_content.py（ポート8729、保存先は一時フォルダー）
import json, os, secrets, shutil, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect
repo=Path.cwd()
user_data=Path(os.environ['LOCALAPPDATA'])/'DOKADON Studio'
url='http://127.0.0.1:8729'
def done_head(folder):
    job=folder/'job.json'
    if not job.is_file() or not (folder/'armor.glb').is_file(): return None
    row=json.loads(job.read_text(encoding='utf-8'))
    return row if row.get('part')=='head' and row.get('status')=='done' and row.get('triangles',0)<=4000 else None
# 実際の保存先は読むだけ。完成済みの兜を1つだけ一時フォルダーへ写して使う
head=next(row for folder in sorted((user_data/'jobs').iterdir()) if (row:=done_head(folder)))
source_ids=[head]
def api(path,data=None):
    req=Request(url+path, json.dumps(data).encode() if data is not None else None, {'Content-Type':'application/json'})
    try:
        with urlopen(req,timeout=10) as response: return response.status,json.load(response)
    except HTTPError as e: return e.code,json.load(e)
with tempfile.TemporaryDirectory() as folder:
    temp=Path(folder)
    for j in source_ids: shutil.copytree(user_data/'jobs'/j['id'],temp/'jobs'/j['id'])
    env=dict(os.environ,DOKADON_STUDIO_DATA=folder)
    code="""import sys;sys.path.insert(0,'studio');import server,content
content.LIVE=content.DATA/'game-content.js'
content.LIVE_ASSETS=content.DATA/'live-assets'
server.main()
"""
    proc=subprocess.Popen([sys.executable,'-c',code,'--port','8729'],env=env)
    try:
        for _ in range(50):
            try:
                if api('/api/alive')[0]==200:break
            except OSError:time.sleep(.15)
        def check(path,body,code=200):
            actual,result=api(path,body)
            assert actual==code,(actual,result)
            return result
        check('/api/content/backup',{})
        default={'id':'','name':'雪豹・テスト兜','slot':'head','stage':7,'monster':'ice_ape','hp':19,'rarity':3,
                 'description':'仮反映の検証','unlock':'s7u','materials':{'s7_2':2},'skills':{'def_up':3},
                 'models':{'head':head['id']}}
        check('/api/content/check',{**default,'materials':{}},400)
        check('/api/content/check',{**default,'materials':{'s7_9':2}},400)
        check('/api/content/check',{**default,'models':{'head':'0'*32}},400)
        check('/api/content/check',{**default,'id':'hw0'},400)
        row=check('/api/content/draft',default)
        default['id']=row['id']
        check('/api/content/check',default)
        check('/api/content/trial',default)
        status=api('/api/content')[1]
        assert len(status['changes'])==1 and not status['published']
        check('/api/content/release',{'confirmation':'no'},400)
        with sync_playwright() as p:
            b=p.chromium.launch(channel='msedge',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=b.new_page(viewport={'width':1280,'height':900})
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url+'/#data')
            page.locator('#armor-record-list').select_option(row['id'])
            expect(page.locator('[name=hp]')).to_have_value('19')
            page.locator('#armor-copy').click()
            expect(page.locator('#armor-record [name=name]')).to_have_value('雪豹・テスト兜の複製')
            page.locator('#armor-record-list').select_option('head1b')
            expect(page.locator('#armor-record [name=slot]')).to_be_disabled()
            page.goto(url+'/#assets')
            page.locator('#model-part').select_option('head')
            expect(page.locator('#model-list .model-card')).to_have_count(1)
            page.get_by_role('button',name='3Dで装着',exact=True).click()
            expect(page.locator('#viewport')).to_have_attribute('data-loaded',head['id'],timeout=20000)
            page.goto(url+'/trial/')
            assert page.evaluate("(id)=>ITEMS[id].v===19&&ITEMS[id].cost.s7_2===2&&ITEMS[id].sk.def_up===3&&SAVE_KEY==='dokadon_studio_trial'",row['id'])
            page.keyboard.press('Enter')
            page.locator('[data-key=title] .it').first.click()
            page.locator('[data-key=base] .it').nth(1).click()
            page.locator('[data-key=smith] .it').nth(1).click()
            candidate=page.locator('#panel .it').filter(has_text=default['name'])
            candidate.click()
            assert page.evaluate('UI.items()[UI.idx[UI.cur.key]].status')=='作成可能'
            page.locator('#panel .hint [data-b=x]').click()
            page.locator('[data-key=ceq] .it').first.click()
            assert page.evaluate("(id)=>SAVE.owned.includes(id) && SAVE.equip.armor[MEMBERS[0].w].head===id && SAVE.mats.s7_2===997",row['id'])
            saved=json.loads(page.evaluate("localStorage.getItem('dokadon_studio_trial')"))
            assert row['id'] in saved['owned'] and any(gear['head']==row['id'] for gear in saved['equip']['armor'].values())
            assert page.evaluate("localStorage.getItem('dokadon_save_v1')") is None
            page.goto(url+'/trial/hunt3d.html')
            page.keyboard.press('Escape')
            slot=page.locator('#eq [data-slot=head]')
            expect(slot).to_be_visible(timeout=60000)
            slot.click()
            armor='studio:'+row['id']
            page.locator(f'#eq [data-armor="{armor}"]').click()
            with page.expect_response(lambda r:'/trial/' in r.url and r.url.split('?')[0].endswith('.glb')) as model:
                page.locator('#equip-confirm').click()
            assert model.value.ok,model.value.url
            expect(slot).to_contain_text(default['name'],timeout=30000)
            assert json.loads(page.evaluate("localStorage.getItem('dokadon_studio_trial_3d')"))['head']==armor
            assert page.evaluate("localStorage.getItem('dokadon3d_equip')") is None
            part=api('/api/content')[1]['changes'][0]
            assert part['id']==row['id']
            assert not errors,errors
            b.close()
        published=check('/api/content/release',{'confirmation':'正式登録'})
        assert (temp/'game-content.js').exists() and len(list((temp/'live-assets').iterdir()))==2
        active=api('/api/content')[1]
        assert row['id'] in active['published'] and not active['changes']
        check('/api/content/rollback',{'snapshot':status['revision'],'confirmation':'ロールバック'})
        assert not api('/api/content')[1]['published']
        print('Draft, duplicated and built-in editor, asset search/GLB preview, validation, 2D craft/isolated save, 3D GLB load/equip/isolated save, release and rollback passed')
    finally:
        proc.terminate()
        proc.wait(timeout=10)
