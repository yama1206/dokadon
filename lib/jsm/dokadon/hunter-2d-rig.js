// Visual-only bridge from the existing hunter rig to screen-space 2D parts.
// No mutation of the simulation, motion state, equipment, or hit detection.
export const PART_SEGMENTS=Object.freeze({
  head:{from:'head',to:'headTip',slot:'head'},
  body:{from:'chest',to:'hips',slot:'body'},
  waist:{from:'hips',to:'waistTip',slot:'waist'},
  uArmL:{from:'uArmL',to:'fArmL',slot:'arm'},
  fArmL:{from:'fArmL',to:'handL',slot:'arm'},
  handL:{from:'handL',to:'handTipL',slot:'arm'},
  uArmR:{from:'uArmR',to:'fArmR',slot:'arm'},
  fArmR:{from:'fArmR',to:'handR',slot:'arm'},
  handR:{from:'handR',to:'handTipR',slot:'arm'},
  thighL:{from:'thighL',to:'shinL',slot:'leg'},
  shinL:{from:'shinL',to:'footL',slot:'leg'},
  footL:{from:'footL',to:'toeL',slot:'leg'},
  thighR:{from:'thighR',to:'shinR',slot:'leg'},
  shinR:{from:'shinR',to:'footR',slot:'leg'},
  footR:{from:'footR',to:'toeR',slot:'leg'}
});
const ENDPOINTS={
  headTip:['head',0,.24,0],waistTip:['hips',0,-.23,0],
  handTipL:['handL',0,-.16,0],handTipR:['handR',0,-.16,0],
  toeL:['footL',0,-.08,.15],toeR:['footR',0,-.08,.15]
};
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
export function ndcToPixel(p,width,height){
  if(!finitePoint(p)||!(width>0&&height>0))return null;
  return {x:(p.x+1)*width*.5,y:(1-p.y)*height*.5,depth:p.z};
}
export function segmentPose(a,b){
  if(!a||!b)return null;
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  if(!Number.isFinite(len)||len<.001)return null;
  return {x:a.x,y:a.y,length:len,angle:Math.atan2(dy,dx),depth:(a.depth+b.depth)*.5};
}
// Source anchors are in image pixels. Target anchors are projected joint pixels.
// Constrain foreshortening to avoid inflating near-edge-on art.
export function partTransform(sourceA,sourceB,targetA,targetB,{minScale=.15,maxScale=3}={}){
  const a=segmentPose({...sourceA,depth:0},{...sourceB,depth:0}),b=segmentPose(targetA,targetB);
  if(!a||!b||!(minScale>0&&maxScale>=minScale))return null;
  const scale=Math.max(minScale,Math.min(maxScale,b.length/a.length)),angle=b.angle-a.angle;
  const c=Math.cos(angle)*scale,s=Math.sin(angle)*scale;
  return {a:c,b:s,c:-s,d:c,e:b.x-c*a.x+s*a.y,f:b.y-s*a.x-c*a.y,depth:b.depth,scale,angle};
}
// Stable far-to-near ordering; authored order resolves near-depth ties.
export function sortParts(parts,depthStep=.0005){
  if(!(depthStep>0))throw Error('Invalid depth step');
  return parts.slice().sort((a,b)=>Math.round(b.depth/depthStep)-Math.round(a.depth/depthStep)||(a.order??0)-(b.order??0)||a.id.localeCompare(b.id));
}
export function createRigProjector(T){
  const p=new T.Vector3(),view=new T.Vector3();
  return function projectRig(hunter,camera,width,height){
    if(!hunter?.o||!hunter.J||!(width>0&&height>0))return null;
    hunter.o.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    const points={};
    function sample(name,bone,offset){
      if(!bone)return;
      if(offset)bone.localToWorld(p.set(...offset));else bone.getWorldPosition(p);
      view.copy(p).applyMatrix4(camera.matrixWorldInverse);
      if(view.z>=-Math.max(.0001,camera.near||0))return;
      p.project(camera);
      const point=ndcToPixel(p,width,height);if(point)points[name]=point;
    }
    for(const [name,bone] of Object.entries(hunter.J))sample(name,bone);
    for(const [name,[bone,...offset]] of Object.entries(ENDPOINTS))sample(name,hunter.J[bone],offset);
    sample('ground',hunter.o,[0,0,0]);
    const parts=[];
    for(const [id,spec] of Object.entries(PART_SEGMENTS)){
      const pose=segmentPose(points[spec.from],points[spec.to]);
      if(pose)parts.push({id,...spec,...pose});
    }
    return {points,parts:sortParts(parts)};
  };
}
export function createRigDebugOverlay(T,hunter,referenceCanvas){
  const canvas=document.createElement('canvas');
  canvas.id='hunter2d-rig-debug';canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'fixed',pointerEvents:'none',zIndex:'1'});
  referenceCanvas.insertAdjacentElement('afterend',canvas);
  const ctx=canvas.getContext('2d'),project=createRigProjector(T);
  function draw(camera){
    const rect=referenceCanvas.getBoundingClientRect(),w=rect.width,h=rect.height;
    if(!w||!h||!ctx)return;
    const dpr=Math.min(1.5,globalThis.devicePixelRatio||1);
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
    canvas.style.left=rect.left+'px';canvas.style.top=rect.top+'px';canvas.style.width=w+'px';canvas.style.height=h+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const frame=project(hunter,camera,w,h);if(!frame)return;
    const {points,parts}=frame;
    ctx.lineWidth=2.5;ctx.lineCap='round';
    for(const part of parts){
      const a=points[part.from],b=points[part.to];
      ctx.strokeStyle=part.id.endsWith('L')?'#5ef5ff':part.id.endsWith('R')?'#ffad56':'#f7e7b4';
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(a.x,a.y,3,0,Math.PI*2);ctx.fill();
    }
    if(points.ground){const {x,y}=points.ground;ctx.strokeStyle='#8cff93';ctx.beginPath();ctx.ellipse(x,y,12,4,0,0,Math.PI*2);ctx.stroke()}
    ctx.fillStyle='#151923dd';ctx.fillRect(8,Math.max(8,h-92),190,48);
    ctx.fillStyle='#fff';ctx.font='12px sans-serif';ctx.fillText('2.5D 関節投影・試験表示',16,Math.max(8,h-92)+17);ctx.fillText('左：水色　右：橙　足元：緑',16,Math.max(8,h-92)+34);
  }
  return {draw,dispose(){canvas.remove()}};
}
