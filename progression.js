import {APPEARANCE_KEY,normalizeAppearance} from './lib/jsm/dokadon/appearance.js?v=0.88.0';
export const saveKey = 'dokadon3d_forge_v1';
export const starterWeapon = {id:'starter', name:'鉄の大剣', slot:'weapon', type:'greatsword', attack:0};

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('素材・装備データを読み込めませんでした。');
  return response.json();
}

const [catalog, mondan, gear] = await Promise.all([
  load('./data/forge.json'), load('./data/mondan-materials.json'), load('./data/mondan-equipment.json'),
]);
// もんだんの「雷鳴の大鰻」は、ドカドンではデンキナマズ。セーブが壊れないよう ID はそのままにして、名前だけ変える
const catfish = text => text.replace('雷電ウナギ', '雷鳴の大鯰').replace('大鰻', '大鯰').replace('雷鰻', '雷鯰');
for (const table of [mondan.materials, gear.weapons, gear.armor, gear.extraMaterials, mondan.enemies]) {
  for (const item of Object.values(table || {})) for (const key of ['name', 'desc']) if (item[key]?.includes?.('鰻') || item[key]?.includes?.('雷電ウナギ')) item[key] = catfish(item[key]);
}
export const bosses = catalog;
// ドカドンだけの素材は forge.json のボスの newMaterials に、落ちる確率・数は drops に書く
export const materials = {...mondan.materials, ...gear.extraMaterials,
  ...Object.assign({}, ...Object.values(catalog).map(boss => boss.newMaterials))};
// 禍獣討伐録では手裏剣を廃止。移植元データは残し、ゲーム側で除外する。
export const weaponTypes = Object.fromEntries(Object.entries(gear.weaponTypes).filter(([type]) => type !== 'shuriken'));
export const armorSlots = {head:'頭', body:'胴', arm:'腕', waist:'腰', leg:'脚'};
const modelSets = {
  bull:'bull', wolf:'wolf', boar:'boar', stag:'stag_beetle', toad:'swamp_frog', rabbit:'forest_rabbit',
  rhino:'rhino', hydra:'hydra', venom:'venom_king', turtle:'turtle', eel:'thunder_eel',
  aqua:'sea_dragon', centi:'centipede', grados:'crystal_king', mole:'mole', felg:'felgnas',
  serpent:'crimson_serpent', dragon:'volcano_dragon', wyv:'frost_wyvern',
  croc:'swamp_croc',
};
const legacyRecipes = new Map(Object.values(bosses).flatMap(boss =>
  boss.recipes.map(recipe => [recipe.id, {...recipe, modelSet:boss.set}])));
const slots = {arms:'arm', legs:'leg'};
const all = new Map();
for (const [id, item] of Object.entries({...gear.weapons, ...gear.armor})) {
  if (item.slot === 'weapon' && !Object.hasOwn(weaponTypes, item.wtype)) continue;
  const sourceRecipe = gear.recipes[gear.indexes.recipesByEquipment[id]?.[0]];
  const set = gear.indexes.armorSetsByPiece[id]?.[0] || (gear.armor[id] && id.startsWith('croc_') ? 'croc' : undefined);
  all.set(id, {id, name:item.name, slot:slots[item.slot] || item.slot, type:item.wtype,
    attack:item.atk, crit:item.crit, defense:item.def, modelSet:modelSets[set],
    element:item.el?.k, boss:item.boss, skills:item.skills, cost:sourceRecipe?.cost ?? null});
}
for (const [id, recipe] of legacyRecipes) {
  all.set(id, {...all.get(id), ...recipe, type:recipe.slot === 'weapon' ? 'greatsword' : undefined});
}
// 布シリーズ：もんだんには「布の服」しかないので、残りの部位と作り方はドカドンで足す
const clothSeries = [
  ['cloth_cap','布の頭巾','head',2,{goblin_string:1}], ['cloth','布の服','body',3,{goblin_string:2}],
  ['cloth_gloves','布の手甲','arm',2,{goblin_string:1}], ['cloth_belt','布の腰巻き','waist',2,{goblin_string:1}],
  ['cloth_boots','布の靴','leg',2,{goblin_string:1}],
];
for (const [id, name, slot, defense, cost] of clothSeries) all.set(id, {...all.get(id), id, name, slot, defense, cost, modelSet:'cloth'});
for (const id of ['leather_cap','leather_vest','leather_gloves','leather_belt','leather_boots']) all.get(id).modelSet = 'leather';
const practice = Object.fromEntries(Object.entries(weaponTypes).map(([type, spec]) =>
  [type, {...starterWeapon, id:'practice_'+type, name:'訓練用'+spec.name, type, practice:true}]));
const available = new Map([[starterWeapon.id, starterWeapon], ...Object.values(practice).map(item => [item.id,item]), ...all]);
export const allEquipment = [...all.values()];
export const practiceWeapon = type => practice[type];
export const equipment = id => available.get(id);

export function armorRecipe(id, slot) {
  const item = available.get(id);
  if (item?.slot === slot) return item;
  // Saves from the first forge stored the 3D set ID instead of the item ID.
  const boss = Object.values(bosses).find(entry => entry.set === id);
  return available.get(boss?.recipes.find(recipe => recipe.slot === slot)?.id);
}

// 「クリア記録」ができる前のセーブ：そのボスの素材を持ったことがあれば狩ったことにする
function inferCleared(stored) {
  const cleared = {};
  if (!stored) return cleared;
  const crafted = Object.keys(stored.crafted || {});
  for (const [id, boss] of Object.entries(bosses)) {
    const owned = boss.materials.some(mat => (stored.materials?.[mat] || 0) > 0);
    const made = crafted.some(item => all.get(item)?.modelSet === boss.set || boss.recipes.some(r => r.id === item));
    if (owned || made) cleared[id] = 1;
  }
  return cleared;
}

export const starterArmor='cloth';
export const starterArmorSet=Object.freeze(Object.fromEntries(clothSeries.map(([id,,slot])=>[slot,id])));
const starterOwnership=Object.fromEntries(Object.values(starterArmorSet).map(id=>[id,true]));
export function savedHunter() {
  try {
    const raw=localStorage.getItem(saveKey);
    const value=JSON.parse(raw);
    return value&&typeof value==='object'&&!Array.isArray(value)?raw:null;
  } catch { return null; }
}
function normalizeName(name) {
  const text=typeof name==='string'?name.trim():'';
  return text&&Array.from(text).length<=16&&!/[\p{Cc}\p{Cf}]/u.test(text)?text:'';
}
function stateFrom(stored) {
  return { materials: stored?.materials || {}, crafted: stored?{...stored.crafted,[starterArmor]:true}:{...starterOwnership},
    armor: stored?(stored.armor||{body:starterArmor}):{...starterArmorSet}, weapon: available.get(stored?.weapon)?.slot === 'weapon' ? stored.weapon : starterWeapon.id,
    money: stored?.money ?? 300, items: stored?.items || {potion: 2}, box: stored?.box || {},
    cleared: stored?.cleared || inferCleared(stored), hunterName:normalizeName(stored?.hunterName) };
}
export function progress() { return stateFrom(JSON.parse(savedHunter())); }
function locked(write) { return navigator.locks ? navigator.locks.request(saveKey,write) : write(); }
async function change(update) {
  return locked(() => {
    const state=progress(),result=update(state);
    localStorage.setItem(saveKey,JSON.stringify(state));
    return result;
  });
}
export async function saveHunter({name,look,newGame=false,expectedSave=null,confirmed=false}) {
  name=normalizeName(name);
  if(!name)throw new Error('猟師の名前は1〜16文字で入力してください。');
  return locked(() => {
    const current=localStorage.getItem(saveKey), saved=savedHunter();
    if(newGame&&(saved!==expectedSave||(current!==null&&!confirmed))) {
      throw new Error('既存のセーブがあります。最初から始める前にメニューに戻って確認してください。');
    }
    const previousLook=localStorage.getItem(APPEARANCE_KEY);
    // A legacy save is preserved on Continue/Edit. Only the confirmed New Game starts over.
    const state=newGame?stateFrom(null):{...JSON.parse(saved),...stateFrom(JSON.parse(saved))};
    state.hunterName=name;
    const appearance=JSON.stringify(normalizeAppearance(look));
    localStorage.setItem(APPEARANCE_KEY,appearance);
    try { localStorage.setItem(saveKey,JSON.stringify(state)); }
    catch(error){
      if(previousLook===null)localStorage.removeItem(APPEARANCE_KEY);
      else localStorage.setItem(APPEARANCE_KEY,previousLook);
      throw error;
    }
    return state;
  });
}

export function materialText(items) {
  return Object.entries(items).map(([id, quantity]) => `${materials[id].name} ×${quantity}`).join('、');
}

export function awardHunt(enemy, random = Math.random) {
  const boss = bosses[enemy];
  const table = {...mondan.dropTables[mondan.enemies[enemy].table], ...boss.drops};
  return change(state => {
    const gained = {};
    for (const id of boss.materials) {
      const [chance, min, max] = table[id];
      if (random() >= chance) continue;
      const quantity = min + Math.floor(random()*(max-min+1));
      gained[id] = quantity;
      state.materials[id] = (state.materials[id] || 0) + quantity;
    }
    const guaranteed = boss.guaranteedMaterial;
    if (guaranteed && !gained[guaranteed]) {
      gained[guaranteed] = table[guaranteed][1];
      state.materials[guaranteed] = (state.materials[guaranteed] || 0) + gained[guaranteed];
    }
    return gained;
  });
}

export function canForge(state, recipe) {
  return Boolean(recipe.cost) && Object.entries(recipe.cost).every(([id, quantity]) => (state.materials[id] || 0) >= quantity);
}

export function forge(id) {
  const recipe = all.get(id);
  if (!recipe?.cost) throw new Error('作成レシピがありません。');
  return change(state => {
    if (state.crafted[id]) return;
    if (!canForge(state, recipe)) throw new Error('素材が足りません。');
    for (const [material, quantity] of Object.entries(recipe.cost)) state.materials[material] -= quantity;
    state.crafted[id] = true;
  });
}

export function equipArmor(slot, id) {
  return change(state => {
    const item = armorRecipe(id, slot);
    if (id !== 'none' && !state.crafted[item?.id]) throw new Error('先に防具を作ってください。');
    state.armor[slot] = item?.id || 'none';
  });
}

export function equipWeapon(id) {
  return change(state => {
    const weapon = available.get(id);
    if (weapon?.slot !== 'weapon' || (id !== starterWeapon.id && !weapon.practice && !state.crafted[id])) {
      throw new Error('先に武器を作ってください。');
    }
    state.weapon = id;
  });
}

export function currentWeapon(state) {
  const weapon = available.get(state.weapon);
  return weapon?.slot === 'weapon' && (weapon.practice || state.crafted[state.weapon]) ? weapon : starterWeapon;
}

// ===== 村：お金（文）と道具 =====
export const shopItems = {
  potion: {name:'回復薬', price:60, max:10, heal:50, text:'体力を50回復する。狩りの中で納刀して飲む。'},
};
export const huntRewardMoney = {meadow_bull:400, boar:420, rhino:480, wolf:600, stag_beetle:620,
  forest_rabbit:580, giant_frog:800, swamp_croc:840, mushroom:900,
  turtle:1050, thunderEel:1000, aquarios:1100};
export function awardMoney(enemy) {
  const gain = huntRewardMoney[enemy] || 300;
  return change(state => { state.money += gain; return gain; });
}
export function buyItem(id) {
  const item = shopItems[id];
  return change(state => {
    const have = state.items[id] || 0;
    if (state.money < item.price) throw new Error('お金が足りません。');
    state.money -= item.price;
    // ポーチがいっぱいならアイテムボックスへ
    if (have < item.max) { state.items[id] = have + 1; return 'pouch'; }
    state.box[id] = (state.box[id] || 0) + 1; return 'box';
  });
}
export function useItem(id) {
  return change(state => {
    if (!(state.items[id] > 0)) return false;
    state.items[id]--;
    return true;
  });
}

// アイテムボックス ⇔ ポーチ（持っていく道具）
export function moveItem(id, toPouch, count = 1) {
  const item = shopItems[id];
  return change(state => {
    const pouch = state.items[id] || 0, box = state.box[id] || 0;
    const n = toPouch ? Math.min(count, box, item.max - pouch) : Math.min(count, pouch);
    if (n <= 0) throw new Error(toPouch ? 'これ以上持てません。' : 'ポーチにありません。');
    state.items[id] = pouch + (toPouch ? n : -n);
    state.box[id] = box + (toPouch ? -n : n);
    return n;
  });
}
export function ownedEquipment(state = progress()) {
  return allEquipment.filter(item => state.crafted[item.id]);
}

// ===== ステージ（順番に解放）と雑魚（もんだんの魔物） =====
// ステージは前のステージの大型モンスターをすべて狩ると開く。テストモード（集会所の題字を5回タップ）なら全部開く
export const STAGES = [
  {n:1, name:'草原', bosses:['meadow_bull','boar','rhino'],
    mobs:['slime','field_rat','wild_boar']}, // ゴブリンとゴブリン弓兵は、いったん出さない（戻すときはここに足す）
  {n:2, name:'緑風の森林', bosses:['wolf','stag_beetle','forest_rabbit'],
    mobs:['forest_wolf','beetle','worker_bee']},
  {n:3, name:'沼地', bosses:['giant_frog','swamp_croc','mushroom'],
    mobs:['poison_frog','leech','spore_mushroom']},
  {n:4, name:'蒼流の水辺', bosses:['turtle','thunderEel','aquarios'], mobs:[]}, // 雑魚はまだいない
];
// ドカドンの雑魚ID → もんだんの魔物ID（キノコの雑魚だけ、ボスの「沼冠の菌王」とIDが重なるので名前を変えている）
const mobSource = {spore_mushroom:'mushroom'};
const mondanId = id => mobSource[id] || id;
const ownName = {slime:'スライム'}; // 三面図が青いので「グリーン」を外した
export const mobName = id => ownName[id] || mondan.enemies[mondanId(id)]?.name || id;
export const stageOf = id => STAGES.find(stage => stage.bosses.includes(id) || stage.mobs.includes(id))?.n || 1;
export function testMode() { try { return localStorage.getItem('dokadon_test') === '1'; } catch { return false; } }
export function toggleTestMode() {
  const on = !testMode();
  try { on ? localStorage.setItem('dokadon_test','1') : localStorage.removeItem('dokadon_test'); } catch {}
  return on;
}
export function stageOpen(n, state = progress()) {
  if (n <= 1 || testMode()) return true;
  const before = STAGES[n-2];
  return Boolean(before) && before.bosses.every(id => state.cleared[id]);
}
export function stageCleared(n, state = progress()) {
  return STAGES[n-1]?.bosses.every(id => state.cleared[id]) || false;
}
export function markCleared(id) {
  return change(state => { state.cleared[id] = (state.cleared[id] || 0) + 1; });
}

// 雑魚の討伐クエスト（もんだんの「〜の討伐」と同じ報酬。もんだんにないものは同じ形で作った）
const mobQuestReward = {
  goblin:{money:240, mats:{goblin_hide:2}}, goblin_archer:{money:240, mats:{goblin_string:2}},
  slime:{money:240, mats:{slime_gel:2}}, field_rat:{money:240, mats:{herb:2}}, wild_boar:{money:240, mats:{boar_hide:2}},
  forest_wolf:{money:300, mats:{beast_hide:2}}, beetle:{money:300, mats:{hard_shell:2}},
  worker_bee:{money:300, mats:{poison_spore:2}},
  poison_frog:{money:300, mats:{toxic_gland:2}}, leech:{money:300, mats:{leech_skin:2}},
  spore_mushroom:{money:300, mats:{poison_spore:2}},
};
export const MOB_QUESTS = Object.fromEntries(STAGES.flatMap(stage => stage.mobs.map(mob => ['min_'+mob, {
  id:'min_'+mob, stage:stage.n, mob, count:10, name:mobName(mob)+'の討伐',
  ...mobQuestReward[mob],
}])));
// ステージの雑魚をまとめて退治（どの雑魚でも数える）
const mixedReward = {1:{money:420, mats:{boar_hide:2, slime_gel:2}}, 2:{money:520, mats:{beast_hide:2, hard_shell:2}},
  3:{money:520, mats:{toxic_gland:2, swamp_moss:2}}};
for (const stage of STAGES) if (stage.mobs.length) MOB_QUESTS['mix_'+stage.n] = {id:'mix_'+stage.n, stage:stage.n, mob:'any', count:15,
  name:stage.name+'の雑魚退治', ...mixedReward[stage.n]};
export const mobQuestTarget = q => q.mob === 'any' ? STAGES[q.stage-1].name+'の雑魚' : mobName(q.mob);
export const mobMaterials = new Set(STAGES.flatMap(stage => stage.mobs.flatMap(mob =>
  Object.keys(mondan.dropTables[mondan.enemies[mondanId(mob)].table] || {}))));
Object.values(MOB_QUESTS).forEach(quest => Object.keys(quest.mats).forEach(id => mobMaterials.add(id)));

// 雑魚を1体倒したときの素材（もんだんのドロップ表をそのまま使う。rare はレア素材率スキル）
export function awardMob(mob, rare = 0, random = Math.random) {
  const table = mondan.dropTables[mondan.enemies[mondanId(mob)].table] || {};
  return change(state => {
    const gained = {};
    for (const [id, [chance, min, max]] of Object.entries(table)) {
      if (random() >= Math.min(1, chance*(1+rare/100))) continue;
      const quantity = min + Math.floor(random()*(max-min+1));
      gained[id] = quantity;
      state.materials[id] = (state.materials[id] || 0) + quantity;
    }
    return gained;
  });
}
export function completeMobQuest(id) {
  const quest = MOB_QUESTS[id];
  return change(state => {
    state.money += quest.money;
    for (const [mat, quantity] of Object.entries(quest.mats)) state.materials[mat] = (state.materials[mat] || 0) + quantity;
    state.cleared[id] = (state.cleared[id] || 0) + 1;
    return {money:quest.money, mats:quest.mats};
  });
}

// 雑魚素材の装備（もんだんのシリーズ。数値とスキルはもんだんのまま）
export const MOB_GEAR = [
  {stage:1, name:'草原の雑魚素材', items:['cloth_cap','cloth','cloth_gloves','cloth_belt','cloth_boots','goblin_cap','goblin_vest','goblin_gloves','goblin_belt','goblin_boots',
    'leather_cap','leather_vest','leather_gloves','leather_belt','leather_boots','goblin_bow','hunter_sword']},
  {stage:2, name:'森林の雑魚素材', items:['beast_hood','beast_vest','beast_gloves','beast_belt','beast_boots',
    'beetle_helm','beetle_vambrace','beetle_greaves','beast_lance','beast_db']},
  {stage:3, name:'沼地の雑魚素材', items:['frog_hood','frog_vest','frog_gloves','frog_belt','frog_boots',
    'frog_lance']},
];
// ドカドンにまだいないボスの素材を使うレシピは、同じステージの雑魚素材に置きかえる
const mobCost = {
  leather_cap:{goblin_hide:2, scrap_iron:1}, leather_belt:{goblin_hide:2, goblin_string:1}, leather_boots:{goblin_hide:2, slime_gel:1},
  beast_vest:{beast_hide:3, poison_spore:1}, beast_belt:{beast_hide:2, poison_spore:1},
  beetle_helm:{hard_shell:2, slime_gel:1}, beetle_vambrace:{hard_shell:2, scrap_iron:1},
  frog_lance:{toxic_gland:4}, frog_vest:{toxic_gland:3, swamp_moss:1}, frog_belt:{toxic_gland:1, swamp_moss:2}, // 毒袋（膨張体の素材）は手に入らない
};
for (const [id, cost] of Object.entries(mobCost)) if (all.has(id)) all.get(id).cost = cost;
// ゴブリンが出ない間は、その素材を草原の雑魚の素材に読みかえる（ステージに戻せば元のレシピに戻る）
const standIn = {goblin_hide:'boar_hide', goblin_string:'herb', scrap_iron:'slime_gel'};
if (!STAGES.some(stage => stage.mobs.includes('goblin'))) for (const item of all.values()) {
  if (!item.cost || !Object.keys(item.cost).some(id => standIn[id])) continue;
  const cost = {};
  for (const [id, quantity] of Object.entries(item.cost)) cost[standIn[id] || id] = (cost[standIn[id] || id] || 0)+quantity;
  item.cost = cost;
}

// ===== 防具スキル（もんだんと同じ：ポイント10・15・20で1〜3段階） =====
export const armorSkills = gear.armorSkills;
const skillStep = n => [10,15,20][n-1] ?? 20+5*(n-3);
export function skillText(skills) {
  return Object.entries(skills || {}).filter(([id]) => armorSkills[id])
    .map(([id, points]) => `${armorSkills[id].name}+${points}`).join(' ');
}
export function skillLevels(equip) {
  const points = {};
  for (const id of Object.values(equip || {})) {
    for (const [skill, value] of Object.entries(all.get(id)?.skills || {})) points[skill] = (points[skill] || 0) + value;
  }
  return Object.entries(points).map(([id, pts]) => {
    const spec = armorSkills[id];
    if (!spec) return null;
    let level = 0;
    while (level < (spec.max || 1) && pts >= skillStep(level+1)) level++;
    return {id, name:spec.name, pts, level, value:level ? spec.vals[level-1] : 0,
      text:level ? spec.fmt.replace('{v}', spec.vals[level-1]) : ''};
  }).filter(Boolean).sort((a, b) => b.level-a.level || b.pts-a.pts);
}
