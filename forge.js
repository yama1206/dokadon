// ===== 鍛冶処：モンハンの加工屋のように、一覧・見た目・性能・素材を1つの画面で見て作る =====
// 元になったモンスターの素材を、その装備に使う分だけ全種類手に入れるまで、装備を出さない（素材を使い切っても、記録が残るので消えない）。
import {sfx} from './sound.js?v=0.172.0';
import {BOSS_NAMES} from './boss-names.js?v=0.130.0';
import {MOB_GEAR, armorEffectRows, armorResist, resistText, setBonuses, skillText, equipment, allEquipment, armorRecipe, armorSlots, bosses, canForge, currentWeapon, equipArmor,
  equipWeapon, forge, foundKey, materials, mobMaterials, progress, weaponTypes} from './progression.js?v=0.172.0';

import {AILMENTS} from './status-effects.js?v=0.172.0';
import {ELEMENTS} from './elements.js?v=0.172.0';
import {HIT_TYPES, hitType} from './boss-parts.js?v=0.172.0';

// 武器の状態異常の名前（なければ空）
const ailment = item => item?.status ? AILMENTS[item.status.k].name : '';
const element = item => item?.element ? `<span style="color:${ELEMENTS[item.element.k].css}">${ELEMENTS[item.element.k].name} ${item.element.v}</span>` : '';
const KINDS = ['greatsword', 'tachi', 'sword', 'dual', 'hammer', 'lance', 'bow', 'armor'];
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  greatsword:svg('M21 2 8 10l-2 4 4 4 4-2 8-13zM6 15l3 3-5 4-2-2z'), tachi:svg('M22 2C14 4 9 10 6 16l2 2C14 15 20 10 22 2zM4 15l5 5-1 1-5-5zM4 18l2 2-3 2-1-1z'),
  sword:svg('M20 3 10 11l3 3 8-10zM8 12l4 4-1 1-4-4zM7 15l2 2-3 3-2-2zM3 4h7v5l-3.500 4L3 9z'), dual:svg('M3 2l9 8-2 2L2 3zM21 2l-9 8 2 2 8-9zM8 12l4 3-6 6-2-2zM16 12l-4 3 6 6 2-2z'),
  hammer:svg('M10 2l11 9-5 6L5 8zM9 13l2 2-7 7-2-2z'), lance:svg('M22 2l-4 10-6-6zM11 9l4 4-2 1-3-3zM10 12l2 2-8 8-2-2z'),
  bow:svg('M4 2c10 1 17 8 18 18l-2 1C19 12 12 5 3 4zM4 5l15 15-1 1L3 6zM3 21l9-9 1 1-9 9z'), armor:svg('M7 3l5 2 5-2 5 4-3 5-2-1v10H7V11l-2 1-3-5z'),
  head:svg('M12 2c5 0 8 4 8 9v7l-5 3v-7H9v7l-5-3v-7c0-5 3-9 8-9z'), body:svg('M7 3l5 2 5-2 5 4-3 5-2-1v10H7V11l-2 1-3-5z'), arm:svg('M6 3h9l1 9 4 3-2 5-6 2-5-4z'),
  waist:svg('M4 5h16v4l2 10-6 2-4-9-4 9-6-2L4 9z'), leg:svg('M7 2h8v12l6 4v4H7z'),
};
const BOSS = {...BOSS_NAMES, meadow_bull:'暴角獣', stag_beetle:'大顎クワガタ', forest_rabbit:'跳ね兎'};
// 小型獣・中型獣の装備：[名前, 元になった獣の素材, 獣]。獣を書いた組は、同じ素材をほかの獣も落とすので、その獣から手に入れた時だけ数える。いっしょに使うほかの獣の素材だけでは、鍛冶処に出さない（布は薬草、ゴブリンと革は猪の毛皮が元）
const MOB = {
  cloth:['布', ['herb']], leather:['革', ['boar_hide']], goblin:['ゴブリン', ['boar_hide']], hunter:['狩人', ['boar_hide']],
  beast:['獣', ['beast_hide', 'beast_fang']], beetle:['甲虫', ['hard_shell'], 'beetle'], bee:['蜂', ['poison_spore'], 'worker_bee'], frog:['カエル', ['toxic_gland'], 'poison_frog'],
  kama:['大鎌蟷螂', ['kama_scythe', 'cave_fang__kama_mantis', 'crystal_shard__kama_mantis']], sanshou:['大山椒魚', ['sanshou_hide', 'sanshou_mucus']],
};

// 装備をモンスターごとにまとめる。signs：元になった獣の素材。装備の材料にある分を全部手に入れたら出す（大型獣は、そのモンスターだけが落とす物）
const groups = [{id:'iron', name:'鉄', items:[], signs:[]}];
const shared = {};
for (const boss of Object.values(bosses)) for (const id of boss.materials) shared[id] = (shared[id] || 0)+1;
for (const [id, boss] of Object.entries(bosses)) {
  const own = new Set([...boss.recipes.map(r => r.id), ...(boss.equipment || [])]);
  groups.push({id, name:BOSS[id] || boss.name || id, signs:boss.materials.filter(m => shared[m] === 1 && !mobMaterials.has(m)),
    items:allEquipment.filter(item => own.has(item.id) || item.boss === id || !item.boss && item.modelSet === boss.set)});
}
const placed = new Set(groups.flatMap(g => g.items.map(item => item.id)));
for (const id of MOB_GEAR.flatMap(g => g.items)) {
  const item = equipment(id); if (!item || placed.has(id)) continue;
  const series = id.split('_')[0], key = MOB[series] ? series : 'hunter';
  let group = groups.find(g => g.id === 'mob_'+key);
  if (!group) groups.push(group = {id:'mob_'+key, name:MOB[key][0], items:[], signs:MOB[key][1], from:MOB[key][2]});
  group.items.push(item); placed.add(id);
}
// ほかの装備は、持っている時だけ「そのほか」に出す
const rest = {id:'rest', name:'そのほか', items:[], signs:[]};
// 石の武器は、最初から持っている鉄の武器と同じ名前なので出さない
for (const item of allEquipment) if (!placed.has(item.id) && !/^(stone_|iron_blade$)/.test(item.id)) (/^iron_/.test(item.id) && item.slot === 'weapon' ? groups[0] : rest).items.push(item);
groups.push(rest);
const met = (state, id) => Object.hasOwn(state.materials, id);
const known = (state, group, item) => {
  const own = Object.keys(item.cost || {}).filter(id => group.signs.includes(id));
  return own.length > 0 && own.every(id => group.from ? state.found[foundKey(group.from, id)] : met(state, id));
};
// いま見せてよい装備
export const visibleItems = (state = progress()) => groups.map(group =>
  ({...group, items:group.items.filter(item => state.crafted[item.id] || known(state, group, item))})).filter(group => group.items.length);

const CSS = `
#vpanel .vp.wide{width:min(1040px,100%);height:min(680px,100%)}
#vpanel .vp.wide .vbody{flex:1;overflow:hidden;display:flex;flex-direction:column;gap:8px;padding:0}
#smithy{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}
#smithy svg{width:24px;height:24px;fill:currentColor;flex:none}
#smithy .kinds{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;border-bottom:1px solid #8a6438;padding-bottom:6px}
#smithy .kinds button{flex-direction:column;gap:0;min-height:48px;padding:3px 2px;font-size:12px;background:#1c110b;border-color:#5a4028;color:#cfb486}
#smithy .kinds button.on{background:linear-gradient(#7a4c22,#4c2c14);border-color:#ffe3a4;color:#fff3d0}
#smithy .cols{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:10px}
#smithy .list,#smithy .info{min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#a77e46 transparent;padding:3px}
#smithy .list{display:flex;flex-direction:column;gap:5px}
#smithy .only{min-height:36px;font-size:13px;flex:none}#smithy .only[aria-pressed=true]{background:#33502a;border-color:#a8e08a}
#smithy .item{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:8px;text-align:left;justify-content:stretch;flex:none;background:linear-gradient(90deg,#38220f,#1c110b)}
#smithy .item b{font-weight:normal;overflow-wrap:anywhere}#smithy .item small{display:block;color:#cfb486;font-size:12px}
#smithy .can{color:#b9f09a}#smithy .lack{color:#a89478}#smithy .worn{color:#ffd86a}
#smithy .mark{font-size:12px;white-space:nowrap}
#smithy .series{flex:none;border:1px solid #5a4028;border-radius:6px;background:#1c110bcc;padding:5px 6px}
#smithy .series h3{margin:0 0 4px;font-size:14px;color:#ffe2a2;font-weight:normal}
#smithy .cells{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
#smithy .cells button,#smithy .cells span{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:52px;padding:2px;font-size:11px;gap:1px}
#smithy .cells span{border:1px dashed #4a3622;border-radius:5px;color:#5a4830}
#smithy .sel{box-shadow:inset 0 0 0 2px #ffe3a4}
#smithy .info{border:1px solid #8a6438;border-radius:8px;background:#0f0905cc;padding:8px 10px;display:flex;flex-direction:column;gap:8px}
#smithy .title{display:flex;gap:8px;align-items:center;color:#ffe7ad;font-size:18px;border-bottom:1px solid #6a4c2c;padding-bottom:6px}#smithy .title b{flex:1;font-weight:normal}
#smithy .look{position:relative;flex:1 0 170px;min-height:170px;max-height:300px;background:radial-gradient(ellipse at 50% 55%,#5a4226,#140b08 72%);border-radius:6px;overflow:hidden;touch-action:pan-y;cursor:grab}
#smithy .look canvas{position:absolute;inset:0;width:100%;height:100%}#smithy .look i{position:absolute;inset:auto 0 6px;text-align:center;font-size:12px;color:#d8b880;font-style:normal}
#smithy dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:3px 14px;font-size:14px}#smithy dt{color:#cfb486}#smithy dd{margin:0;text-align:right}
#smithy .up{color:#8fd0ff}#smithy .down{color:#ff9a80}
#smithy h4{margin:0;font-size:13px;color:#d7b87c;font-weight:normal;border-bottom:1px solid #4a3622}
#smithy .mats{list-style:none;margin:0;padding:0;font-size:14px}#smithy .mats li{display:flex;justify-content:space-between;padding:2px 0}#smithy .mats .no{color:#ff9a80}
#smithy .fx{list-style:none;margin:0;padding:0;font-size:13px;color:#a89478;display:grid;gap:3px}#smithy .fx .on{color:#b9f09a}#smithy .fx small{display:block;color:#cfb486;font-size:12px}
#smithy .act{display:flex;gap:8px;position:sticky;bottom:-8px;background:#0f0905;padding:6px 0}#smithy .act button{flex:1;font-size:17px;background:linear-gradient(#8a5524,#54300f);border-color:#ffe3a4}#smithy .act button:disabled{background:#2a1a10;border-color:#5a4028}
#smithy .act a{font-size:13px;min-height:40px}
#smithy .say{margin:0;min-height:1.3em;font-size:14px;color:#ffdf9c}
@media(max-width:620px){#vpanel .vp.wide{height:100%;padding:10px}#smithy .cols{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr)}#smithy .kinds{grid-template-columns:repeat(4,minmax(0,1fr))}#smithy .kinds button{min-height:40px}#smithy .kinds svg{display:none}#smithy .info{display:grid;grid-template-columns:38% minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto;gap:4px 10px;overflow:hidden}#smithy .title,#smithy .say,#smithy .act{grid-column:1/-1}#smithy .look{min-height:0;max-height:none}#smithy .text{min-height:0;overflow-y:auto;scrollbar-width:thin}#smithy .act{position:static;padding:0}#smithy .act button{min-height:40px}#smithy .say:empty{display:none}#smithy dl{gap:1px 8px;font-size:13px}#smithy .mats{font-size:13px}#smithy .mats li{padding:0}#vpanel .vp.wide .vfoot span{display:none}#vpanel .vp.wide .vfoot{justify-content:flex-end;padding-top:4px}}
@media(max-height:500px){#vpanel .vp.wide{padding:6px 12px;gap:4px}#vpanel .vp.wide h2{font-size:16px;padding-bottom:2px}#smithy{gap:4px}#smithy .kinds svg{display:none}#smithy .kinds{padding-bottom:4px}#smithy .kinds button{min-height:34px}#smithy .title{font-size:15px;padding-bottom:2px}#vpanel .vp.wide .vfoot button{min-height:34px;padding:2px 12px}#smithy .info{display:grid;grid-template-columns:34% minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto;gap:4px 10px;overflow:hidden}#smithy .title,#smithy .say,#smithy .act{grid-column:1/-1}#smithy .look{min-height:0;max-height:none}#smithy .text{min-height:0;overflow-y:auto;scrollbar-width:thin}#smithy .act{position:static;padding:0}#smithy .act button{min-height:40px}#smithy .say:empty{display:none}#smithy dl{gap:1px 8px;font-size:13px}#smithy .mats{font-size:13px}#smithy .mats li{padding:0}#vpanel .vp.wide .vfoot span{display:none}#vpanel .vp.wide .vfoot{justify-content:flex-end;padding-top:4px}}
`;

let root = null, view = null, kind = 'greatsword', chosen = null, only = false, busy = false, serial = 0;
const esc = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const wornItem = (state, item) => item.slot === 'weapon' ? currentWeapon(state) : armorRecipe(state.armor[item.slot], item.slot);
function status(state, item) {
  if (wornItem(state, item)?.id === item.id) return ['worn', '装備中'];
  if (state.crafted[item.id]) return ['worn', '所持'];
  return canForge(state, item) ? ['can', '生産可'] : ['lack', '素材不足'];
}
const listed = (state, item) => !only || !state.crafted[item.id] && canForge(state, item);

function drawList(state) {
  const all = visibleItems(state), list = root.querySelector('.list'), at = list.scrollTop, inKind = [];
  let html = `<button type="button" class="only" data-only aria-pressed="${only}">${only ? '✔ ' : ''}今つくれる物だけ</button>`;
  if (kind === 'armor') for (const group of all) {
    const by = Object.fromEntries(group.items.filter(item => item.slot !== 'weapon' && listed(state, item)).map(item => [item.slot, item]));
    if (!Object.keys(by).length) continue;
    html += `<div class="series"><h3>${esc(group.name)}シリーズ</h3><div class="cells">`+Object.entries(armorSlots).map(([slot, label]) => {
      const item = by[slot]; if (!item) return `<span>${label}<br>－</span>`;
      inKind.push(item); const [c, text] = status(state, item);
      return `<button type="button" data-item="${item.id}" aria-label="${esc(item.name)} ${text}" class="${c}">${ICON[slot]}${label}<br>${text}</button>`;
    }).join('')+'</div></div>';
  } else for (const group of all) for (const item of group.items) {
    if (item.type !== kind || item.slot !== 'weapon' || !listed(state, item)) continue;
    inKind.push(item); const [c, text] = status(state, item);
    html += `<button type="button" class="item" data-item="${item.id}">${ICON[kind]}<b>${esc(item.name)}<small>${esc(group.name)}　攻撃 +${item.attack || 0}${item.crit ? `　会心 ${item.crit}%` : ''}${item.element ? '　'+element(item) : ''}${item.status ? `　<span style="color:${AILMENTS[item.status.k].css}">${ailment(item)}</span>` : ''}</small></b><span class="mark ${c}">${text}</span></button>`;
  }
  if (!inKind.length) html += `<p>${only ? '今つくれる物はありません。' : '狩りで素材を手に入れると、ここに装備がならびます。'}</p>`;
  list.innerHTML = html; list.scrollTop = at;
  root.querySelectorAll('[data-kind]').forEach(b => { b.classList.toggle('on', b.dataset.kind === kind); b.setAttribute('aria-pressed', b.dataset.kind === kind); });
  if (!inKind.some(item => item.id === chosen)) chosen = (inKind.find(item => wornItem(state, item)?.id === item.id) || inKind[0])?.id || null;
}
function compare(label, now, next, unit = '') {
  const gap = next-now;
  return `<dt>${label}</dt><dd>${now}${unit} ▶ <span class="${gap > 0 ? 'up' : gap < 0 ? 'down' : ''}">${next}${unit}${gap ? `（${gap > 0 ? '+' : ''}${gap}）` : ''}</span></dd>`;
}
// シリーズ効果の説明
const seriesText = item => setBonuses({[item.slot]:item.id}).flatMap(set => set.steps.map(step => `<dt>${step.need}部位の効果</dt><dd>${esc(step.text)}</dd>`)).join('');
const effectsHTML = armor => { const rows = armorEffectRows(armor); return rows.length ? `<ul class="fx">${rows.map(([name, text, on]) => `<li class="${on ? 'on' : ''}">${esc(name)}<small>${esc(text)}</small></li>`).join('')}</ul>` : '<p class="fx">なし</p>'; };
function drawInfo(state, look = true) {
  const box = root.querySelector('.info'), item = chosen && equipment(chosen);
  root.querySelectorAll('[data-item]').forEach(b => b.classList.toggle('sel', b.dataset.item === chosen));
  box.querySelector('.text').hidden = box.querySelector('.act').hidden = box.querySelector('.look').hidden = !item;
  if (!item) { box.querySelector('.title').innerHTML = '<b>装備を選んでください</b>'; return; }
  const now = wornItem(state, item), isWeapon = item.slot === 'weapon', [c, text] = status(state, item), owned = state.crafted[item.id];
  box.querySelector('.title').innerHTML = `${ICON[isWeapon ? item.type : item.slot]}<b>${esc(item.name)}</b><span class="mark ${c}">${text}</span>`;
  let html = '<h4>性能（今の装備 ▶ これ）</h4><dl>';
  if (isWeapon) html += compare('攻撃', now?.attack || 0, item.attack || 0)+compare('会心率', now?.crit || 0, item.crit || 0, '%')
    +`<dt>攻撃の種類</dt><dd>${HIT_TYPES[hitType(item.type)]}</dd><dt>属性</dt><dd>${element(now) || 'なし'} ▶ ${element(item) || 'なし'}</dd><dt>状態異常</dt><dd>${ailment(now) || 'なし'} ▶ ${item.status ? `<span style="color:${AILMENTS[item.status.k].css}">${ailment(item)} ${item.status.n}</span>` : 'なし'}</dd>`;
  else html += compare('防御', now?.defense || 0, item.defense || 0)+`<dt>スキル</dt><dd>${esc(skillText(item.skills) || 'なし')}</dd><dt>属性耐性</dt><dd>${resistText(armorResist(item)) || 'なし'}</dd>`+seriesText(item);
  html += '</dl>';
  if (!isWeapon) html += '<h4>これを着けた時のスキル</h4>'+effectsHTML({...state.armor, [item.slot]:item.id});
  if (!owned) html += '<h4>必要な素材</h4><ul class="mats">'+Object.entries(item.cost).map(([id, n]) => {
    const have = state.materials[id] || 0;
    return `<li class="${have < n ? 'no' : ''}"><span>${met(state, id) ? esc(materials[id].name) : '？？？（まだ見つけていない素材）'}</span><span>${have}／${n}</span></li>`;
  }).join('')+'</ul>';
  box.querySelector('.text').innerHTML = html;
  const act = box.querySelector('[data-act]'), worn = now?.id === item.id;
  act.textContent = worn ? '装備中' : owned ? '装備する' : c === 'can' ? '生産する' : '素材が足りません';
  act.disabled = busy || worn || !owned && c !== 'can';
  box.querySelector('[data-try]').textContent = isWeapon ? '試し振り' : '試着して動く';
  box.querySelector('[data-try]').href = 'hunt3d.html?'+new URLSearchParams({previewGear:item.id});
  if (look) view?.show(item, state);
}
function select(id, look) { if (chosen === id) return; chosen = id; root.querySelector('.say').textContent = ''; drawInfo(progress(), look); }
function setKind(next) { kind = next; chosen = null; root.querySelector('.say').textContent = ''; root.querySelector('.list').scrollTop = 0; const state = progress(); drawList(state); drawInfo(state); }
const rowOf = id => root.querySelector(`[data-item="${id}"]`);
export function tab(by) {
  if (!root) return;
  setKind(KINDS[(KINDS.indexOf(kind)+by+KINDS.length)%KINDS.length]);
  (rowOf(chosen) || root.querySelector('.only')).focus();
}
async function act() {
  const item = equipment(chosen), state = progress(), say = root.querySelector('.say'); if (!item || busy) return;
  busy = true; let text;
  try {
    if (state.crafted[item.id]) { await (item.slot === 'weapon' ? equipWeapon(item.id) : equipArmor(item.slot, item.id)); sfx('wear'); text = `${item.name}を装備しました。`; }
    else { await forge(item.id); sfx('forge'); text = `${item.name}を作りました！　もう一度押すと装備できます。`; }
  } catch (error) { sfx('deny'); text = error.message; }
  busy = false; if (!root) return;
  const after = progress(), keep = chosen; drawList(after); chosen = keep; drawInfo(after); say.textContent = text;
  const next = root.querySelector('[data-act]'); (next.disabled ? rowOf(chosen) || root.querySelector('.only') : next).focus({preventScroll:true});
}
export function mount(host) {
  unmount(); const mine = ++serial;
  if (!document.getElementById('smithy-style')) { const css = document.createElement('style'); css.id = 'smithy-style'; css.textContent = CSS; document.head.append(css); }
  root = document.createElement('div'); root.id = 'smithy';
  root.innerHTML = `<div class="kinds">${KINDS.map(k => `<button type="button" data-kind="${k}">${ICON[k]}${k === 'armor' ? '防具' : weaponTypes[k].name}</button>`).join('')}</div>
<div class="cols"><div class="list"></div><section class="info" aria-label="選んだ装備"><div class="title"></div><div class="look"><canvas></canvas><i></i></div><div class="text"></div><p class="say" role="status"></p>
<div class="act"><button type="button" data-act></button><a data-try></a></div></section></div>`;
  host.append(root);
  root.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b) return;
    if (b.dataset.kind) setKind(b.dataset.kind);
    else if ('only' in b.dataset) { only = !only; const state = progress(); drawList(state); drawInfo(state); root.querySelector('.only').focus(); }
    // 選んだら決定のボタンへ進む（コントローラーは、続けて押すと作れる）
    else if (b.dataset.item) { select(b.dataset.item); const next = root.querySelector('[data-act]'); if (!next.disabled) next.focus({preventScroll:true}); }
    else if ('act' in b.dataset) act();
  });
  root.addEventListener('focusin', event => { const id = event.target.dataset?.item; if (id) select(id); });
  kind = currentWeapon(progress()).type || 'greatsword'; chosen = null; only = false;
  setKind(kind); rowOf(chosen)?.focus({preventScroll:true});
  import('./forge-view.js?v=0.172.0').then(({forgeView}) => {
    if (mine !== serial || !root) return;
    view = forgeView(root.querySelector('.look canvas'), root.querySelector('.look i')); if (chosen) view.show(equipment(chosen), progress());
  }).catch(error => console.warn('見た目を出せません', error));
}
export function unmount() { serial++; view?.dispose(); view = null; root?.remove(); root = null; }
