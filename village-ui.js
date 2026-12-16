// ===== 村の画面（話しかける表示・ギルド／鍛冶屋／よろず屋の窓） =====
import {STAGES, MOB_QUESTS, stageOpen, stageCleared, testMode, toggleTestMode, materialText, bosses, progress, shopItems, buyItem, huntRewardMoney, moveItem, ownedEquipment, armorSlots, armorRecipe, weaponTypes, practiceWeapon, starterWeapon, currentWeapon, equipWeapon} from './progression.js';

const BOSS_NAME={meadow_bull:'草原の暴角獣',boar:'轟牙の大猪',rhino:'草原の鎧犀',wolf:'古狼',stag_beetle:'古森の大顎クワガタ',forest_rabbit:'古森の跳ね兎',giant_frog:'毒ガエル',swamp_croc:'沼喰いワニ',mushroom:'沼冠の菌王',turtle:'水瀑の大亀',thunderEel:'雷鳴の大鯰',aquarios:'蒼海竜アクアリオス'};
const QUESTS=STAGES.map(st=>[`ステージ${st.n} · ${st.name}`,st.bosses.map(id=>[id,bosses[id]?.name||BOSS_NAME[id]||id]),st]);

const css=`
#vprompt{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 120px);transform:translateX(-50%);display:none;align-items:center;gap:10px;padding:9px 18px;background:linear-gradient(#2c1a10e8,#160c08f0);border:2px solid #c89a50;border-radius:8px;color:#f6e2b0;font:17px "Hiragino Mincho ProN","Yu Mincho",serif;white-space:nowrap;pointer-events:none;box-shadow:0 4px 16px #0008}
#vprompt b{display:inline-grid;place-items:center;min-width:30px;height:30px;padding:0 6px;border-radius:15px;background:#f0d8a0;color:#2a1a10;font:bold 15px sans-serif}
#vprompt small{color:#d8b880;font-size:13px}
#vtoast{position:fixed;left:50%;top:22%;transform:translateX(-50%);padding:10px 20px;background:#1a0f08e0;border:1px solid #b08840;border-radius:6px;color:#f6e2b0;font:16px serif;opacity:0;transition:opacity .4s;pointer-events:none}
#vpanel{position:fixed;inset:0;display:none;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));background:radial-gradient(ellipse at center,#0006,#000b);z-index:6}
#vpanel .vp{box-sizing:border-box;width:min(640px,100%);max-height:100%;display:flex;flex-direction:column;gap:10px;padding:16px;color:#f0d8a0;background:linear-gradient(#2c1a10f4,#140b08f8);border:2px solid #b08848;border-radius:10px;box-shadow:0 14px 40px #000a;font-family:"Hiragino Mincho ProN","Yu Mincho",serif}
#vpanel h2{margin:0;padding-bottom:8px;border-bottom:1px solid #8a6438;color:#ffe7ad;font-size:22px;letter-spacing:.12em;display:flex;justify-content:space-between;align-items:baseline;gap:10px}
#vpanel h2 small{font-size:14px;color:#e8c890;letter-spacing:0}
#vpanel .vbody{min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;gap:8px;padding-right:4px;scrollbar-width:thin;scrollbar-color:#a77e46 transparent}
#vpanel h3{margin:6px 0 0;color:#d7b87c;font-size:15px}
#vpanel button,#vpanel select,#vpanel a{font:inherit;color:#f0d8a0;background:#2a1a10;border:1px solid #967047;border-radius:5px;min-height:44px;padding:6px 12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
#vpanel button:focus,#vpanel select:focus,#vpanel a:focus{outline:3px solid #ffe3a4;outline-offset:-1px;background:#4c301b}
#vpanel button:disabled{opacity:.55}
#vpanel .row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:8px 10px;background:#1c110bcc;border:1px solid #5a4028;border-radius:6px}
#vpanel .row small{grid-column:1;color:#cfb486;font-size:13px}
#vpanel .row button{grid-area:1/2/3/3}
#vpanel .vfoot{display:flex;gap:8px;justify-content:space-between;align-items:center;border-top:1px solid #8a6438;padding-top:10px}
#vpanel .vfoot span{font-size:13px;color:#d8b880}
#vpanel .msg{min-height:1.2em;margin:0;color:#ffceaa;font-size:14px}
#vpanel #forge{margin:0;border:0}
#vpanel #forge h2{display:none}
#vpanel #forge-items{list-style:none;margin:0;padding:0;display:grid;gap:6px}
#vpanel #forge-items li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 8px;align-items:center;padding:6px 8px;background:#1c110bcc;border:1px solid #5a4028;border-radius:6px}
#vpanel #forge-items small{grid-column:1;color:#cfb486;font-size:12px}
#vpanel #forge-items button{grid-area:1/2/3/3}
#vpanel #forge-items .forge-preview{grid-area:1/3/3/4;font-size:13px}
#vpanel #forge p{margin:4px 0;font-size:14px}
#vpanel label{font-size:14px}
#vpanel input{font:inherit;width:7em;min-height:40px;padding:4px 8px;border:1px solid #967047;border-radius:5px;background:#1c110b;color:#f6e2b0}
#vpanel .tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}#vpanel .tabs button.on{background:#6a4220;border-color:#ffe3a4;color:#fff3d0}
#vpanel .room{display:grid;gap:8px;padding:10px;border:1px solid #c89a50;border-radius:8px;background:#2a1a10cc}
#vpanel .room .btns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
#vpanel .mem{display:flex;flex-wrap:wrap;gap:6px}#vpanel .mem span{padding:3px 9px;border-radius:12px;background:#1c110b;border:1px solid #5a4028;font-size:14px}
#vpanel .mem span.ok{border-color:#8fd070;color:#c8f0a8}
#vroom{position:fixed;top:56px;right:12px;padding:8px 12px;background:#1a0f08d8;border:1px solid #b08840;border-radius:6px;color:#f6e2b0;font:14px serif;line-height:1.6;pointer-events:none;display:none;max-width:46vw}
#vroom b{color:#ffe7ad}#vroom .ok{color:#a8f088}
`;

const QNAME={...Object.fromEntries(QUESTS.flatMap(([,l])=>l)),...Object.fromEntries(Object.values(MOB_QUESTS).map(q=>[q.id,q.name]))};
export function createVillageUI({spots,exitPointer,ver,net,applyArmor}){
 const st=document.createElement('style');st.textContent=css;document.head.append(st);
 const prompt=document.createElement('div');prompt.id='vprompt';document.body.append(prompt);
 const toast=document.createElement('div');toast.id='vtoast';document.body.append(toast);
 const hud=document.createElement('div');hud.id='vroom';document.body.append(hud);
 const panel=document.createElement('div');panel.id='vpanel';panel.innerHTML='<section class="vp" role="dialog"></section>';document.body.append(panel);
 const box=panel.firstChild;
 let guildTab='boss',open=null,near=null,toastT=0,smithBefore='',forgeLoaded=false,forgeHost=null,dev='key';
 const key=(d,what)=>d==='pad'?{ok:'×',back:'○'}[what]:d==='touch'?{ok:'調べる',back:'戻る'}[what]:{ok:'Space',back:'Esc'}[what];

 function say(text){toast.textContent=text;toast.style.opacity=1;toastT=2.6}
 function foot(extra=''){return `<div class="vfoot"><span>${extra}</span><button type="button" data-close>戻る（${key(dev,'back')}）</button></div>`}
 function show(html,title,sub=''){box.innerHTML=`<h2>${title}<small>${sub}</small></h2>${html}`;panel.style.display='flex';exitPointer();
  box.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);padPrev=readPad();focusFirst()}
 function focusables(){return [...box.querySelectorAll('button:not(:disabled),select,a[href]')].filter(e=>e.offsetParent)}
 function focusFirst(){const f=box.querySelector('[data-first]:not(:disabled)')||focusables()[0];f?.focus({preventScroll:false})}

 // 集会所：仲間と部屋を作る・依頼を受ける
 function roomBlock(){if(!net)return '';const lt=new URLSearchParams(location.search).has('localroom');
  if(net.status==='connecting')return '<div class="room"><strong>部屋に接続中…</strong></div>';
  if(net.status!=='in')return `<div class="room"><strong>仲間と狩りに行く</strong><small>部屋を作ってコードを教えるか、仲間のコードで入ります</small>
   <div class="btns"><button type="button" data-room="create">部屋を作る</button><input id="vcode" inputmode="numeric" maxlength="6" placeholder="6桁のコード" aria-label="部屋コード"><button type="button" data-room="join">入る</button></div>${lt?'<small>（同じブラウザの別タブで試すモード）</small>':''}</div>`;
  const q=net.quest;const mem=net.members().map(m=>`<span class="${m.ready?'ok':''}">${m.id.toUpperCase()}${m.me?'（あなた）':''} ${m.ready?'準備完了':'準備中'}</span>`).join('');
  return `<div class="room"><strong>部屋 ${net.code}　${net.host?'（あなたがホスト）':''}</strong><div class="mem">${mem}</div>
   <small>${q?`受注中：${QNAME[q]||q}　全員が「準備完了」になると出発します`:'まだクエストを受けていません。だれかが下から受注してください'}</small>
   <div class="btns">${q?`<button type="button" data-room="ready" data-first>${net.ready?'準備完了を取り消す':'準備完了！'}</button>`:''}<button type="button" data-room="leave">部屋を出る</button></div></div>`}
 function guild(){const s=progress(),inRoom=net?.status==='in';let html='<div class="vbody">'+roomBlock();
  if(testMode())html+='<p class="msg">テストモード：すべてのステージが開いています</p>';
  // 上のタブで「大型モンスターの狩猟」と「雑魚の討伐」を切りかえる
  const nMob=Object.values(MOB_QUESTS).filter(q=>stageOpen(q.stage,s)).length;
  html+=`<div class="tabs"><button type="button" data-tab="boss" class="${guildTab==='boss'?'on':''}">大型モンスターの狩猟</button><button type="button" data-tab="mob" class="${guildTab==='mob'?'on':''}">雑魚の討伐（${nMob}件）</button></div>`;
  for(const [stage,list,st] of QUESTS){const open=stageOpen(st.n,s);
   html+=`<h3>${stage}${stageCleared(st.n,s)?'　✔クリア':''}</h3>`;
   if(!open){html+=`<div class="row"><strong>🔒 まだ行けません</strong><small>ステージ${st.n-1}の大型モンスター3体をすべて狩ると開きます</small><button type="button" disabled>未解放</button></div>`;continue}
   if(guildTab==='boss')for(const [id,name] of list){const ok=Boolean(bosses[id]);const now=inRoom&&net.quest===id;const done=s.cleared[id];
    html+=`<div class="row"><strong>狩猟：${name}${now?'　【受注中】':''}${done?'　✔':''}</strong><small>報酬金 ${huntRewardMoney[id]}文 ＋ 素材</small><button type="button" data-hunt="${id}" ${ok&&!now?'':'disabled'}>${inRoom?'受注する':'受注して出発'}</button></div>`}
   else if(!st.mobs.length)html+='<div class="row"><small>雑魚の討伐の依頼はありません</small></div>';
   else for(const q of Object.values(MOB_QUESTS).filter(q=>q.stage===st.n).sort((a,b)=>(b.mob==='any')-(a.mob==='any'))){const done=s.cleared[q.id];
    const what=q.mob==='any'?`${st.name}の雑魚をどれでも ${q.count}体`:`${q.name.replace(/の討伐$/,'')} ${q.count}体`;
    html+=`<div class="row"><strong>討伐：${what}${done?'　✔':''}</strong><small>報酬金 ${q.money}文 ＋ ${materialText(q.mats)}　倒した雑魚の素材も手に入ります${inRoom?'（今はひとりで受けるクエストです）':''}</small><button type="button" data-mob="${q.id}" ${inRoom?'disabled':''}>受注して出発</button></div>`}}
  show(html+'</div>'+foot(inRoom?'受注したら、みんなで準備して「準備完了」':'依頼を受けると、そのまま狩り場へ向かいます'),'集会所',`所持金 ${s.money}文`);
  if(!box.querySelector('[data-first]'))box.querySelector('[data-hunt]:not(:disabled)')?.setAttribute('data-first','');focusFirst();
  const lt=new URLSearchParams(location.search).has('localroom');
  box.querySelectorAll('[data-room]').forEach(b=>b.onclick=async()=>{const k=b.dataset.room;
   if(k==='create')await net.create(lt);else if(k==='join'){const c=box.querySelector('#vcode').value.trim();if(!/^[0-9]{6}$/.test(c)){say('部屋コードは数字6桁です');return}await net.join(c,lt)}
   else if(k==='ready')net.toggleReady();else if(k==='leave')net.leave();if(open==='guild')guild()});
  box.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{guildTab=b.dataset.tab;guild();box.querySelector(`[data-tab="${guildTab}"]`)?.focus()});
  box.querySelectorAll('[data-mob]').forEach(b=>b.onclick=()=>{b.textContent='出発！';location.href='hunt3d.html?'+new URLSearchParams({from:'village',quest:b.dataset.mob})});
  // 題字を素早く5回押すとテストモード（全ステージ解放）を切りかえる
  const h2=box.querySelector('h2');let taps=[];h2.onclick=()=>{const now=performance.now();taps=taps.filter(t=>now-t<1500);taps.push(now);if(taps.length>=5){taps=[];say(toggleTestMode()?'テストモード：全ステージ解放':'テストモードを終了しました');guild()}};
  box.querySelectorAll('[data-hunt]').forEach(b=>b.onclick=()=>{
   if(inRoom){net.accept(b.dataset.hunt);say(`${QNAME[b.dataset.hunt]}を受注しました`);setTimeout(()=>{if(open==='guild')guild()},150);return}
   const q=new URLSearchParams({from:'village'});if(b.dataset.hunt!=='meadow_bull')q.set('enemy',b.dataset.hunt);
   b.textContent='出発！';location.href='hunt3d.html?'+q})}
 // アイテムボックス：装備を替える・持っていく道具を出し入れする
 function itembox(msg=''){const s=progress(),owned=ownedEquipment(s);const cw=currentWeapon(s);
  const wopts=[starterWeapon,...Object.keys(weaponTypes).map(t=>practiceWeapon(t)),...owned.filter(i=>i.slot==='weapon')];
  let html='<div class="vbody"><h3>装備</h3>';
  html+=`<div class="row"><strong>武器：${cw.name}</strong><small>替えると村を読みなおします</small><button type="button" data-wep>武器を替える</button></div>`;
  for(const [slot,label] of Object.entries(armorSlots)){const cur=armorRecipe(s.armor[slot],slot);const curId=s.crafted[cur?.id]?cur.id:'none';
   const opts=owned.filter(i=>i.slot===slot);
   html+=`<div class="row"><strong>${label}：${curId==='none'?'なし':cur.name}</strong><small>${opts.length?`持っている${label}防具 ${opts.length}種`:'作った防具がまだありません（鍛冶屋で作れます）'}</small><button type="button" data-arm="${slot}" ${opts.length?'':'disabled'}>替える</button></div>`}
  html+='<h3>持っていく道具（ポーチ ⇔ ボックス）</h3>';
  for(const [id,it] of Object.entries(shopItems)){const p=s.items[id]||0,b=s.box[id]||0;
   html+=`<div class="row"><strong>${it.name}</strong><small>ポーチ ${p}/${it.max}　ボックス ${b}</small><span class="btns" style="grid-area:1/2/3/3;display:flex;gap:6px"><button type="button" data-in="${id}" ${b&&p<it.max?'':'disabled'}>持っていく</button><button type="button" data-out="${id}" ${p?'':'disabled'}>しまう</button></span></div>`}
  html+=`<p class="msg" role="status">${msg}</p></div>`;
  show(html+foot('狩りに持っていけるのはポーチの中の道具だけです'),'アイテムボックス',`所持金 ${s.money}文`);
  box.querySelector('[data-wep]').onclick=()=>pick('武器を選ぶ',wopts.map(w=>[w.id,w.name+(w.attack?`（攻撃 +${w.attack}）`:'')]),cw.id,async id=>{await equipWeapon(id);say('武器を替えました');reloadAt('box')});
  box.querySelectorAll('[data-arm]').forEach(b=>b.onclick=()=>{const slot=b.dataset.arm,cur=armorRecipe(s.armor[slot],slot);
   pick(armorSlots[slot]+'の防具を選ぶ',[['none','なし'],...owned.filter(i=>i.slot===slot).map(i=>[i.id,i.name+(i.defense?`（防御 ${i.defense}）`:'')])],s.crafted[cur?.id]?cur.id:'none',
    async id=>{await applyArmor(slot,id);itembox('防具を替えました。')})});
  for(const [attr,to] of [['in',true],['out',false]])box.querySelectorAll(`[data-${attr}]`).forEach(b=>b.onclick=async()=>{const id=b.dataset[attr];let m;try{await moveItem(id,to);m=to?`${shopItems[id].name}をポーチに入れました。`:`${shopItems[id].name}をボックスにしまいました。`}catch(err){m=err.message}itembox(m);box.querySelector(`[data-${attr}="${id}"]`)?.focus()})}
 function pick(title,list,cur,done){let html='<div class="vbody">';
  for(const [id,name] of list)html+=`<div class="row"><strong>${name}${id===cur?'　【装備中】':''}</strong><button type="button" data-pick="${id}" ${id===cur?'disabled':''}>これにする</button></div>`;
  show(html+'<p class="msg" role="status"></p></div>'+foot(''),title,'');
  box.querySelectorAll('[data-pick]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await done(b.dataset.pick)}catch(err){box.querySelector('.msg').textContent=err.message;b.disabled=false}});
  const back=document.createElement('button');back.type='button';back.textContent='ボックスへ戻る';back.onclick=()=>itembox();box.querySelector('.vfoot,.foot')?.prepend(back);
  box.querySelector('[data-pick]:not(:disabled)')?.setAttribute('data-first','');focusFirst()}
 function reloadAt(spot){const q=new URLSearchParams(location.search);q.set('village',spot);location.href='hunt3d.html?'+q}
 function renderHud(){if(!net||net.status!=='in'){hud.style.display='none';return}hud.style.display='block';
  hud.innerHTML=`<b>部屋 ${net.code}</b>　${net.quest?'受注中：'+(QNAME[net.quest]||net.quest):'クエスト未受注'}<br>${net.members().map(m=>`<span class="${m.ready?'ok':''}">${m.id.toUpperCase()}${m.me?'(あなた)':''} ${m.ready?'✓準備完了':'準備中'}</span>`).join('　')}`}
 // よろず屋
 function shop(msg=''){const s=progress();let html='<div class="vbody">';
  for(const [id,it] of Object.entries(shopItems)){const have=s.items[id]||0;
   html+=`<div class="row"><strong>${it.name}　<span style="font-weight:normal">${it.price}文</span></strong><small>${it.text}　ポーチ ${have}/${it.max}　ボックス ${s.box[id]||0}</small><button type="button" data-buy="${id}" ${s.money<it.price?'disabled':''}>買う</button></div>`}
  html+=`<p class="msg" role="status">${msg}</p></div>`;
  show(html+foot('狩りで納刀中に □（V・回復ボタン）で飲めます'),'よろず屋',`所持金 ${s.money}文`);
  box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=async()=>{let m;try{const where=await buyItem(b.dataset.buy);m=`${shopItems[b.dataset.buy].name}を買いました。`+(where==='box'?'（ポーチがいっぱいなのでボックスへ）':'')}catch(e){m=e.message}shop(m);box.querySelector(`[data-buy="${b.dataset.buy}"]`)?.focus()})}
 // 鍛冶屋（今までの鍛冶屋の画面をそのまま入れる）
 async function smith(){const s=progress();smithBefore=JSON.stringify([s.weapon,s.armor]);
  show(`<div class="vbody"></div>`+foot('素材を集めて武器や防具を作ろう'),'鍛冶屋',`所持金 ${s.money}文`);
  if(!forgeHost){forgeHost=document.createElement('div');forgeHost.innerHTML=`<section id="forge" hidden><h2>鍛冶屋</h2><label>装備の種類 <select id="forge-boss"></select></label><p id="forge-stock"></p><p id="forge-weapon"></p>
   <button id="forge-starter" type="button">鉄の大剣に戻す</button><ul id="forge-items"></ul><p id="forge-status" role="status"></p></section>`}
  box.querySelector('.vbody').append(forgeHost);
  if(!forgeLoaded){forgeLoaded=true;await import('./forge.js?v='+ver)}else dispatchEvent(new Event('pageshow'));
  box.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);focusFirst()}
 function close(){if(!open)return;const was=open;open=null;panel.style.display='none';box.innerHTML='';
  if(was==='smith'){const s=progress();if(JSON.stringify([s.weapon,s.armor])!==smithBefore){say('装備を替えました。');reloadAt('smith')}}}
 function enter(spot){if(spot.id==='gate'){
   if(net?.status==='in'&&net.quest){net.toggleReady();say(net.ready?'準備完了！ みんなを待っています':'準備完了を取り消しました');return}
   say(net?.status==='in'?'集会所でクエストを受注してね':'狩りに出るときは、集会所で依頼を受けてね');return}
  open=spot.id;({guild,shop,smith,box:itembox})[spot.id]()}

 // パッド・キーボードでの選択
 let padPrev={};
 function readPad(){const gp=navigator.getGamepads?[...navigator.getGamepads()].find(g=>g&&g.connected):null;if(!gp)return {};const b=i=>gp.buttons[i]?.pressed;
  return {ok:b(0),back:b(1),up:b(12)||gp.axes[1]<-.6,down:b(13)||gp.axes[1]>.6,left:b(14)||gp.axes[0]<-.6,right:b(15)||gp.axes[0]>.6}}
 function move(dir){const f=focusables();if(!f.length)return;const i=f.indexOf(document.activeElement);const el=document.activeElement;
  if((dir==='left'||dir==='right')&&el?.tagName==='SELECT'){el.selectedIndex=Math.max(0,Math.min(el.options.length-1,el.selectedIndex+(dir==='right'?1:-1)));el.dispatchEvent(new Event('change'));return}
  const n=i<0?0:Math.max(0,Math.min(f.length-1,i+(dir==='down'||dir==='right'?1:-1)));f[n].focus();f[n].scrollIntoView({block:'nearest'})}
 function activate(){const el=document.activeElement;if(el&&box.contains(el)&&el.tagName!=='SELECT')el.click()}
 addEventListener('keydown',e=>{if(!open)return;const k=e.code;
  if(document.activeElement?.tagName==='INPUT'&&k!=='Escape'&&k!=='Enter')return;
  if(k==='Escape'||k==='Backspace'){e.preventDefault();e.stopImmediatePropagation();close()}
  else if(k==='ArrowUp'||k==='KeyW'){e.preventDefault();move('up')}else if(k==='ArrowDown'||k==='KeyS'){e.preventDefault();move('down')}
  else if((k==='ArrowLeft'||k==='ArrowRight')&&document.activeElement?.tagName==='SELECT'){e.preventDefault();move(k==='ArrowLeft'?'left':'right')}
  else if(k==='Space'&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();activate()}},true);
 panel.addEventListener('pointerdown',e=>{if(e.target===panel)close()});
 let repeat=0;
 function padNav(dt){const p=readPad();const edge=k=>p[k]&&!padPrev[k];
  if(edge('back'))close();else if(edge('ok'))activate();
  for(const d of ['up','down','left','right']){if(edge(d)){move(d);repeat=.35}else if(p[d]){repeat-=dt;if(repeat<=0){move(d);repeat=.12}}}
  padPrev=p}

 return {
  busy:()=>Boolean(open),
  say,refresh(){renderHud();if(open==='guild')guild()},
  update(dt,H,talk,d){dev=d;if(toastT>0){toastT-=dt;if(toastT<=0)toast.style.opacity=0}
   if(open){padNav(dt);prompt.style.display='none';return}
   near=null;let best=1e9;for(const s of spots){const dd=Math.hypot(H.x-s.x,H.z-s.z);if(dd<s.r&&dd<best){best=dd;near=s}}
   if(near){const verb=near.id==='gate'&&net?.status==='in'&&net.quest?(net.ready?'準備完了を取り消す':'準備完了にする'):near.verb;prompt.style.display='flex';prompt.innerHTML=`<b>${key(d,'ok')}</b>${near.name}<small>${verb}</small>`}else prompt.style.display='none';
   if(talk&&near)enter(near)},
  help(d){return d==='pad'?'左スティック 移動　R1 走る　右スティック カメラ　× 話す・調べる':d==='touch'?'左側をなぞって移動　右側をなぞってカメラ　調べるボタンで話す':'WASD 移動　Shift 走る　マウス／ドラッグ カメラ　Space・E 話す・調べる'},
 };
}
