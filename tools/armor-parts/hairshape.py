"""hairshape.py HAIRFIT -> hair_female.npz / hair_male.npz : points of the face and of every hair style in the bind space, as worn under a hat"""
import sys,numpy as np
from playwright.sync_api import sync_playwright
fit=None if sys.argv[1]=="none" else sys.argv[1]
with sync_playwright() as pw:
  b=pw.chromium.launch(channel='msedge',args=['--mute-audio']);p=b.new_page()
  p.goto('http://127.0.0.1:18799/wardrobe.html');p.wait_for_function("window.wardrobeTest?.people.length")
  for x in('female','male'):
    r=p.evaluate("""async([sex,fit])=>{const h=await import('./lib/jsm/kajutou/hair.js'),P=await import('./lib/jsm/kajutou/hair-presets.js');const names=Object.keys(P);const n=(P.HAIR_PRESETS||P.APPEARANCE?.hair||[]).length;const out=[];for(let i=0;i<(n||60);i++){try{const g=h.hairGeometry(i,{sex,headgear:fit,fringeFit:[0,0,0,1]});out.push(Array.from(g.attributes.position.array))}catch(e){break}}
      let face=[];wardrobeTest.people[0].o.traverse(o=>{if(o.name==='face')face=Array.from(o.geometry.attributes.position.array)});return [names,n,out,face]}""",[x,fit])
    print(x,r[0],r[1],len(r[2]),len(r[3]));H=[np.array(q).reshape(-1,3) for q in r[2]];np.savez(f'hair_{x}.npz',pts=np.concatenate(H),n=np.array([len(q) for q in H]),face=np.array(r[3]).reshape(-1,3))
  b.close()
