"""Run four isolated clients over the existing same-origin local room transport."""
import argparse
from random import randrange
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='http://127.0.0.1:18762')
parser.add_argument('--channel',default='msedge')
args=parser.parse_args()
code=randrange(100000,999999)
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.channel,args=['--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    ctx=browser.new_context(viewport={'width':640,'height':400})
    players=[]
    for i in range(4):
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' and '404' not in m.text else None)
        if not i:
            page.goto(args.origin)
            page.evaluate("""async()=>{
              const p=await import('./progression.js');
              const a=p.allEquipment.filter(i=>i.modelSet==='forest_rabbit'&&i.slot!=='weapon');
              localStorage.setItem(p.saveKey,JSON.stringify({crafted:Object.fromEntries(a.map(i=>[i.id,true])),armor:Object.fromEntries(a.map(i=>[i.slot,i.id]))}));
            }""")
        mode='lguest' if i else 'lhost'
        page.goto(f'{args.origin}/hunt3d.html?visual=wardrobe&netdebug=1&mode={mode}&code={code}',wait_until='domcontentloaded')
        page.wait_for_selector('#ld',state='hidden',timeout=30000)
        players.append(page)
    for p in players:
        p.bring_to_front()
        p.keyboard.down('w')
        p.wait_for_timeout(450)
        p.keyboard.up('w')
        p.wait_for_function("['P1','P2','P3','P4'].every(id=>document.getElementById('room-info').textContent.includes(id+' '))",timeout=15000)
        p.wait_for_timeout(2200)
        print(p.evaluate('''()=>{
          const r=HUNT.R.info;
          return {calls:r.render.calls,triangles:r.render.triangles,heap:performance.memory?.usedJSHeapSize,avatars:HUNT.scene.children.filter(o=>o.userData.advance).length};
        }'''),flush=True)
        print(p.locator('#room-info').text_content(),flush=True)
    players.pop().close()
    players[0].bring_to_front()
    players[0].wait_for_function("!document.getElementById('room-info').textContent.includes('P4 ')",timeout=10000)
    print('Leave confirmed',flush=True)
    browser.close()
assert not errors,errors
