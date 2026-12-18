// Shared limits for the editor, saved looks, and multiplayer. Offsets are in mm.
export const HAIR_AXES=[
 {key:'y',label:'上下',min:-40,max:40,base:0,unit:'mm',hint:'＋で上へ'},
 {key:'x',label:'左右',min:-20,max:20,base:0,unit:'mm',hint:'＋で正面から見て右へ'},
 {key:'z',label:'前後',min:-20,max:20,base:0,unit:'mm',hint:'＋で前へ'},
 {key:'size',label:'大きさ',min:80,max:120,base:100,unit:'%',hint:''},
];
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
 const fields=HAIR_AXES.map(axis=>{
  const row=make('label'),name=make('span',axis.label),display=make('output'),control=make('input');
  row.className='hair-adjust-row';control.type='range';control.min=axis.min;control.max=axis.max;control.step=1;
  control.setAttribute('aria-label',axis.label);control.title=axis.hint;row.append(name,control,display);
  return {axis,row,display,control};
 });
 const hint=make('small','＋で上・正面から見て右・手前へ。防具と一体の髪や、兜で隠れる髪は動きません。');
 const reset=make('button','選んだ部分だけ元に戻す');reset.type='button';
 host.append(selector,...fields.map(f=>f.row),hint,reset);
 function sync(){
  const value=read()?.[part.value];
  for(const {axis,display,control} of fields){
   const n=value?.[axis.key]??axis.base;
   control.value=n;display.value=(axis.base===0&&n>0?'+':'')+n+axis.unit;
   control.setAttribute('aria-valuetext',display.value);
  }
 }
 part.onchange=sync;
 for(const {axis,control} of fields)control.oninput=()=>{
  write(part.value,cleanHairAdjust({...read()?.[part.value],[axis.key]:Number(control.value)}));sync();
 };
 reset.onclick=()=>{write(part.value,undefined);sync()};
 sync();return {sync};
}
