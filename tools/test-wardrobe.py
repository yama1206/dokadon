"""Playwright regression test. Use a disposable browser context and local HTTP origin."""
from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='http://127.0.0.1:18762')
parser.add_argument('--studio',default='')
parser.add_argument('--channel',default='msedge')
parser.add_argument('--out',type=Path,default=Path('rabbit-3d-trials/checks'))
parser.add_argument('--no-screenshots',action='store_true')
args=parser.parse_args()
args.out.mkdir(exist_ok=True,parents=True)
errors=[]
def check(p):
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'favicon' not in m.text and '404' not in m.text else None)
    p.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 and 'favicon' not in r.url else None)
def ready():
    page.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')")
def shot(name):
    page.wait_for_timeout(170)
    if not args.no_screenshots:page.locator('canvas').first.screenshot(path=args.out/(name+'.png'))
def check_shoulders():
    # At idle the blended rotations used to collapse one axis to 57% of its bind length.
    page.wait_for_timeout(120)
    assert page.evaluate("""()=>{
      const rig=wardrobeTest.people[0], skeleton=rig.clothes.skeleton;
      rig.o.updateMatrixWorld(true);
      skeleton.update();
      const sides=new Set();
      for(const mesh of rig.clothes.stage.children){
        const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
        for(let i=0;i<position.count;i++){
          const x=position.getX(i), y=position.getY(i);
          if(Math.abs(x)<.18||Math.abs(x)>.32||y<1.45||y>1.65)continue;
          const a=skinIndex.getX(i), b=skinIndex.getY(i);
          if(![a,b].some(id=>skeleton.bones[id].name.startsWith('shoulder')))continue;
          sides.add(Math.sign(x));
          const w=skinWeight.getX(i), matrices=skeleton.boneMatrices;
          // For two rotations the smallest singular value squared equals the determinant.
          const blend=mesh.matrix.clone().fromArray(matrices,16*a);
          for(let j=0;j<16;j++)blend.elements[j]=w*blend.elements[j]+(1-w)*matrices[16*b+j];
          if(!(blend.determinant()>.90))return false;
        }
      }
      return sides.size===2;
    }""")

def check_rest_pose():
    # The reference sheets place each wrist about 1/8 of body height from center.
    # Check posed geometry in character space, independent of camera and zoom.
    assert page.evaluate("""()=>{
      const r=wardrobeTest.people[0];
      let top=-Infinity, bottom=Infinity;
      const wrists=[[],[]];
      for(const mesh of r.clothes.stage.children){
        const p=mesh.geometry.attributes.position, v=mesh.position.clone();
        for(let i=0;i<p.count;i++){
          mesh.getVertexPosition(i,v);
          top=Math.max(top,v.y);
          bottom=Math.min(bottom,v.y);
          if(mesh.name!=='hair' && mesh.name!=='face' && Math.abs(p.getX(i))>.67 && Math.abs(p.getX(i))<.72 && p.getY(i)>1.4){
            wrists[Number(v.x>0)].push(Math.abs(v.x));
          }
        }
      }
      return wrists.every(points=>{
        const distance=points.reduce((a,b)=>a+b,0)/points.length/(top-bottom);
        return distance>.11 && distance<.14;
      });
    }""")
    page.select_option('#motion','bind')
    page.wait_for_function("""()=>{
      const {J}=wardrobeTest.people[0];
      return Math.abs(J.uArmL.position.x-.16)<1e-5 &&
             Math.abs(J.uArmR.position.x+.16)<1e-5;
    }""",timeout=3000)
    page.select_option('#motion','idle')
    page.wait_for_timeout(120)

def check_elbows():
    # Sample actual vertex transforms on both arms. A rotation blend's determinant
    # is the squared minimum stretch, independent of the pose's translation.
    result=page.evaluate("""async()=>{
      const {animate,actions}=await import('./lib/jsm/kajutou/wardrobe-motion.js');
      const {people,clips}=wardrobeTest, r=people[0], sk=r.clothes.skeleton;
      const samples=[],sides=new Set(),matrix=r.o.matrix.clone();
      for(const mesh of r.clothes.stage.children){
        const {position:p,skinIndex:s,skinWeight:w}=mesh.geometry.attributes;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),a=s.getX(i),b=s.getY(i);
          if(Math.abs(Math.abs(x)-.472)>.064||p.getY(i)<1.36)continue;
          if(![a,b].some(k=>sk.bones[k].name.startsWith('elbow')))continue;
          sides.add(Math.sign(x));
          samples.push([16*a,16*b,w.getX(i)]);
        }
      }
      let min=1;
      for(const motion of Object.keys(actions)){
        for(let i=0;i<15;i++){
          const input=animate(r,motion,i*(clips[motion]?.duration||1.6)/15,clips);
          r.clothes.update(0,input,0);
          r.o.updateMatrixWorld(true);
          sk.update();
          const m=sk.boneMatrices;
          for(const [a,b,w] of samples){
            for(let j=0;j<16;j++)matrix.elements[j]=w*m[a+j]+(1-w)*m[b+j];
            min=Math.min(min,matrix.determinant());
          }
        }
      }
      return {min,sides:sides.size};
    }""")
    print('Elbow transforms',result,flush=True)
    assert result['sides']==2 and result['min']>=.74,result

def check_arm_fit():
    # Measure cross-sections in the T pose relative to each actual elbow pivot.
    result=page.evaluate("""()=>{
      const r=wardrobeTest.people[0],sk=r.clothes.skeleton,rows=[];
      for(const sign of [-1,1]){
        const joint=r.J[sign===1?'fArmL':'fArmR'];
        const pivot=joint.position.clone().setFromMatrixPosition(sk.boneInverses[sk.bones.indexOf(joint)].clone().invert());
        const y=[],z=[];
        for(const mesh of r.clothes.stage.children){
          const {position:p,skinIndex:s}=mesh.geometry.attributes;
          for(let i=0;i<p.count;i++){
            if(Math.abs(p.getX(i)-pivot.x)>.013||!sk.bones[s.getX(i)].name.startsWith('elbow'))continue;
            y.push(p.getY(i)-pivot.y);z.push(p.getZ(i)-pivot.z);
          }
        }
        for(const coords of [y,z]){
          coords.sort((a,b)=>a-b);
          const k=Math.floor(coords.length*.04),lo=coords[k],hi=coords[coords.length-1-k];
          rows.push([(lo+hi)/2,hi-lo]);
        }
      }
      return rows;
    }""")
    assert all(abs(offset)<.025 and .055<width<.21 for offset,width in result),result

def bench():
    page.wait_for_timeout(1000)
    session=page.context.new_cdp_session(page)
    session.send('HeapProfiler.collectGarbage')
    retained=session.send('Runtime.getHeapUsage')
    session.detach()
    result=page.evaluate("""async()=>{
     const t=wardrobeTest, gl=t.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
     const start=performance.now();
     for(let i=0;i<60;i++)await new Promise(requestAnimationFrame);
     return {fps:60000/(performance.now()-start),gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      heap:performance.memory?.usedJSHeapSize,models:t.cacheSize(),lod:t.people.map(p=>p.clothes.level),
      calls:t.renderer.info.render.calls,triangles:t.renderer.info.render.triangles,...t.renderer.info.memory};
    }""")
    result['retainedBytes']=retained['usedSize']+retained.get('backingStorageSize',0)
    print(result,flush=True)
    return result
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.channel,args=['--mute-audio','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1200,'height':820})
    check(page)
    page.set_default_timeout(12000)
    page.goto((args.studio or args.origin)+'/wardrobe.html')
    ready()
    assert page.evaluate('Object.values(wardrobeTest.clips).every(Boolean)')
    assert page.evaluate('''wardrobeTest.people.every(r=>r.clothes.skeleton.bones.length===56 &&
        r.clothes.skeleton.bones.every(j=>j.isBone) && r.clothes.stage.children.every(o=>{
            const a=o.geometry.attributes.skinWeight.array;
            for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]+a[i+1]+a[i+2]+a[i+3]-1)>.0001)return false;
            return true;
        }))''')
    check_shoulders();check_arm_fit()
    stats=[bench()]
    for i in range(4):
        page.locator('#angles button').nth(i).click()
        shot('angle'+str(i))
    page.locator('#angles button').first.click()
    for i in range(5):
        slot=page.locator('#slots select').nth(i)
        slot.select_option('none')
        ready()
        assert page.evaluate("wardrobeTest.people[0].clothes.stage.children.some(o=>o.name.includes('undersuit')||o.name==='hair')")
        shot('remove'+str(i))
        slot.select_option('forest_rabbit')
        ready()
    page.click('#mix');ready();shot('mixed')
    page.click('[data-set=stag_beetle]');ready();check_shoulders();check_arm_fit()
    page.click('#clear');ready();shot('female');check_shoulders();check_rest_pose();check_arm_fit();check_elbows()
    page.select_option('#sex','male');ready();shot('male');check_shoulders();check_rest_pose()
    assert page.locator('#all').is_enabled()
    for set_id,sex in [(i,s) for i in ['rhino','boar','bull','wolf','swamp_frog','swamp_croc','leather','cloth','mushroom','turtle','thunder_eel','sea_dragon'] for s in ['male','female']]+[('forest_rabbit','male'),('stag_beetle','male')]:
        page.select_option('#sex',sex);ready();page.click('#all' if set_id=='forest_rabbit' else f'[data-set={set_id}]');ready()
        # The hunter's own face shows unless the helmet covers it. Armor is drawn in one batch, or two when the head has its own material.
        names=page.evaluate("wardrobeTest.people[0].clothes.stage.children.map(o=>o.name)")
        assert names.count('face')==(0 if sex=='male' and set_id in ('mushroom','turtle','thunder_eel','sea_dragon') else 1),(set_id,sex,names)
        assert len([n for n in names if n not in ('face','hair','undersuit')])<=2,(set_id,sex,names)
        check_shoulders();shot(set_id+'-'+sex)
        if sex=='female':check_arm_fit()
        else:assert page.evaluate('wardrobeTest.people[0].clothes.skeleton.bones.length===56')
        for i in range(5):
            slot=page.locator('#slots select').nth(i)
            slot.select_option('none');ready()
            assert page.evaluate("wardrobeTest.people[0].clothes.stage.children.some(o=>o.name.includes('undersuit')||o.name==='hair')")
            shot(set_id+'-'+sex+'-remove'+str(i))
            slot.select_option(set_id);ready()
    # Every face can be chosen with armor on; nothing is stored until the button is pressed.
    seen=set()
    for sex,faces in [('female',[*range(18,34),*range(39,44)]),('male',[*range(5,18),*range(34,39)])]:
        page.select_option('#sex',sex);ready()
        # The drawn faces are gone; whatever does not fit the body falls back to its first face.
        assert page.eval_on_selector_all('#look-face option','o=>o.map(x=>+x.value)')==list(faces)
        assert page.eval_on_selector_all('#look-face option','o=>o.map(x=>x.textContent)')==[str(n+1) for n in range(len(faces))]
        assert page.locator('#look-face').input_value()==str(faces[0])
        for n,i in enumerate(faces):
            page.select_option('#look-face',str(i));ready();page.select_option('#look-eyes',str(n%5));ready()
            seen.add(page.evaluate("(()=>{const o=wardrobeTest.people[0].clothes.stage.children.find(o=>o.name==='face');return o.geometry.uuid+o.material.uuid})()"))
            assert page.evaluate("n=>performance.getEntriesByType('resource').some(r=>r.name.includes('/faces/'+n+'.webp'))",f'{sex}-{n+1}')
            if n<3:shot(f'{sex}-face{n+1}')
    assert len(seen)==39
    assert page.evaluate("localStorage.getItem('kajutou3d_appearance_v1')") is None
    page.select_option('#sex','female');ready()
    assert page.locator('#look-face').input_value()=='18'
    page.select_option('#look-face','20');ready();page.click('#look-save')
    look=page.evaluate("localStorage.getItem('kajutou3d_appearance_v1')")
    assert json.loads(look)['face']==20
    for i in [0,1]:
        page.locator('#slots select').nth(i).select_option('forest_rabbit')
    ready();shot('bull-rabbit')
    page.select_option('#sex','female');page.click('#all');ready()
    page.locator('#transform input').first.fill('0.015')
    page.locator('#transform input').first.press('Tab');ready()
    page.click('#save');page.click('#clear');ready();page.click('#reload');ready()
    assert float(page.locator('#transform input').first.input_value())==.015
    page.click('#reset');ready()
    with page.expect_download() as download:
        page.click('#export')
    dest=args.out/'catalog.json'
    download.value.save_as(dest)
    assert len(json.loads(dest.read_text('utf8'))['sets']['forest_rabbit']['female']['slots'])==5
    page.locator('#import').set_input_files(dest);ready()
    page.check('#bones');page.check('#weights');ready();shot('weights')
    page.uncheck('#bones');page.uncheck('#weights');ready()
    for key in page.locator('#motion option').evaluate_all('els=>els.map(el=>el.value)'):
        page.select_option('#motion',key)
        shot(key)
        assert page.evaluate("""wardrobeTest.people.every(p=>p.clothes.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))""")
    page.select_option('#motion','run')
    assert page.evaluate('''async()=>{
      const r=wardrobeTest.people[0],bone=r.clothes.skeleton.bones.find(b=>b.name==='ribbon');
      const before=bone.rotation.x;
      await new Promise(resolve=>setTimeout(resolve,170));
      return before!==bone.rotation.x&&Math.abs(bone.rotation.x)<=.28;
    }''')
    page.click('#crowd');ready()
    page.wait_for_function('wardrobeTest.people.length===4')
    for level in ['near','far','auto']:
        page.select_option('#lod',level);ready()
        stats.append(bench())
        shot('four-'+level)
    assert stats[2]['triangles']<stats[1]['triangles']
    assert stats[1]['geometries']==stats[0]['geometries']
    assert stats[1]['calls']<=5
    page.set_viewport_size({'width':390,'height':844})
    page.click('#crowd');ready()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if not args.no_screenshots:page.screenshot(path=args.out/'mobile.png')
    stats.append(bench())
    (args.out/'metrics.json').write_text(json.dumps(stats,indent=2),'utf8')
    page.set_viewport_size({'width':1200,'height':820})
    page.get_by_text('新しい防具を追加').click()
    page.locator('#series').fill('test_wolf')
    for slot in ['head','waist']:
        page.select_option('#target',slot)
        page.locator('#model').set_input_files('img/3d/hunter/wolf_'+slot+'.glb')
        page.wait_for_function("k=>document.querySelectorAll('#slots select')[k].value==='test_wolf'",arg=0 if slot=='head' else 3)
    page.click('#save')
    page.reload()
    ready()
    page.click('#reload')
    page.wait_for_function("document.querySelectorAll('#slots select')[3].value==='test_wolf'")
    ready()
    shot('custom')
    print('Studio checked',errors,flush=True)
    page.close()
    game=browser.new_page(viewport={'width':1000,'height':660})
    check(game)
    game.goto(args.origin+'/')
    save=game.evaluate("""async()=>{
     const p=await import('./progression.js');
     const items=p.allEquipment.filter(i=>i.modelSet==='forest_rabbit'&&i.slot!=='weapon');
     const data={crafted:Object.fromEntries(items.map(i=>[i.id,true])),armor:Object.fromEntries(items.map(i=>[i.slot,i.id]))};
     localStorage.setItem(p.saveKey,JSON.stringify(data));return JSON.stringify(data);
    }""")
    assert len(json.loads(save)['armor'])==5
    # The last one is an old link: the box hunter is gone, so it must open the same 3D hunter.
    for mode in ['','village','sex=male','visual=classic']:
        game.goto(args.origin+'/hunt3d.html?'+mode,wait_until='domcontentloaded')
        game.wait_for_selector('#ld',state='hidden',timeout=30000)
        game.wait_for_timeout(900)
        if not args.no_screenshots:game.screenshot(path=args.out/('game'+str(len(mode))+'.png'))
        assert game.evaluate("localStorage.getItem('kajutou3d_forge_v1')")==save
        assert game.evaluate("HUNT.H.appearance.sex")==('male' if mode=='sex=male' else 'female')
        assert game.evaluate("!!HUNT.H.clothes.stage")
        if mode=='':
            assert game.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/wardrobe/rabbit-'))")
            game.keyboard.down('w')
            game.wait_for_timeout(300)
            game.keyboard.up('w')
            game.keyboard.press('Space')
            game.wait_for_timeout(250)
            assert game.evaluate('''async()=>{
              const {H}=HUNT;
              if(!H.clothes)return false;
              for(const [slot,id] of Object.entries({...H.equip})){
                await H.equipSlot(slot,'none');
                if(!H.clothes.stage.children.some(o=>o.name.includes('undersuit')||o.name==='hair'))return false;
                await H.equipSlot(slot,id);
              }
              return H.clothes.stage.children.length===1;
            }''')
            assert game.evaluate("localStorage.getItem('kajutou3d_forge_v1')")==save
    # The pages have separate storage, so hand over exactly what the studio saved.
    game.evaluate("v=>localStorage.setItem('kajutou3d_appearance_v1',v)",look)
    for set_id in ['rhino','boar','bull','wolf','swamp_frog','swamp_croc','leather','cloth','mushroom','turtle','thunder_eel','sea_dragon','forest_rabbit','stag_beetle']:
        game.evaluate("""async id=>{
         const p=await import('./progression.js');
         const items=p.allEquipment.filter(i=>i.modelSet===id&&i.slot!=='weapon');
         localStorage.setItem(p.saveKey,JSON.stringify({crafted:Object.fromEntries(items.map(i=>[i.id,true])),armor:Object.fromEntries(items.map(i=>[i.slot,i.id]))}));
        }""",set_id)
        for sex in ['male'] if set_id in ('forest_rabbit','stag_beetle') else ['female','male']:
            game.goto(args.origin+'/hunt3d.html?sex='+sex,wait_until='domcontentloaded')
            game.wait_for_selector('#ld',state='hidden',timeout=30000)
            game.wait_for_timeout(900)
            if not args.no_screenshots:game.screenshot(path=args.out/('game-'+set_id+'-'+sex+'.png'))
            assert game.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/wardrobe/%s-%s-'))"%({'forest_rabbit':'rabbit'}.get(set_id,set_id),sex))
            assert game.evaluate("HUNT.H.clothes.stage.children.filter(o=>o.name!=='undersuit').map(o=>o.name==='face').sort().join()")==('false' if sex=='male' and set_id in ('mushroom','turtle','thunder_eel','sea_dragon') else 'false,true')
            assert game.evaluate("HUNT.H.appearance.face")==20
    # The body chosen in the gallery is used without any link option.
    for sex in ['male','female']:
        game.evaluate("([v,sex])=>localStorage.setItem('kajutou3d_appearance_v1',JSON.stringify({...JSON.parse(v),sex}))",[look,sex])
        game.goto(args.origin+'/hunt3d.html',wait_until='domcontentloaded')
        game.wait_for_selector('#ld',state='hidden',timeout=30000)
        assert game.evaluate("HUNT.H.appearance.sex")==sex
    # Armor without a 3D model leaves the undersuit, never a box.
    bare=game.evaluate("""async()=>{
     const p=await import('./progression.js'),c=await (await import('./lib/jsm/kajutou/wardrobe.js?v=0.66.0')).catalog();
     const items=p.allEquipment.filter(i=>i.slot==='body'&&!c[i.modelSet]);
     localStorage.setItem(p.saveKey,JSON.stringify({crafted:{[items[0].id]:true},armor:{body:items[0].id}}));
     return items.map(i=>i.name+'/'+i.modelSet);
    }""")
    print('No 3D model',len(bare),bare)
    game.goto(args.origin+'/hunt3d.html',wait_until='domcontentloaded')
    game.wait_for_selector('#ld',state='hidden',timeout=30000)
    assert game.evaluate("HUNT.H.clothes.stage.children.map(o=>o.name).sort().join()")=='face,hair,undersuit'
    browser.close()
print('Browser errors',errors)
assert not errors
