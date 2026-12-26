import sys,json
from playwright.sync_api import sync_playwright
O='http://127.0.0.1:18799';out=sys.argv[1]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);c=b.new_context(viewport=dict(width=700,height=460),service_workers='block');p=c.new_page();err=[];p.on('pageerror',lambda e:err.append(str(e)));p.on('response',lambda r:err.append(f'{r.status} {r.url}') if r.status>=400 and 'favicon' not in r.url else None)
  for a in sys.argv[2:]:
    s,sex=a.split(':');p.goto(O+'/wardrobe.html')
    n=p.evaluate("""async id=>{const p=await import('./progression.js?v=0.151.0');const items=p.allEquipment.filter(i=>i.modelSet===id&&i.slot!=='weapon');localStorage.setItem(p.saveKey,JSON.stringify({crafted:Object.fromEntries(items.map(i=>[i.id,true])),armor:Object.fromEntries(items.map(i=>[i.slot,i.id]))}));return items.map(i=>i.name+'→'+p.wearSet(i))}""",s)
    if len(n)<5 or not all(x.endswith('→'+s) for x in n):err.append(f'{a}: the items do not use this set (look in data/world.json): {n}')
    p.goto(O+'/hunt3d.html?sex='+sex,wait_until='domcontentloaded');p.wait_for_selector('#ld',state='hidden',timeout=60000);p.wait_for_timeout(900);p.screenshot(path=f'{out}/game-{s}-{sex}.png')
    print(a,n,p.evaluate("[HUNT.H.clothes.stage.children.map(o=>o.name).join(),performance.getEntriesByType('resource').filter(r=>r.name.includes('/wardrobe/')&&r.name.includes('.glb')).map(r=>r.name.split('/').pop().split('?')[0]).join()]"),flush=True)
  print('errors',err);b.close()
