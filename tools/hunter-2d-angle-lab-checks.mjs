export function checkAngleLab({VIEW_PARTS,VIEW_NAMES,viewOrder,viewPose},{ART_CLIPS,sampleArtClip,artworkTransforms,applyArtMatrix}){
 let count=0;const check=(ok,msg)=>{if(!ok)throw Error(msg);count++};
 const near=(a,b)=>Math.abs(a-b)<1e-7;
 check(VIEW_PARTS.length===8&&VIEW_NAMES.length===8,'eight views');
 for(let i=0;i<8;i++){
  const parts=VIEW_PARTS[i],seen=new Set(),order=viewOrder(i);
  check(order.length===parts.length&&new Set(order).size===parts.length&&parts.every(p=>order.includes(p.id)),'complete layer order '+i);
  for(const p of parts){check(!p.parent||seen.has(p.parent),'parent first '+i+'/'+p.id);seen.add(p.id)}
  for(const [name,clip] of Object.entries(ART_CLIPS)){
   const a=sampleArtClip(clip,0),b=sampleArtClip(clip,clip.duration);
   check(JSON.stringify(a)===JSON.stringify(b),'loop closure '+name);
   const t=clip.duration*.31,pose=viewPose(i,sampleArtClip(clip,t),name,t);
   const mats=artworkTransforms(parts,pose,.55);
   const rest=artworkTransforms(parts,pose,0);
   check(Object.values(rest).every(m=>near(m.a,1)&&near(m.d,1)&&near(m.e,0)&&near(m.f,0)),'static identity '+i+'/'+name);
   for(const p of parts){
    const m=mats[p.id];
    check(m&&near(m.a*m.d-m.b*m.c,1),'rigid armor '+i+'/'+p.id);
    if(p.parent){const a=applyArtMatrix(m,...p.a),b=applyArtMatrix(mats[p.parent],...p.a);check(near(a.x,b.x)&&near(a.y,b.y),'connected joint '+i+'/'+p.id)}
   }
  }
 }
 return count;
}