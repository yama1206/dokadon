// Artwork-specific visual animation. No dependency on the 3D rig or combat logic.
// Each angle is a local 2D delta in degrees, relative to the authored drawing.
const ids=['body','head','waist','uArmR','fArmR','handR','uArmL','fArmL','handL','thighR','shinR','footR','thighL','shinL','footL'];
const rad=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>x*x*(3-2*x);
const frame=(t,y,angles,x=0)=>({t,x,y,angles});
export const ART_CLIPS=Object.freeze({
 idle:{name:'専用・待機',duration:2.4,loop:true,frames:[
  frame(0,0,{}),frame(.6,-1.4,{body:1,head:-1,waist:-1,uArmR:1,uArmL:-1}),
  frame(1.2,-3,{body:0,head:1,waist:1,uArmR:2,uArmL:-2}),
  frame(1.8,-1.4,{body:-1,head:1,waist:0,uArmR:1,uArmL:-1}),frame(2.4,0,{})]},
 run:{name:'専用・走行',duration:.68,loop:true,frames:[
  frame(0,-4,{body:3,head:-2,waist:-3,uArmR:22,fArmR:-32,handR:8,uArmL:-12,fArmL:24,handL:-5,thighR:-13,shinR:19,footR:-10,thighL:14,shinL:-32,footL:12}),
  frame(.085,-10,{body:2,head:-1,waist:1,uArmR:12,fArmR:-24,handR:4,uArmL:-6,fArmL:35,handL:-8,thighR:-7,shinR:8,footR:0,thighL:6,shinL:-19,footL:10}),
  frame(.17,-5,{body:0,head:0,waist:3,uArmR:0,fArmR:-28,uArmL:0,fArmL:28,thighR:5,shinR:-14,footR:6,thighL:-5,shinL:11,footL:-5}),
  frame(.255,-1,{body:-2,head:1,waist:0,uArmR:-6,fArmR:-35,handR:8,uArmL:12,fArmL:24,handL:-4,thighR:6,shinR:-19,footR:10,thighL:-7,shinL:8,footL:0}),
  frame(.34,-4,{body:-3,head:2,waist:3,uArmR:-12,fArmR:-24,handR:5,uArmL:22,fArmL:32,handL:-8,thighR:14,shinR:-32,footR:12,thighL:-13,shinL:19,footL:-10}),
  frame(.425,-10,{body:-2,head:1,waist:-1,uArmR:-6,fArmR:-35,handR:8,uArmL:12,fArmL:24,handL:-4,thighR:6,shinR:-19,footR:10,thighL:-7,shinL:8,footL:0}),
  frame(.51,-5,{body:0,head:0,waist:-3,uArmR:0,fArmR:-28,uArmL:0,fArmL:28,thighR:-5,shinR:11,footR:-5,thighL:5,shinL:-14,footL:6}),
  frame(.595,-1,{body:2,head:-1,waist:0,uArmR:12,fArmR:-24,handR:4,uArmL:-6,fArmL:35,handL:-8,thighR:-7,shinR:8,footR:0,thighL:6,shinL:-19,footL:10}),
  frame(.68,-4,{body:3,head:-2,waist:-3,uArmR:22,fArmR:-32,handR:8,uArmL:-12,fArmL:24,handL:-5,thighR:-13,shinR:19,footR:-10,thighL:14,shinL:-32,footL:12})]},
 guard:{name:'専用・ガード姿勢',duration:1.2,loop:true,frames:[
  frame(0,9,{body:5,head:-3,uArmR:25,fArmR:-73,handR:12,uArmL:-25,fArmL:73,handL:-12,thighR:8,shinR:-13,thighL:-8,shinL:13}),
  frame(.6,11,{body:6,head:-4,uArmR:26,fArmR:-75,handR:12,uArmL:-26,fArmL:75,handL:-12,thighR:9,shinR:-14,thighL:-9,shinL:14}),
  frame(1.2,9,{body:5,head:-3,uArmR:25,fArmR:-73,handR:12,uArmL:-25,fArmL:73,handL:-12,thighR:8,shinR:-13,thighL:-8,shinL:13})]}
});
export function sampleArtClip(clip,time){
 if(!clip||!Number.isFinite(time))throw Error('Invalid animation');
 const t=clip.loop?((time%clip.duration)+clip.duration)%clip.duration:clamp(time,0,clip.duration);
 const fs=clip.frames;let i=0;while(i<fs.length-2&&t>fs[i+1].t)i++;
 const a=fs[i],b=fs[i+1],u=smooth(clamp((t-a.t)/(b.t-a.t),0,1));
 const lerp=(x,y)=>x+(y-x)*u;
 return {x:lerp(a.x,b.x),y:lerp(a.y,b.y),angles:Object.fromEntries(ids.map(id=>[id,lerp(a.angles[id]||0,b.angles[id]||0)]))};
}
export function artworkTransforms(parts,pose,strength=1){
 strength=clamp(strength,0,1);const out={};
 for(const p of parts){
  const parent=out[p.parent];if(p.parent&&!parent)throw Error('Missing parent '+p.parent);
  const [x,y]=p.a,anchor=parent?applyArtMatrix(parent,x,y):{x:x+pose.x*strength,y:y+pose.y*strength};
  const theta=(parent?.angle||0)+(pose.angles[p.id]||0)*rad*strength;
  const c=Math.cos(theta),s=Math.sin(theta);
  out[p.id]={a:c,b:s,c:-s,d:c,e:anchor.x-c*x+s*y,f:anchor.y-s*x-c*y,angle:theta,scale:1};
 }
 return out;
}
export function applyArtMatrix(m,x,y){return {x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f}}
