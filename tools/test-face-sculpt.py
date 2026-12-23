"""Face selection and geometry regression checks, run against a local HTTP server."""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--origin', default='http://127.0.0.1:18762')
parser.add_argument('--channel', default='msedge')
args = parser.parse_args()
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=args.channel, args=['--mute-audio'])
    page = browser.new_page(viewport={'width': 1200, 'height': 820})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 and 'favicon' not in r.url else None)

    def ready():
        page.wait_for_function("window.wardrobeTest?.people.length && document.querySelector('#notice').textContent.includes('装着済み')")

    page.goto(args.origin + '/wardrobe.html?closeup&motion=bind')
    ready()
    result = page.evaluate("""async()=>{
      const {APPEARANCE}=await import('./lib/jsm/kajutou/appearance.js');
      const {FACE_GROUPS}=await import('./lib/jsm/kajutou/face-adjust.js');
      const {faceGeometry,FACE}=await import('./lib/jsm/kajutou/face.js');
      const {sculptFor}=await import('./lib/jsm/kajutou/face-shapes.js');
      const bounds=[2,3].map(i=>Object.fromEntries(FACE_GROUPS.flatMap(([,rows])=>rows.map(row=>[row[0],row[i]]))));
      let tested=0;
      const profiles=new Set();
      for(const [id,{sex}] of APPEARANCE.face.entries()){
        if(!['female','male'].includes(sex))continue;
        const s=sculptFor(id,sex);
        profiles.add(JSON.stringify(s));
        for(const far of [false,true])for(const a of [undefined,...bounds]){
          const g=faceGeometry(sex,id,{skull:'ears'},a,far);
          const {position:p,normal,uv}=g.attributes;
          const fail=msg=>{throw Error([id,far,JSON.stringify(a),msg].join(' '))};
          if(![p,normal,uv].every(attr=>attr.array.every(Number.isFinite)))fail('nonfinite');
          if(!g.index.array.every(i=>i<p.count))fail('index');
          if(!uv.array.every(v=>v>=0&&v<=1))fail('uv');
          if(g.index.count/3>(far?4300:16800))fail('triangle budget');
          // Test actual depth in the untextured centre profile.
          if(!a){
            const depth=y=>{
              let z=-Infinity;
              for(let i=0;i<p.count;i++){
                if(Math.abs(p.getX(i))<.001 && Math.abs(p.getY(i)-FACE.y-y*FACE.unit)<.003)
                  z=Math.max(z,p.getZ(i));
              }
              return z;
            };
            const rise=depth(s.nose)-depth(1);
            if(!(rise>.003&&rise<.030))fail('nose '+rise);
          }
          tested++;g.dispose();
        }
      }
      return [tested,profiles.size];
    }""")
    assert result == [336, 56], result
    print('Meshes and profiles', result, flush=True)
    for sex, count in [('male', 25), ('female', 31)]:
        page.select_option('#sex', sex)
        ready()
        ids = page.locator('#look-face option').evaluate_all('o=>o.map(v=>v.value)')
        assert len(ids) == count
        for face in ids:
            page.select_option('#look-face', face)
            ready()
            assert page.evaluate("""()=>{
              const obj=wardrobeTest.people[0].clothes.stage.children.find(o=>o.name==='face');
              if(!obj||!obj.material.map.image.width)return false;
              const {skinWeight:w,position:p}=obj.geometry.attributes;
              for(let i=0;i<w.count;i++)if(Math.abs(w.getX(i)+w.getY(i)-1)>.0001)return false;
              return w.count===p.count && p.count>6000;
            }"""), (sex, face)
        page.select_option('#lod', 'far')
        ready()
        assert page.evaluate("wardrobeTest.people[0].clothes.stage.children.find(o=>o.name==='face').geometry.attributes.position.count<3000")
        page.select_option('#lod', 'near')
        ready()
        print(sex, count, flush=True)
    page.click('#whole')
    page.click('#closeup')
    page.select_option('#motion', 'walk')
    page.locator('#angles button').nth(1).click()
    page.locator('[aria-label="鼻の出っ張り"]').evaluate("e=>{e.value=2;e.dispatchEvent(new Event('input'))}")
    page.wait_for_timeout(300)
    ready()
    page.click('#look-save')
    page.goto(args.origin + '/hunt3d.html', wait_until='domcontentloaded')
    page.wait_for_selector('#ld', state='hidden')
    page.wait_for_function('window.HUNT?.H.clothes?.stage.children.some(o=>o.name==="face")')
    assert page.evaluate('HUNT.H.appearance.face===60 && HUNT.H.appearance.faceAdjust.noseDepth===2')
    print('Appearance carried into hunt')
    browser.close()
assert not errors, errors
