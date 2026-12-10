// ===== 村の画面（話しかける表示・ギルド／鍛冶屋／よろず屋の窓） =====
import {bosses, progress, shopItems, buyItem, huntRewardMoney} from './progression.js';

const QUESTS=[
 ['ステージ1 · 草原',[['meadow_bull','草原の暴角獣'],['boar','轟牙の大猪'],['rhino','草原の鎧犀']]],
 ['ステージ2 · 緑風の森林',[['wolf','古狼'],['stag_beetle','古森の大顎クワガタ'],['forest_rabbit','古森の跳ね兎']]],
 ['ステージ3 · 沼地',[['giant_frog','毒ガエル'],['swamp_croc','沼喰いワニ'],['mushroom','沼冠の菌王']]],
];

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
`;

export function createVillageUI({spots,exitPointer,ver}){
 const st=document.createElement('style');st.textContent=css;document.head.append(st);
 const prompt=document.createElement('div');prompt.id='vprompt';document.body.append(prompt);
 const toast=document.createElement('div');toast.id='vtoast';document.body.append(toast);
 const panel=document.createElement('div');panel.id='vpanel';panel.innerHTML='<section class="vp" role="dialog"></section>';document.body.append(panel);
 const box=panel.firstChild;
 let open=null,near=null,toastT=0,smithBefore='',forgeLoaded=false,forgeHost=null,dev='key';
 const key=(d,what)=>d==='pad'?{ok:'×',back:'○'}[what]:d==='touch'?{ok:'調べる',back:'戻る'}[what]:{ok:'Space',back:'Esc'}[what];

 function say(text){toast.textContent=text;toast.style.opacity=1;toastT=2.6}
 function foot(extra=''){return `<div class="vfoot"><span>${extra}</span><button type="button" data-close>戻る（${key(dev,'back')}）</button></div>`}
 function show(html,title,sub=''){box.innerHTML=`<h2>${title}<small>${sub}</small></h2>${html}`;panel.style.display='flex';exitPointer();
  box.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);padPrev=readPad();focusFirst()}
 function focusables(){return [...box.querySelectorAll('button:not(:disabled),select,a[href]')].filter(e=>e.offsetParent)}
 function focusFirst(){const f=box.querySelector('[data-first]:not(:disabled)')||focusables()[0];f?.focus({preventScroll:false})}

 // ギルド：依頼の掲示板
 function guild(){const s=progress();let html='<div class="vbody">';
  for(const [stage,list] of QUESTS){html+=`<h3>${stage}</h3>`;for(const [id,name] of list){const ok=Boolean(bosses[id]);
   html+=`<div class="row"><strong>狩猟：${name}</strong><small>報酬金 ${huntRewardMoney[id]}文 ＋ 素材</small><button type="button" data-hunt="${id}" ${ok?'':'disabled'}>受注して出発</button></div>`}}
  show(html+'</div>'+foot('依頼を受けると、そのまま狩り場へ向かいます'),'ギルド集会所',`所持金 ${s.money}文`);
  box.querySelector('[data-hunt]')?.setAttribute('data-first','');
  box.querySelectorAll('[data-hunt]').forEach(b=>b.onclick=()=>{const q=new URLSearchParams({from:'village'});if(b.dataset.hunt!=='meadow_bull')q.set('enemy',b.dataset.hunt);
   b.textContent='出発！';location.href='hunt3d.html?'+q})}
 // よろず屋
 function shop(msg=''){const s=progress();let html='<div class="vbody">';
  for(const [id,it] of Object.entries(shopItems)){const have=s.items[id]||0;
   html+=`<div class="row"><strong>${it.name}　<span style="font-weight:normal">${it.price}文</span></strong><small>${it.text}　所持 ${have}/${it.max}</small><button type="button" data-buy="${id}" ${have>=it.max||s.money<it.price?'disabled':''}>買う</button></div>`}
  html+=`<p class="msg" role="status">${msg}</p></div>`;
  show(html+foot('狩りで納刀中に □（V・回復ボタン）で飲めます'),'よろず屋',`所持金 ${s.money}文`);
  box.querySelectorAll('[data-buy]').forEach(b=>b.onclick=async()=>{let m;try{await buyItem(b.dataset.buy);m=`${shopItems[b.dataset.buy].name}を買いました。`}catch(e){m=e.message}shop(m);box.querySelector(`[data-buy="${b.dataset.buy}"]`)?.focus()})}
 // 鍛冶屋（今までの鍛冶屋の画面をそのまま入れる）
 async function smith(){const s=progress();smithBefore=JSON.stringify([s.weapon,s.armor]);
  show(`<div class="vbody"></div>`+foot('素材を集めて武器や防具を作ろう'),'鍛冶屋',`所持金 ${s.money}文`);
  if(!forgeHost){forgeHost=document.createElement('div');forgeHost.innerHTML=`<section id="forge" hidden><h2>鍛冶屋</h2><label>装備の種類 <select id="forge-boss"></select></label><p id="forge-stock"></p><p id="forge-weapon"></p>
   <button id="forge-starter" type="button">鉄の大剣に戻す</button><ul id="forge-items"></ul><p id="forge-status" role="status"></p></section>`}
  box.querySelector('.vbody').append(forgeHost);
  if(!forgeLoaded){forgeLoaded=true;await import('./forge.js?v='+ver)}else dispatchEvent(new Event('pageshow'));
  box.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);focusFirst()}
 function close(){if(!open)return;const was=open;open=null;panel.style.display='none';box.innerHTML='';
  if(was==='smith'){const s=progress();if(JSON.stringify([s.weapon,s.armor])!==smithBefore){say('装備を替えました。');location.href='hunt3d.html?village=smith'}}}
 function enter(spot){if(spot.id==='gate'){say('狩りに出るときは、ギルド集会所で依頼を受けてね');return}
  open=spot.id;({guild,shop,smith})[spot.id]()}

 // パッド・キーボードでの選択
 let padPrev={};
 function readPad(){const gp=navigator.getGamepads?[...navigator.getGamepads()].find(g=>g&&g.connected):null;if(!gp)return {};const b=i=>gp.buttons[i]?.pressed;
  return {ok:b(0),back:b(1),up:b(12)||gp.axes[1]<-.6,down:b(13)||gp.axes[1]>.6,left:b(14)||gp.axes[0]<-.6,right:b(15)||gp.axes[0]>.6}}
 function move(dir){const f=focusables();if(!f.length)return;const i=f.indexOf(document.activeElement);const el=document.activeElement;
  if((dir==='left'||dir==='right')&&el?.tagName==='SELECT'){el.selectedIndex=Math.max(0,Math.min(el.options.length-1,el.selectedIndex+(dir==='right'?1:-1)));el.dispatchEvent(new Event('change'));return}
  const n=i<0?0:Math.max(0,Math.min(f.length-1,i+(dir==='down'||dir==='right'?1:-1)));f[n].focus();f[n].scrollIntoView({block:'nearest'})}
 function activate(){const el=document.activeElement;if(el&&box.contains(el)&&el.tagName!=='SELECT')el.click()}
 addEventListener('keydown',e=>{if(!open)return;const k=e.code;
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
  update(dt,H,talk,d){dev=d;if(toastT>0){toastT-=dt;if(toastT<=0)toast.style.opacity=0}
   if(open){padNav(dt);prompt.style.display='none';return}
   near=null;let best=1e9;for(const s of spots){const dd=Math.hypot(H.x-s.x,H.z-s.z);if(dd<s.r&&dd<best){best=dd;near=s}}
   if(near){prompt.style.display='flex';prompt.innerHTML=`<b>${key(d,'ok')}</b>${near.name}<small>${near.verb}</small>`}else prompt.style.display='none';
   if(talk&&near)enter(near)},
  help(d){return d==='pad'?'左スティック 移動　R1 走る　右スティック カメラ　× 話す・調べる':d==='touch'?'左側をなぞって移動　右側をなぞってカメラ　調べるボタンで話す':'WASD 移動　Shift 走る　マウス／ドラッグ カメラ　Space・E 話す・調べる'},
 };
}
