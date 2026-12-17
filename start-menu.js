import {progress, savedHunter, saveHunter} from './progression.js?v=0.88.0';
import {APPEARANCE, NEW_HUNTER_SKIN, normalizeAppearance, readAppearance} from './lib/jsm/dokadon/appearance.js?v=0.88.0';
import {cameraText, readCamera, readGraphics, saveCamera, saveGraphics} from './game-settings.js?v=0.102.1';
import {runPadNav} from './pad-nav.js?v=0.102.1';
import {closeControls, controlsBox, openControls} from './controls.js?v=0.102.1';

const $=id=>document.getElementById(id);
const home='hunt3d.html?village&v=0.102.1';
let mode='continue', expectedSave=null, draft, display, revision=0, closeOnReturn='menu';
const notice=message=>{$('notice').textContent=message};
function panel(id){
 for(const k of ['menu','settings','setup'])$(k).hidden=k!==id;
 $(id+'-heading').focus({preventScroll:true});window.scrollTo(0,0);notice('');
}
function refreshMenu(){
 const saved=savedHunter(),name=progress().hunterName;
 $('save-label').textContent=!saved?'セーブデータはありません。':name?'猟師：'+name:'既存のセーブがあります。';
 $('new').disabled=false;$('continue').disabled=!saved;$('edit').hidden=!saved;
}
const hairFields=[['hair-pick','hair'],['hair-front','hairFront'],['hair-back','hairBack']];
const angles=['front','side','back'],angleLabels=['正面','横','後ろ'];let angle=0,showCloth=true;
function setAngle(next){
 angle=next;display?.angle(angles[angle]);
 $('rotate-view').textContent=angleLabels[angle];
 $('rotate-view').setAttribute('aria-label','プレビューを回転：'+angleLabels[angle]);
}
function chooseHair(){
 for(const [id,key] of hairFields){
  const list=APPEARANCE[key].map((item,i)=>({item,i})).filter(({item})=>!item.sex||item.sex===draft.sex);
  if(!list.some(({i})=>i===draft[key]))draft[key]=list[0].i;
  $(id).replaceChildren(...list.map(({item,i})=>new Option(item.name,i)));
  $(id).value=draft[key];
 }
}
function chooseFaces(){
 const list=APPEARANCE.face.map((f,i)=>({i,f})).filter(({f})=>!f.sex||f.sex===draft.sex);
 if(!list.some(({i})=>i===draft.face))draft.face=list[0].i;
 $('face-pick').replaceChildren(...list.map(({i,f})=>new Option(f.name,i)));
 $('face-pick').value=draft.face;
}
async function preview(){
 const tick=++revision;
 $('preview-status').textContent='3Dを読み込み中…';
 try{
  const module=await import('./hunter-preview.js?v=0.102.1');
  if(tick!==revision)return;
  display??=module.hunterPreview($('preview'));
  display.angle(angles[angle]);
  await display.update({...draft},{showCloth});
  if(tick===revision)$('preview-status').textContent='';
 }catch(e){if(tick===revision)$('preview-status').textContent='3Dプレビューを表示できません。名前と外見は選べます。';console.warn(e)}
}
function setup(next){
 mode=next;expectedSave=savedHunter();closeOnReturn=mode==='edit'?'settings':'menu';
 draft=mode==='new'?normalizeAppearance({skin:NEW_HUNTER_SKIN}):readAppearance();
 $('setup-heading').textContent=mode==='edit'?'猟師の外見・名前':'猟師を作る';
 $('hunter-name').value=mode==='new'?'':progress().hunterName;
 $('hunter-name').setCustomValidity('');
 $('body-type').value=draft.sex;
 chooseHair();
 $('hair-details').open=!!(draft.hairFront||draft.hairBack);setAngle(0);setCloth(true);
 chooseFaces();
 for(const [id,key] of [['hair-color','hairColor'],['skin-pick','skin']]){
  $(id).replaceChildren(...APPEARANCE[key].map((option,i)=>new Option(option.name,i)));
  $(id).value=draft[key];
 }
 $('overwrite').hidden=mode!=='new'||!expectedSave;
 $('replace-save').checked=false;$('replace-save').required=!$('overwrite').hidden;
 $('enter').textContent=mode==='edit'?'変更を保存':mode==='new'&&expectedSave?'上書きして猟火の里へ':'決定して猟火の里へ';
 panel('setup');preview();
}
$('new').onclick=()=>setup('new');
$('continue').onclick=()=>{if(progress().hunterName)location.href=home;else setup('continue')};
$('settings-open').onclick=()=>{refreshMenu();$('quality').value=readGraphics();$('camera').value=readCamera();$('camera-text').textContent=cameraText(readCamera());panel('settings')};
$('edit').onclick=()=>setup('edit');
$('keys').onclick=()=>openControls();
$('cancel').onclick=()=>{revision++;display?.cancel();refreshMenu();panel(closeOnReturn)};
document.querySelectorAll('[data-menu]').forEach(el=>el.onclick=()=>{refreshMenu();panel('menu')});
$('quality').onchange=()=>{try{saveGraphics($('quality').value);notice('画質設定を保存しました。')}catch{notice('画質設定を保存できませんでした。')}};
$('camera').oninput=()=>{const v=Number($('camera').value);$('camera-text').textContent=cameraText(v);try{saveCamera(v);notice('カメラの距離を保存しました。')}catch{notice('カメラの距離を保存できませんでした。')}};
$('body-type').onchange=()=>{draft.sex=$('body-type').value;chooseFaces();chooseHair();preview()};
$('face-pick').onchange=()=>{draft.face=Number($('face-pick').value);preview()};
for(const [id,key] of hairFields)$(id).onchange=()=>{
 draft[key]=Number($(id).value);
 if(key==='hair'){draft.hairFront=0;draft.hairBack=0;chooseHair();setAngle(0)}
 else setAngle(key==='hairBack'?2:0);
 preview();
};
function setCloth(next){
 showCloth=next;
 $('preview-cloth').setAttribute('aria-pressed',String(next));
 $('preview-cloth').textContent=next?'布防具あり':'布防具なし';
}
$('preview-cloth').onclick=()=>{setCloth(!showCloth);preview()};
for(const button of document.querySelectorAll('[data-pick]'))button.onclick=()=>{
 const select=$(button.dataset.pick),n=select.options.length;
 if(n<2)return;
 select.selectedIndex=(select.selectedIndex+Number(button.dataset.step)+n)%n;
 select.dispatchEvent(new Event('change',{bubbles:true}));
};
$('rotate-view').onclick=()=>setAngle((angle+1)%angles.length);
$('hair-color').onchange=()=>{draft.hairColor=Number($('hair-color').value);preview()};
$('skin-pick').onchange=()=>{draft.skin=Number($('skin-pick').value);preview()};
for(const which of ['face','full'])$(which+'-view').onclick=()=>{
 for(const key of ['face','full'])$(key+'-view').setAttribute('aria-pressed',String(key===which));
 display?.frame(which);
};
$('hunter-name').oninput=()=>$('hunter-name').setCustomValidity('');
$('hunter-form').onsubmit=async e=>{
 e.preventDefault();const name=$('hunter-name').value.trim();
 if(!name||Array.from(name).length>16||/[\p{Cc}\p{Cf}]/u.test(name)){
  $('hunter-name').setCustomValidity('猟師の名前は1〜16文字で入力してください。');$('hunter-name').reportValidity();return;
 }
 $('enter').disabled=true;notice('');
 try{
  await saveHunter({name,look:draft,newGame:mode==='new',expectedSave,confirmed:$('replace-save').checked});
  if(mode==='edit'){revision++;display?.cancel();refreshMenu();panel('settings');notice('名前と外見を保存しました。')}
  else location.href=home;
 }catch(e){notice(e.message||'保存できませんでした。')}finally{$('enter').disabled=false}
};
refreshMenu();
runPadNav({
 first:()=>!$('menu').hidden?$($('continue').disabled?'new':'continue'):$($('setup').hidden?'quality':'hunter-name'),
 root:()=>controlsBox()||document.body,
 back(){if(controlsBox())closeControls();else if(!$('setup').hidden)$('cancel').click();else if(!$('settings').hidden)$('settings').querySelector('[data-menu]').click();else location.href='index.html'},
 tab:by=>{if(!controlsBox()&&!$('setup').hidden)setAngle((angle+by+angles.length)%angles.length)}});
