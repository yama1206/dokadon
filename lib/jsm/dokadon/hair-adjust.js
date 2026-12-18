// Shared limits for the editor, saved looks, and multiplayer. Offsets are in mm.
export const HAIR_AXES=[
 {key:'y',label:'上下',min:-40,max:40,base:0,unit:'mm',hint:'＋で上へ'},
 {key:'x',label:'左右',min:-20,max:20,base:0,unit:'mm',hint:'＋で正面から見て右へ'},
 {key:'z',label:'前後',min:-20,max:20,base:0,unit:'mm',hint:'＋で前へ'},
 {key:'size',label:'大きさ',min:80,max:120,base:100,unit:'%',hint:''},
];
export const HAIR_DEFAULTS=Object.freeze({hairHeight:-40,hairWidth:85,hairVertical:100});
const HEIGHT={key:'hairHeight',label:'髪全体の高さ',min:-40,max:40,base:HAIR_DEFAULTS.hairHeight,relative:true,unit:'mm',hint:'生え際と頭頂も一緒に上下'};
export const WHOLE_HAIR=[
 HEIGHT,
 {key:'hairWidth',label:'髪全体の横幅',min:80,max:120,base:HAIR_DEFAULTS.hairWidth,relative:true,unit:'%',hint:'左右のボリュームだけ変更'},
 {key:'hairVertical',label:'髪全体の縦幅',min:80,max:120,base:HAIR_DEFAULTS.hairVertical,unit:'%',hint:'上下のボリュームだけ変更'},
];
export function cleanWholeHair(key,n){
 const axis=WHOLE_HAIR.find(a=>a.key===key);
 if(!axis||!Number.isFinite(n))return;
 // A stored value is absolute, even if it matches today's default.
 return Math.min(axis.max,Math.max(axis.min,Math.round(n)));
}
export const HAIR_PARTS=['hairFrontAdjust','hairBackAdjust'];
export function cleanHairAdjust(value){
 if(!value||typeof value!=='object')return;
 const clean={};
 for(const {key,min,max,base} of HAIR_AXES){
  const n=value[key];
  if(Number.isFinite(n)){
   const v=Math.min(max,Math.max(min,Math.round(n)));
   if(v!==base)clean[key]=v;
  }
 }
 return Object.keys(clean).length?clean:undefined;
}

// Both screens use the same controls and report the draft before queuing a 3D refresh.
export function hairAdjustEditor(host,read,write){
 const make=(tag,label)=>{const el=document.createElement(tag);if(label)el.textContent=label;return el};
 const part=make('select'),selector=make('label','調整する部分');
 for(const [i,key] of HAIR_PARTS.entries())part.add(new Option(i?'後ろ髪':'前髪',key));
 selector.append(part);
 const field=axis=>{
  const row=make('label'),name=make('span',axis.label),display=make('output'),control=make('input');
  const origin=axis.relative?axis.base:0;
  row.className='hair-adjust-row';control.type='range';control.min=axis.min-origin;control.max=axis.max-origin;control.step=1;
  control.setAttribute('aria-label',axis.label);control.title=axis.hint;row.append(name,control,display);
  return {axis,origin,row,display,control};
 };
 const whole=WHOLE_HAIR.map(axis=>{const f=field(axis);f.row.classList.add('hair-height-row');return f});
 const fields=HAIR_AXES.map(field);
 const heightHint=make('small','高さと横幅は標準からの差です（0が標準）。縦幅は100%が標準です。兜の内側では一部の動きが抑えられます。');
 const resetHeight=make('button','高さを標準に戻す');resetHeight.type='button';
 const hint=make('small','前髪・後ろ髪は毛先寄りを調整します。＋で上・正面から見て右・手前へ。');
 const reset=make('button','選んだ部分だけ元に戻す');reset.type='button';
 const resetSize=make('button','横幅・縦幅を標準に戻す');resetSize.type='button';
 const wholeReset=make('div');wholeReset.className='hair-whole-reset';wholeReset.append(resetHeight,resetSize);
 host.append(...whole.map(f=>f.row),heightHint,wholeReset,selector,...fields.map(f=>f.row),hint,reset);
 const show=({axis,origin,display,control},value)=>{
  const n=value-origin;
  control.value=n;display.value=((axis.relative||axis.unit==='mm')&&n>0?'+':'')+n+axis.unit;
  control.setAttribute('aria-valuetext',display.value);
 };
 function sync(){
  const value=read()?.[part.value];
  for(const f of whole)show(f,read()?.[f.axis.key]??f.axis.base);
  for(const f of fields)show(f,value?.[f.axis.key]??f.axis.base);
 }
 for(const {axis,origin,control} of whole)control.oninput=()=>{write(axis.key,cleanWholeHair(axis.key,Number(control.value)+origin));sync()};
 resetHeight.onclick=()=>{write(HEIGHT.key,undefined);sync()};
 resetSize.onclick=()=>{for(const axis of WHOLE_HAIR.slice(1))write(axis.key,undefined);sync()};
 part.onchange=sync;
 for(const {axis,control} of fields)control.oninput=()=>{
  write(part.value,cleanHairAdjust({...read()?.[part.value],[axis.key]:Number(control.value)}));sync();
 };
 reset.onclick=()=>{write(part.value,undefined);sync()};
 sync();return {sync};
}
