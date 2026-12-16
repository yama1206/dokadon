"""Run four isolated clients over the existing same-origin local room transport."""
import argparse
from random import randrange
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='http://127.0.0.1:18762')
parser.add_argument('--channel',default='msedge')
parser.add_argument('--shots')
args=parser.parse_args()
code=randrange(100000,999999)
gear=[['forest_rabbit','female','bull_gs'],['wolf','male','practice_hammer'],['mushroom','female','practice_dual'],['boar','male','starter']]
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.channel,args=['--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    ctx=browser.new_context(viewport={'width':640,'height':400})
    players=[]
    for i in range(4):
        page=ctx.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' and '404' not in m.text else None)
        # Everyone wears different gear, so a wrong or missing look is visible.
        if not i:page.goto(args.origin)
        else:page.goto(args.origin+'/index.html')
        page.evaluate("""async([set,sex,weapon])=>{
          const p=await import('./progression.js');
          const a=p.allEquipment.filter(i=>i.modelSet===set&&i.slot!=='weapon');
          localStorage.setItem(p.saveKey,JSON.stringify({crafted:Object.fromEntries([...a.map(i=>[i.id,true]),[weapon,true]]),armor:Object.fromEntries(a.map(i=>[i.slot,i.id])),weapon}));
          localStorage.setItem('dokadon3d_appearance_v1',JSON.stringify({face:0,sex}));
        }""",gear[i])
        mode='lguest' if i else 'lhost'
        page.goto(f'{args.origin}/hunt3d.html?netdebug=1&mode={mode}&code={code}',wait_until='domcontentloaded')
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
    looks="Object.fromEntries(HUNT.scene.children.filter(o=>o.userData.mate).map(o=>[JSON.parse(o.userData.lookKey).body,[o.userData.mate.appearance.sex,JSON.parse(o.userData.lookKey).weapon,o.userData.mate.sword.parent.name||'hand']]))"
    own=[p.evaluate("[HUNT.H.equip.body,HUNT.H.appearance.sex,HUNT.H.inHand]") for p in players]
    for i,p in enumerate(players):
        p.bring_to_front()
        p.wait_for_function("HUNT.scene.children.filter(o=>o.userData.mate).length===3",timeout=20000)
        seen=p.evaluate(looks);print('P%d sees'%(i+1),seen,flush=True)
        for j,(body,sex,_) in enumerate(own):
            if i!=j:assert seen[body][0]==sex,(i,j,seen)
    # Draw the weapon on P1: P2 must see it in the hand and the same pose.
    players[0].bring_to_front();players[0].evaluate("HUNT.H.drawn=true;HUNT.holdSword(true)");players[0].wait_for_timeout(700)
    players[1].bring_to_front();players[1].wait_for_timeout(700)
    assert players[1].evaluate(looks)[own[0][0]][2]!='chest',players[1].evaluate(looks)
    bone=players[0].evaluate("HUNT.H.J.uArmR.quaternion.toArray()")
    copy=players[1].evaluate("b=>HUNT.scene.children.find(o=>o.userData.mate&&JSON.parse(o.userData.lookKey).body===b).userData.mate.J.uArmR.quaternion.toArray()",own[0][0])
    dot=abs(sum(a*b for a,b in zip(bone,copy)));print('Pose match',dot,flush=True);assert dot>.97
    if args.shots:
        for i,p in enumerate(players):
            p.bring_to_front();p.wait_for_timeout(500);p.screenshot(path=f'{args.shots}/room{i+1}.png')
    players.pop().close()
    players[0].bring_to_front()
    players[0].wait_for_function("!document.getElementById('room-info').textContent.includes('P4 ')",timeout=10000)
    print('Leave confirmed',flush=True)
    browser.close()
assert not errors,errors
