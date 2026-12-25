"""Check both sleeve seams across all body/arm combinations without screenshots."""
import argparse
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('--origin',default='http://127.0.0.1:18762')
parser.add_argument('--channel',default='msedge')
args=parser.parse_args()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.channel)
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(args.origin+'/wardrobe.html?set=forest_rabbit&body=stag_beetle&arm=bull')
    page.wait_for_function('window.wardrobeTest?.people.length')
    assert page.eval_on_selector_all('#slots select','els=>els.map(e=>e.value)')==[
        'forest_rabbit','stag_beetle','bull','forest_rabbit','forest_rabbit']
    for sex in ['female','male']:
        for lod in ['near','far']:
            result=page.evaluate("""async ([sex,lod])=>{
              const {catalog,newCharacter}=await import('./lib/jsm/kajutou/wardrobe.js');
              const {animate}=await import('./lib/jsm/kajutou/wardrobe-motion.js');
              const {stretchArm}=await import('./lib/jsm/kajutou/hunter-rig.js');
              const sets=await catalog(),ids=['none',...Object.keys(sets).filter(id=>sets[id][sex])];
              const rig=newCharacter(sets,sex),{clothes,J,o}=rig,clips=wardrobeTest.clips;
              const v=o.position.clone(),root=v.clone(),axis=v.clone();
              let pairs=0;
              function check(ok,msg){if(!ok)throw Error(sex+' '+lod+' '+msg)}
              // Only count triangles actually drawn. Unreferenced undersuit vertices
              // must not make a completely missing upper arm pass this check.
              function sleeve(mesh,sign){
                const g=mesh.geometry,p=g.attributes.position,idx=g.index.array;
                const faces=[],ids=new Set();
                for(let j=0;j<idx.length;j+=3){
                  const i=idx[j],x=p.getX(i)*sign;
                  if(x<=.18||x>=stretchArm(.43,1.55)||Math.hypot(p.getY(i)-1.55,p.getZ(i)+.034)>=.13)continue;
                  for(let k=j;k<j+3;k++){faces.push(idx[k]);ids.add(idx[k])}
                }
                return {mesh,faces,ids,projected:new Float32Array(p.count)};
              }
              // Keep sources resident while iterating, as in a multiplayer room.
              const others=[];
              for(const id of ids){
                const other=newCharacter(sets,sex);
                await other.clothes.dress({body:id,arm:id},{},lod);
                others.push(other);
              }
              for(const body of ids)for(const arm of ids){
                const tag=body+'/'+arm;
                await clothes.dress({body,arm,waist:'wolf'},{weights:true},lod);
                const parts=clothes.stage.children,find=name=>parts.find(m=>m.name===name);
                for(const [side,sign] of [['L',1],['R',-1]]){
                  const torso=find('body'),upper=find('upperArm'+side),fore=find('arm'+side),base=find('undersuit');
                  const extent=(mesh,plane)=>{ // from the cut, which lies further out on the stretched arm
                    const p=mesh.geometry.attributes.position;
                    let lo=Infinity,hi=-Infinity;
                    for(const i of mesh.geometry.index.array){
                      const x=sign*p.getX(i)-stretchArm(plane,p.getY(i));lo=Math.min(lo,x);hi=Math.max(hi,x);
                    }
                    return [lo,hi];
                  };
                  if(body===arm&&upper){
                    // Interpolated seam vertices must coincide and follow the same bones.
                    const seam=(mesh,plane)=>{
                      const {position:p,skinIndex:b,skinWeight:w}=mesh.geometry.attributes;
                      const keys=new Set();
                      // Compare only actual cut vertices, not nearby original vertices.
                      const cut=Math.fround(Math.fround(sign*plane+.004)-.004);
                      for(let i=0;i<p.count;i++){
                        if(Math.abs(p.getX(i)-stretchArm(cut,p.getY(i)))>2e-7)continue;
                        const key=[p.getY(i),p.getZ(i),b.getX(i),b.getY(i),w.getX(i)];
                        keys.add(key.map(x=>Math.round(x*1e5)).join(','));
                      }
                      check(keys.size>2,tag+' empty seam '+side);
                      return [...keys].sort().join('|');
                    };
                    check(seam(torso,.275)===seam(upper,.275),tag+' mismatch shoulder '+side);
                    check(seam(upper,.432)===seam(fore,.432),tag+' mismatch elbow '+side);
                    const close=(x,y)=>Math.abs(x-y)<1e-5;
                    const cuts=[extent(torso,.275)[1],extent(upper,.275)[0],extent(upper,.432)[1],extent(fore,.432)[0]];
                    check(cuts.every(x=>close(x,0)),tag+' cut '+side+' '+cuts);
                  }
                  if(body!==arm){
                    check(base&&sleeve(base,sign).faces.length>0,tag+' lining '+side);
                  }
                  const sources=[torso,upper,base].filter(Boolean).map(m=>sleeve(m,sign));
                  for(const [motion,time] of [['bind',0],['idle',0],['run',.21],['greatsword-slash',.34]]){
                    const input=animate(rig,motion,time,clips);
                    clothes.update(0,input,lod==='near'?0:10);o.updateMatrixWorld(true);clothes.skeleton.update();
                    J['uArm'+side].getWorldPosition(root);
                    J['fArm'+side].getWorldPosition(axis).sub(root).normalize();
                    // Project each visible triangle onto the posed bone. Every 2 mm
                    // slice through the shoulder transition must have a surface.
                    const hits=new Int32Array(67);
                    for(const {mesh,faces,ids,projected:q} of sources){
                      for(const i of ids)q[i]=mesh.getVertexPosition(i,v).sub(root).dot(axis);
                      for(let i=0;i<faces.length;i+=3){
                        const a=q[faces[i]],b=q[faces[i+1]],c=q[faces[i+2]];
                        const lo=Math.ceil((Math.min(a,b,c)-.085)*500);
                        const hi=Math.floor((Math.max(a,b,c)-.085)*500);
                        if(hi>=0&&lo<66){hits[Math.max(0,lo)]++;hits[Math.min(66,hi+1)]--}
                      }
                    }
                    let count=0;
                    for(let i=0;i<66;i++){
                      count+=hits[i];
                      check(count>0,tag+' '+side+' '+motion+' gap at '+(85+2*i)+'mm');
                    }
                  }
                }
                pairs++;
              }
              for(const r of [...others,rig]){r.clothes.dispose();r.skel.dispose()}
              return pairs;
            }""",[sex,lod])
            print(sex,lod,result,'pairs',flush=True)
    browser.close()
    assert not errors,errors
