// Cosmetic offsets relative to the selected portrait. No change to equipment or rig.
export const FACE_GROUPS=[
 ['輪郭・立体感',[
  ['width','顔の横幅',-12,12,'%'],['length','顔の縦幅',-10,10,'%'],
  ['jaw','あごの幅',-15,15,'%'],['chin','あご先の高さ',-5,5,'mm'],
  ['cheek','頬のふくらみ',-4,4,'mm']]],
 ['目・眉',[
  ['eyeHeight','目の高さ',-7,7,'mm'],['eyeSpacing','目の間隔',-6,6,'mm'],
  ['eyeWidth','目の横幅',-15,15,'%'],['eyeSize','目の縦幅',-15,15,'%'],
  ['eyeTilt','目尻の角度',-8,8,'°'],['browHeight','眉の高さ',-5,5,'mm']]],
 ['鼻',[
  ['noseHeight','鼻の高さ（位置）',-6,6,'mm'],['noseWidth','鼻の横幅',-20,20,'%'],
  ['noseDepth','鼻の出っ張り',-3,3,'mm']]],
 ['口',[
  ['mouthHeight','口の高さ',-6,6,'mm'],['mouthWidth','口の横幅',-20,20,'%'],
  ['mouthSize','口の縦幅',-15,15,'%']]]
];
export function cleanFaceAdjust(raw){
 if(!raw||typeof raw!=='object')return;
 const out={};
 for(const [,fields] of FACE_GROUPS)for(const [key,,min,max] of fields){
  if(!Number.isFinite(raw[key]))continue;
  const n=Math.max(min,Math.min(max,Math.round(raw[key])));
  if(n)out[key]=n;
 }
 return Object.keys(out).length?out:undefined;
}
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const weight=(x,y,cx,cy,rx,ry)=>1-smooth(Math.hypot((x-cx)/rx,(y-cy)/ry));
const n=(a,k)=>a?.[k]||0;
// Inverse texture map: keep the painted eyes, scars and skin, moving local areas
// continuously instead of cutting rectangular feature patches out of the portrait.
export function faceUV(x,y,iris,a,shape={nose:.54,mouth:.25,span:.12}){
 if(!a)return [.5+x/2,1-(2.1-y)/2.2];
 let dx=0,dy=0;
 for(const [cx,cy] of iris||[[-.365,1],[.365,1]]){
  const side=Math.sign(cx)||1,xx=x-cx,yy=y-cy;
  const eye=weight(x,y,cx,cy,.37,.33);
  const angle=n(a,'eyeTilt')*Math.PI/180*side;
  dx+=eye*(-side*n(a,'eyeSpacing')/100-xx*n(a,'eyeWidth')/100+yy*angle);
  dy+=eye*(-n(a,'eyeHeight')/100-yy*n(a,'eyeSize')/100-xx*angle);
  const brow=weight(x,y,cx,cy+.26,.35,.20);
  dy-=brow*n(a,'browHeight')/100;
 }
 const nose=weight(x,y,0,shape.nose,.32,.26);
 dx-=nose*x*n(a,'noseWidth')/100;dy-=nose*n(a,'noseHeight')/100;
 const mouth=weight(x,y,0,shape.mouth,shape.span+.26,.24);
 dx-=mouth*x*n(a,'mouthWidth')/100;
 dy-=mouth*(n(a,'mouthHeight')/100+(y-shape.mouth)*n(a,'mouthSize')/100);
 return [Math.max(0,Math.min(1,.5+(x+dx)/2)),Math.max(0,Math.min(1,1-(2.1-y-dy)/2.2))];
}
export function faceAdjustEditor(host,read,write){
 const make=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e};
 const fields=[];
 host.append(make('small','0が選んだ顔の標準。正面と横から確認しながら微調整できます。'));
 for(const [title,group] of FACE_GROUPS){
  const section=make('details'),summary=make('summary',title);
  section.append(summary);host.append(section);
  for(const [key,label,min,max,unit] of group){
   const row=make('label'),name=make('span',label),control=make('input'),display=make('output');
   row.className='hair-adjust-row';control.type='range';control.min=min;control.max=max;control.step=1;
   control.setAttribute('aria-label',label);row.append(name,control,display);section.append(row);
   const f={key,control,display,unit};fields.push(f);
   control.oninput=()=>{write('faceAdjust',cleanFaceAdjust({...read()?.faceAdjust,[key]:Number(control.value)}));sync()};
  }
  const reset=make('button',title+'を標準に戻す');reset.type='button';section.append(reset);
  reset.onclick=()=>{const next={...read()?.faceAdjust};for(const [key] of group)delete next[key];write('faceAdjust',cleanFaceAdjust(next));sync()};
 }
 const reset=make('button','顔の調整をすべて標準に戻す');reset.type='button';host.append(reset);
 reset.onclick=()=>{write('faceAdjust',undefined);sync()};
 function sync(){for(const {key,control,display,unit} of fields){
  const value=read()?.faceAdjust?.[key]||0;control.value=value;display.value=(value>0?'+':'')+value+unit;control.setAttribute('aria-valuetext',display.value);
 }}
 sync();return {sync};
}
