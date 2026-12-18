import * as T from 'three';
import {starterArmorSet,armorRecipe} from './progression.js?v=face-edit-1';
import {catalog,newCharacter} from './lib/jsm/dokadon/wardrobe.js?v=face-edit-1';

export function hunterPreview(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.4));
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.03,30);
 scene.add(new T.HemisphereLight(0xfff6ed,0xaab7cf,2));
 const key=new T.DirectionalLight(0xffe9cc,1.65);key.position.set(2,4,5);scene.add(key);
 const sets=catalog();let current=null,serial=0,view='face',angle='front';
 const clothed=Object.fromEntries(Object.entries(starterArmorSet).map(([slot,id])=>[slot,armorRecipe(id,slot).modelSet]));
 const unarmored=Object.fromEntries(Object.keys(clothed).map(slot=>[slot,'none']));
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  const full=view==='full',aim=full?.99:1.70,distance=(full?4.55:1.2)*Math.max(1,.78/camera.aspect);
  const turn=angle==='back'?Math.PI:angle==='side'?Math.PI/2:0;
  camera.position.set((full?.16:.06)*Math.cos(turn)+distance*Math.sin(turn),aim+.02,distance*Math.cos(turn));camera.lookAt(0,aim,0);
  renderer.render(scene,camera);
 }
 function dispose(r){r.o.removeFromParent();r.clothes.dispose();r.skel.dispose()}
 const observer=new ResizeObserver(draw);observer.observe(canvas);
 return {
  frame(next){view=next;draw()},
  angle(next){if(next!==angle){angle=next;draw()}},
  cancel(){serial++;if(current){dispose(current);current=null}},
  async update(look,{showCloth=true}={}){
   const rev=++serial,models=await sets;
   if(rev!==serial)return;
   const r=newCharacter(models,look.sex);
   try{
    await r.clothes.dress(showCloth?clothed:unarmored,{appearance:{...look,helm:0}});
    if(rev!==serial){dispose(r);return}
    for(const j of Object.values(r.J))j.rotation.set(0,0,0);
    for(const [name,angles] of Object.entries(r.clothes.idlePose))r.J[name]?.rotation.fromArray(angles);
    if(current)dispose(current);current=r;scene.add(r.o);draw();
   }catch(e){dispose(r);throw e}
  }
 };
}
