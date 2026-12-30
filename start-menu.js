import {faceAdjustEditor} from './lib/jsm/kajutou/face-adjust.js?v=face-edit-1';
import {hairAdjustEditor} from './lib/jsm/kajutou/hair-adjust.js?v=0.119.11';
import {progress, savedHunter, saveHunter} from './progression.js?v=0.169.0';
import {APPEARANCE, NEW_HUNTER_SKIN, normalizeAppearance, readAppearance, hairColorHex, parseHairColor, recommendedHairColor} from './lib/jsm/kajutou/appearance.js?v=0.122.0';
import {cameraText, readCamera, readForecast, readGraphics, readHitArea, saveCamera, saveForecast, saveGraphics, saveHitArea} from './game-settings.js?v=0.169.0';
import {menuSounds, song, startAudio, volumeInputs} from './sound.js?v=0.169.0';
import {playURL, runPadNav} from './pad-nav.js?v=0.169.0';
import {backupSave, importSave, openFile, receiveSave, restoreBackup, saveFile, sendSave, summary} from './save-transfer.js?v=0.169.0';
import {closeCloud, cloudBox, cloudInfo, connectCloud, disconnectCloud, startCloud, syncCloud} from './cloud-save.js?v=0.169.0';
import {closeControls, controlsBox, openControls} from './controls.js?v=0.169.0';

const $=id=>document.getElementById(id);
const home='hunt3d.html?village&v=0.169.0';
startAudio();menuSounds();song('sakuya');volumeInputs($('settings'));
let mode='continue', expectedSave=null, draft, display, revision=0, closeOnReturn='menu';
const notice=message=>{$('notice').textContent=message};
function panel(id){
 for(const k of ['menu','settings','transfer','setup'])$(k).hidden=k!==id;
 $(id+'-heading').focus({preventScroll:true});window.scrollTo(0,0);notice('');
}
function refreshMenu(){
 const saved=savedHunter(),name=progress().hunterName;
 $('save-label').textContent=!saved?'セーブデータはありません。':name?'狩人：'+name:'既存のセーブがあります。';
 $('new').disabled=false;$('continue').disabled=!saved;$('edit').hidden=!saved;
}
const hairFields=[['hair-pick','hair']];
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
function paletteView(){
 const hex=hairColorHex(draft),rec=recommendedHairColor(draft.hair);
 $('hair-custom').value=hex;$('hair-hex').value=hex;
 const list=$('hair-color'),custom=list.querySelector('option[value="-1"]');
 if(draft.hairColorRgb!==undefined){if(!custom)list.add(new Option('自由色',-1));list.value=-1;}
 else{custom?.remove();list.value=draft.hairColor;}
 $('hair-recommend').disabled=rec<0;
 $('hair-recommend').textContent=rec<0?'髪型に合う色':APPEARANCE.hairColor[rec].name+'にする';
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
  const module=await import('./hunter-preview.js?v=0.169.0');
  if(tick!==revision)return;
  display??=module.hunterPreview($('preview'));
  display.angle(angles[angle]);
  await display.update({...draft},{showCloth});
  if(tick===revision)$('preview-status').textContent='';
 }catch(e){if(tick===revision)$('preview-status').textContent='3Dプレビューを表示できません。名前と外見は選べます。';console.warn(e)}
}
let hairRefresh;
const hairEditor=hairAdjustEditor($('hair-adjust-body'),()=>draft,(key,value)=>{
 if(!draft)return;
 if(value!==undefined)draft[key]=value;else delete draft[key];
 clearTimeout(hairRefresh);hairRefresh=setTimeout(()=>{if(!$('setup').hidden)preview()},75);
});
const faceEditor=faceAdjustEditor($('face-adjust-body'),()=>draft,(key,value)=>{
 if(!draft)return;
 if(value!==undefined)draft[key]=value;else delete draft[key];
 clearTimeout(hairRefresh);hairRefresh=setTimeout(()=>{if(!$('setup').hidden)preview()},100);
});
function setup(next){
 clearTimeout(hairRefresh);
 mode=next;expectedSave=savedHunter();closeOnReturn=mode==='edit'?'settings':'menu';
 draft=mode==='new'?normalizeAppearance({skin:NEW_HUNTER_SKIN}):readAppearance();
 $('setup-heading').textContent=mode==='edit'?'狩人の外見・名前':'狩人を作る';
 $('hunter-name').value=mode==='new'?'':progress().hunterName;
 $('hunter-name').setCustomValidity('');
 $('body-type').value=draft.sex;
 chooseHair();
 faceEditor.sync();$('face-adjust').open=!!draft.faceAdjust;
 hairEditor.sync();$('hair-adjust').open=[draft.hairHeight,draft.hairWidth,draft.hairVertical,draft.hairFrontAdjust,draft.hairBackAdjust].some(v=>v!==undefined);
 setAngle(0);setCloth(true);
 chooseFaces();
 for(const [id,key] of [['hair-color','hairColor'],['skin-pick','skin']]){
  $(id).replaceChildren(...APPEARANCE[key].map((option,i)=>new Option(option.name,i)));
  $(id).value=draft[key];
 }
 paletteView();
 $('overwrite').hidden=mode!=='new'||!expectedSave;
 $('replace-save').checked=false;$('replace-save').required=!$('overwrite').hidden;
 $('enter').textContent=mode==='edit'?'変更を保存':mode==='new'&&expectedSave?'上書きして猟火の里へ':'決定して猟火の里へ';
 panel('setup');preview();
}
$('new').onclick=()=>setup('new');
$('continue').onclick=async()=>{
 // ほかの端末で進んだ分を、先に読みこむ（つながらない時は待たない）
 if(cloudInfo()){$('continue').disabled=true;notice('クラウドを確かめています…');await Promise.race([cloudReady,new Promise(r=>setTimeout(r,5000))]);$('continue').disabled=false;notice('');if(cloudBox())return}
 if(progress().hunterName)location.href=playURL(home);else setup('continue')};
$('settings-open').onclick=()=>{refreshMenu();$('hit-area').checked=readHitArea();$('forecast').checked=readForecast();$('quality').value=readGraphics();$('camera').value=readCamera();$('camera-text').textContent=cameraText(readCamera());panel('settings')};
$('edit').onclick=()=>setup('edit');
$('keys').onclick=()=>openControls();
// ---------- セーブデータの引き継ぎ ----------
let sending=null,turn=0;
function stopSending(){turn++;sending?.stop();sending=null;$('sending').hidden=true;$('send-code').hidden=false;$('send-code').disabled=false}
function openTransfer(message=''){
 stopSending();const has=!!savedHunter();$('send-code').disabled=$('send-file').disabled=!has;
 $('restore').hidden=!backupSave();drawCloud();$('transfer-main').hidden=false;$('transfer-check').hidden=true;panel('transfer');
 notice(message||(has?'':'この端末にはまだセーブがありません。受け取ることはできます。'));
}
function drawCloud(){
 const c=cloudInfo();$('cloud-off').hidden=!!c;$('cloud-linked').hidden=!c;if(!$('cloud-name').value)$('cloud-name').value=progress().hunterName;
 if(c)$('cloud-state').textContent=`クラウド保存：つながっています（名前：${c.name}）\n最後に合わせた時：${c.at?new Date(c.at).toLocaleString('ja-JP'):'まだ'}`+(c.status?'\n'+c.status:'');
}
const tried=run=>async()=>{try{await run()}catch(e){notice(e?.message||'うまくいきませんでした。')}};
function check(got){
 const mine=savedHunter();$('check-text').textContent='【届いたセーブ】\n'+summary(got.save,got.at)+(mine?'\n\n【今この端末にあるセーブ】\n'+summary(progress())+'\n\n今のセーブと入れかわります。1つ前のセーブとして残るので、あとで戻せます。':'');
 $('transfer-main').hidden=true;$('transfer-check').hidden=false;notice('');$('check-no').focus();
 $('check-yes').onclick=tried(async()=>{await importSave(got);refreshMenu();openTransfer('引き継ぎました。「続きから」で遊べます。')});
}
$('transfer-open').onclick=()=>openTransfer();
$('cloud-on').onclick=tried(async()=>{
 $('cloud-on').disabled=true;notice('クラウドを確かめています…');
 try{await connectCloud($('cloud-name').value,$('cloud-pass').value);if(!cloudInfo())notice('')}finally{$('cloud-on').disabled=false}
});
$('cloud-now').onclick=tried(async()=>{notice('合わせています…');const r=await syncCloud();drawCloud();notice({same:'もう同じセーブになっています。',sent:'クラウドに保存しました。',got:'クラウドのセーブを読みこみました。'}[r]||'')});
$('cloud-stop').onclick=()=>{disconnectCloud();openTransfer('この端末のクラウド保存をやめました。クラウドとこの端末のセーブは、どちらも残っています。')};
$('transfer-back').onclick=()=>{stopSending();refreshMenu();panel('settings')};
$('check-no').onclick=()=>openTransfer('引き継ぎをやめました。セーブは変わっていません。');
$('send-stop').onclick=()=>openTransfer();
$('send-code').onclick=tried(async()=>{
 stopSending();const my=turn;$('send-code').disabled=true;notice('番号を用意しています…');
 try{
  const job=await sendSave();if(my!==turn){job.done.catch(()=>{});job.stop();return}
  sending=job;$('send-number').textContent=job.code.slice(0,4)+' '+job.code.slice(4);$('send-code').hidden=true;$('sending').hidden=false;$('send-stop').focus();notice('');
  await job.done;if(my===turn)openTransfer('送れました。もう1台の画面で確認してください。');
 }catch(e){if(my===turn){stopSending();throw e}}
});
$('receive-code').onclick=tried(async()=>{
 const code=$('receive-number').value.normalize('NFKC').replace(/[\s-]/g,'');stopSending();const my=turn;$('receive-code').disabled=true;notice('つないでいます…');
 try{const got=await receiveSave(code);if(my===turn&&!$('transfer').hidden){$('receive-number').value='';check(got)}}
 catch(e){if(my===turn)throw e}finally{$('receive-code').disabled=false}
});
$('send-file').onclick=tried(async()=>{if(await saveFile())notice('セーブデータをファイルにしました。もう1台へ送って、読みこんでください。')});
$('receive-file').onclick=()=>$('file').click();
$('file').onchange=tried(async()=>{const file=$('file').files[0];$('file').value='';if(file)check(await openFile(file))});
$('restore').onclick=()=>{
 const b=backupSave();if(!b)return;let old={};try{old=JSON.parse(b.save)}catch{}
 $('check-text').textContent='【引き継ぐ前のセーブ】\n'+summary({hunterName:old.hunterName,money:old.money??300,cleared:old.cleared||{}})+'\n\n【今のセーブ】\n'+summary(progress())+'\n\n入れかえます。今のセーブも、1つ前として残ります。';
 $('transfer-main').hidden=true;$('transfer-check').hidden=false;notice('');$('check-no').focus();
 $('check-yes').onclick=tried(async()=>{await restoreBackup();refreshMenu();openTransfer('前のセーブに戻しました。')});
};
$('cancel').onclick=()=>{revision++;display?.cancel();refreshMenu();panel(closeOnReturn)};
document.querySelectorAll('[data-menu]').forEach(el=>el.onclick=()=>{refreshMenu();panel('menu')});
$('quality').onchange=()=>{try{saveGraphics($('quality').value);notice('画質設定を保存しました。')}catch{notice('画質設定を保存できませんでした。')}};
$('camera').oninput=()=>{const v=Number($('camera').value);$('camera-text').textContent=cameraText(v);try{saveCamera(v);notice('カメラの距離を保存しました。')}catch{notice('カメラの距離を保存できませんでした。')}};
$('forecast').onchange=()=>{const on=$('forecast').checked;try{saveForecast(on);notice(on?'敵の攻撃の予告を見せます。':'敵の攻撃の予告を消しました。')}catch{notice('設定を保存できませんでした。')}};
$('hit-area').onchange=()=>{const on=$('hit-area').checked;try{saveHitArea(on);notice(on?'攻撃が当たる範囲を色で見せます。':'攻撃が当たる範囲の色を消しました。')}catch{notice('設定を保存できませんでした。')}};
$('body-type').onchange=()=>{draft.sex=$('body-type').value;chooseFaces();chooseHair();paletteView();preview()};
$('face-pick').onchange=()=>{draft.face=Number($('face-pick').value);preview()};
for(const [id,key] of hairFields)$(id).onchange=()=>{
 draft[key]=Number($(id).value);
 draft.hairFront=0;draft.hairBack=0;chooseHair();paletteView();setAngle(0);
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
function setPresetColor(i){
 if(!APPEARANCE.hairColor[i])return;
 delete draft.hairColorRgb;draft.hairColor=i;$('hair-color').value=i;paletteView();preview();
}
function setCustomColor(raw){
 const rgb=parseHairColor(raw);
 if(rgb===null){paletteView();return;}
 draft.hairColorRgb=rgb;paletteView();preview();
}
$('hair-color').onchange=()=>setPresetColor(Number($('hair-color').value));
$('hair-custom').onchange=()=>setCustomColor($('hair-custom').value);
$('hair-hex').onchange=()=>setCustomColor($('hair-hex').value);
$('hair-hex').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('hair-hex').blur();}};
$('hair-recommend').onclick=()=>{const rec=recommendedHairColor(draft.hair);if(rec>=0)setPresetColor(rec);};
$('skin-pick').onchange=()=>{draft.skin=Number($('skin-pick').value);preview()};
for(const which of ['face','full'])$(which+'-view').onclick=()=>{
 for(const key of ['face','full'])$(key+'-view').setAttribute('aria-pressed',String(key===which));
 display?.frame(which);
};
$('hunter-name').oninput=()=>$('hunter-name').setCustomValidity('');
$('hunter-form').onsubmit=async e=>{
 e.preventDefault();const name=$('hunter-name').value.trim();
 if(!name||Array.from(name).length>16||/[\p{Cc}\p{Cf}]/u.test(name)){
  $('hunter-name').setCustomValidity('狩人の名前は1〜16文字で入力してください。');$('hunter-name').reportValidity();return;
 }
 $('enter').disabled=true;notice('');
 try{
  await saveHunter({name,look:draft,newGame:mode==='new',expectedSave,confirmed:$('replace-save').checked});
  if(mode==='edit'){revision++;display?.cancel();refreshMenu();panel('settings');notice('名前と外見を保存しました。')}
  else location.href=playURL(home);
 }catch(e){notice(e.message||'保存できませんでした。')}finally{$('enter').disabled=false}
};
refreshMenu();
const cloudReady=startCloud({ask:()=>true,auto:()=>!$('menu').hidden||!$('transfer').hidden,applied(){
 $('cloud-pass').value='';refreshMenu();if(!$('transfer').hidden)openTransfer('クラウドとつながりました。');else if(!$('menu').hidden)notice('クラウドのセーブを読みこみました。')}});
runPadNav({
 first:()=>!$('menu').hidden?$($('continue').disabled?'new':'continue'):$(!$('setup').hidden?'hunter-name':!$('transfer').hidden?($('transfer-main').hidden?'check-no':cloudInfo()?'cloud-now':'cloud-name'):'quality'),
 root:()=>cloudBox()||controlsBox()||document.body,
 back(){if(cloudBox())closeCloud();else if(controlsBox())closeControls();else if(!$('setup').hidden)$('cancel').click();else if(!$('transfer').hidden)$($('transfer-check').hidden?'transfer-back':'check-no').click();else if(!$('settings').hidden)$('settings').querySelector('[data-menu]').click();else location.href='index.html'},
 tab:by=>{if(!cloudBox()&&!controlsBox()&&!$('setup').hidden)setAngle((angle+by+angles.length)%angles.length)}});
