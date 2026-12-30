import {BOSS_NAMES, BOSS_STATS} from './boss-names.js?v=0.130.0';
import {STAGES, WORLD, sizeOf} from './world.js?v=0.173.0';
import {addWorldGear, replaceMissing} from './world-gear.js?v=0.130.0';
import {WEAPON_AILMENT} from './status-effects.js?v=0.173.0';
import {ELEMENTS, ELEMENT_KEYS, weaponPower} from './elements.js?v=0.173.0';
import {LETTER_BANDS, LETTER_MAX, bandPrice, drawBand, huntLetters, readLetter} from './letters.js?v=0.173.0';
import {breakable} from './boss-parts.js?v=0.173.0';
import {highQuest} from './high-rank.js?v=0.173.0';
export {STAGES};
import {APPEARANCE_KEY,normalizeAppearance} from './lib/jsm/kajutou/appearance.js?v=0.122.0';
export const saveKey = 'kajutou3d_forge_v1';

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('素材・装備データを読み込めませんでした。');
  return response.json();
}

const [catalog, mondan, gear, wardrobe] = await Promise.all([
  load('./data/forge.json'), load('./data/mondan-materials.json'), load('./data/mondan-equipment.json'), load('./img/3d/wardrobe/catalog.json'),
]);
// もんだんの「雷鳴の大鰻」は、禍獣討伐録ではデンキナマズ。セーブが壊れないよう ID はそのままにして、名前だけ変える
const catfish = text => text.replace('雷電ウナギ', '雷鳴の大鯰').replace('大鰻', '大鯰').replace('雷鰻', '雷鯰');
for (const table of [mondan.materials, gear.weapons, gear.armor, gear.extraMaterials, mondan.enemies]) {
  for (const item of Object.values(table || {})) for (const key of ['name', 'desc']) if (item[key]?.includes?.('鰻') || item[key]?.includes?.('雷電ウナギ')) item[key] = catfish(item[key]);
}
addWorldGear(WORLD, mondan, gear); // もんだんに無いモンスターの素材・ドロップ・装備を足す
// ステージ5から先の大型獣：落とす素材は、表のうち装備づくりに使う物。防具の3Dの組は data/world.json の set
const usedMaterials = new Set(Object.values(gear.recipes).flatMap(recipe => Object.keys(recipe.cost || {})));
for (const [id, {set = id}] of Object.entries(BOSS_STATS)) catalog[id] ||= {set, recipes:[],
  materials:Object.keys(mondan.dropTables[mondan.enemies[id].table]).filter(material => usedMaterials.has(material))};
export const bosses = catalog;
// 禍獣討伐録だけの素材は forge.json の大型獣の newMaterials に、落ちる確率・数は drops に書く
export const materials = {...mondan.materials, ...gear.extraMaterials,
  ...Object.assign({}, ...Object.values(catalog).map(boss => boss.newMaterials))};
export const weaponTypes = gear.weaponTypes;
// 弓のほかは、もんだんの1.5倍まで届く（大剣の刃は hunt3d.html の bladeAt）
for (const type of Object.values(weaponTypes)) if (!type.bow) type.range *= 1.5;
export const armorSlots = {head:'頭', body:'胴', arm:'腕', waist:'腰', leg:'脚'};
const modelSets = {
  bull:'bull', wolf:'wolf', boar:'boar', stag:'stag_beetle', toad:'swamp_frog', rabbit:'forest_rabbit',
  rhino:'rhino', hydra:'hydra', venom:'venom_king', turtle:'turtle', eel:'thunder_eel',
  aqua:'sea_dragon', centi:'centipede', grados:'crystal_king', mole:'mole', felg:'felgnas',
  serpent:'crimson_serpent', dragon:'volcano_dragon', wyv:'frost_wyvern',
  croc:'swamp_croc', ape:'ice_ape', mammoth:'eternal_beast', onry:'yomi_samurai', abyss:'abyss_spider',
  armd:'armadillo', hana:'flower_dragon', yado:'hermit_crab', kama:'kama_mantis', sanshou:'salamander',
};
const legacyRecipes = new Map(Object.values(bosses).flatMap(boss =>
  boss.recipes.map(recipe => [recipe.id, {...recipe, modelSet:boss.set}])));
const slots = {arms:'arm', legs:'leg'};
const all = new Map();
for (const [id, item] of Object.entries({...gear.weapons, ...gear.armor})) {
  const sourceRecipe = gear.recipes[gear.indexes.recipesByEquipment[id]?.[0]];
  const set = gear.indexes.armorSetsByPiece[id]?.[0] || (gear.armor[id] && id.startsWith('croc_') ? 'croc' : undefined);
  all.set(id, {id, name:item.name, slot:slots[item.slot] || item.slot, type:item.wtype,
    attack:item.atk, crit:item.crit, defense:item.def, modelSet:item.look || modelSets[set],
    ...(item.el ? {element:item.el} : {}), boss:item.boss, ...(item.st ? {status:{k:WEAPON_AILMENT[item.st.k], n:item.st.buildup}} : {}), skills:item.skills, cost:sourceRecipe?.cost ?? null});
}
for (const [id, recipe] of legacyRecipes) {
  all.set(id, {...all.get(id), ...recipe, type:recipe.slot === 'weapon' ? 'greatsword' : undefined});
}
// 布シリーズ：もんだんには「布の服」しかないので、残りの部位と作り方は禍獣討伐録で足す
const clothSeries = [
  ['cloth_cap','布の頭巾','head',2,{goblin_string:1}], ['cloth','布の服','body',3,{goblin_string:2}],
  ['cloth_gloves','布の手甲','arm',2,{goblin_string:1}], ['cloth_belt','布の腰巻き','waist',2,{goblin_string:1}],
  ['cloth_boots','布の靴','leg',2,{goblin_string:1}],
];
for (const [id, name, slot, defense, cost] of clothSeries) all.set(id, {...all.get(id), id, name, slot, defense, cost, modelSet:'cloth'});
for (const id of ['leather_cap','leather_vest','leather_gloves','leather_belt','leather_boots']) all.get(id).modelSet = 'leather';
// ===== 属性・状態異常の武器（どの獣が何を持つかは elements.js の BEAST_POWER。数値は試し。docs/GAME_DESIGN.md の7と9） =====
// 禍獣討伐録だけの武器：[id の頭, 名前, 状態異常, たまりやすさ, 攻撃, 素材, 種類, 大型獣]
const kinds = {sword:['sword','剣',8], greatsword:['gs','大剣',4], tachi:['tachi','太刀',10], dual:['dual','双剣',12], hammer:['hammer','槌',2], lance:['lance','槍',8], bow:['bow','弓',10]};
for (const [key, label, k, n, attack, cost, types, boss] of [
  ['bee','蜂針の','poison',10,17,{poison_spore:4, hard_shell:2},Object.keys(kinds)],
  ['beetle','甲虫の','soft',11,18,{hard_shell:5, slime_gel:2},['greatsword','hammer']],
  ['shroom','菌王の','sleep',13,25,{king_cap:4, king_core:2, poison_spore:3},Object.keys(kinds),'mushroom'],
]) for (const type of types) {
  const [tail, word, crit] = kinds[type], id = key+'_'+tail;
  all.set(id, {id, name:label+word, slot:'weapon', type, attack, crit, status:{k, n}, cost, ...(boss ? {boss} : {})});
}
// もんだんのデータより、元の獣に合う属性・状態異常を優先する
for (const item of all.values()) {
  const power = item.slot === 'weapon' && !item.id.startsWith('shroom_') && weaponPower(item);
  if (!power) continue;
  if (power.element) item.element = power.element; else delete item.element;
  if (power.status) item.status = power.status; else delete item.status;
}

// 鉄の武器は最初から全種類持っている（作らなくてよい）
const ironWeapons = {sword:'iron_sword', greatsword:'iron_gs', tachi:'iron_tachi', dual:'iron_db',
  hammer:'iron_hammer', lance:'iron_lance', bow:'iron_bow'};
export const starterWeapon = all.get(ironWeapons.greatsword);
const starterWeaponOwnership = Object.fromEntries(Object.values(ironWeapons).map(id => [id, true]));
// 0.123 までのセーブと仲間の装備にある、仮の大剣と訓練用武器のIDは、同じ種類の鉄の武器として読む
const retired = new Map([['starter', ironWeapons.greatsword],
  ...Object.entries(ironWeapons).map(([type, id]) => ['practice_'+type, id])]);
const available = new Map([...all, ...[...retired].map(([old, id]) => [old, all.get(id)])]);
export const allEquipment = [...all.values()];
export const equipment = id => available.get(id);

// 着た時の3Dの組。まだ3Dが無い組は、data/world.json の standIn にある似た組で代わりをする（3Dを足せば自動でそちらになる）。組が決まっていない防具は革の見た目
export const wearSet = item => { let set = item?.modelSet; for (let n = 0; set && !wardrobe.sets[set] && n < 3; n++) set = WORLD.standIn[set]; return set || (item ? 'leather' : 'none'); };

export function armorRecipe(id, slot) {
  const item = available.get(id);
  if (item?.slot === slot) return item;
  // Saves from the first forge stored the 3D set ID instead of the item ID.
  const boss = Object.values(bosses).find(entry => entry.set === id);
  return available.get(boss?.recipes.find(recipe => recipe.slot === slot)?.id);
}

// 「クリア記録」ができる前のセーブ：その大型獣の素材を持ったことがあれば狩ったことにする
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

// 小型獣から手に入れた素材の記録（found）。同じ素材をほかの獣も落とすので、鍛冶処はこれで「その獣の素材」かを見る
export const foundKey = (mob, id) => mob+'-'+id;  // 引き継ぎで通る文字だけを使う
const markFound = (state, mob, gained) => { for (const id of Object.keys(gained)) state.found[foundKey(mob, id)] = 1; };
// 記録ができる前のセーブ：その獣の討伐依頼を達成したか、ほかに落とす相手を狩っていないのに素材があれば、その獣から手に入れたことにする
function inferFound(stored, cleared) {
  const state = {found:{}};
  for (const mob of STAGES.flatMap(stage => stage.mobs)) for (const id of mobDrops(mob)) {
    if (!Object.hasOwn(stored?.materials || {}, id)) continue;
    const others = [...Object.keys(bosses).filter(boss => bosses[boss].materials.includes(id)),
      ...Object.values(MOB_QUESTS).filter(quest => quest.mob !== mob && quest.mats[id]).map(quest => quest.id)];
    if (cleared['min_'+mob] || !others.some(other => cleared[other])) markFound(state, mob, {[id]:1});
  }
  return state.found;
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
  const cleared = stored?.cleared || inferCleared(stored);
  return { materials: stored?.materials || {}, crafted: {...(stored?{...stored.crafted,[starterArmor]:true}:starterOwnership),...starterWeaponOwnership},
    armor: stored?(stored.armor||{body:starterArmor}):{...starterArmorSet}, weapon: retired.get(stored?.weapon) || stored?.weapon || starterWeapon.id,
    money: stored?.money ?? 300, items: stored?.items || {potion: 2}, box: stored?.box || {},
    letters: stored?.letters || {}, cleared, found: stored?.found || inferFound(stored, cleared), hunterName:normalizeName(stored?.hunterName) };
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
  if(!name)throw new Error('狩人の名前は1〜16文字で入力してください。');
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

// ===== 手紙（letters.js）。身につける手紙は1通で、armor の charm に入れる =====
export const ownedLetters = (state = progress()) => Object.entries(state.letters).map(([code, count]) => ({...readLetter(code), code, count}))
  .filter(letter => letter.name && letter.count > 0).sort((a, b) => b.tier-a.tier || b.points-a.points || (a.code < b.code ? -1 : 1));
export const currentLetter = state => state.letters[state.armor.charm] > 0 ? readLetter(state.armor.charm) : null;
export const letterText = letter => letter ? `${letter.name}（${skillText(letter.skills)}）` : 'なし';
const letterCount = state => ownedLetters(state).reduce((sum, letter) => sum+letter.count, 0);
function dropLetter(state, code, n) {
  const letter = readLetter(code);
  state.letters[code] -= n; state.money += letter.price*n;
  if (state.letters[code] <= 0) delete state.letters[code];
}
// もらった手紙を入れる。持ちきれない分は、身につけている物のほかで、いちばん安い物から売る。戻り値は売った数
function keepLetters(state, codes) {
  for (const code of codes) state.letters[code] = (state.letters[code] || 0)+1;
  let sold = 0;
  for (let over = letterCount(state)-LETTER_MAX; over > 0; over--, sold++) {
    const spare = ownedLetters(state).filter(letter => letter.count > (letter.code === state.armor.charm ? 1 : 0)).sort((a, b) => a.price-b.price);
    dropLetter(state, spare[0].code, 1);
  }
  return sold;
}
// 狩りでもらう手紙。戻り値は画面に出す文字（なければ空）
export function awardLetters(kind, stage, rare = 0, random = Math.random) {
  const codes = huntLetters(kind, stage, rare, random);
  if (!codes.length) return Promise.resolve('');
  return change(state => {
    const sold = keepLetters(state, codes);
    return codes.map(code => letterText(readLetter(code))).join('、')+(sold ? `　持ちきれない手紙を${sold}通売りました` : '');
  });
}
export const openBands = (state = progress()) => LETTER_BANDS.filter(band => stageOpen(band.start, state));
export function buyLetters(start, n, random = Math.random) {
  return change(state => {
    const band = openBands(state).find(entry => entry.start === start), price = band && bandPrice(band, n);
    if (!band) throw new Error('まだ引けません。');
    if (state.money < price) throw new Error('お金が足りません。');
    state.money -= price;
    const codes = Array.from({length:n}, () => drawBand(band, random)), sold = keepLetters(state, codes);
    return {letters:codes.map(readLetter), sold};
  });
}
export function equipLetter(code) {
  return change(state => {
    if (code !== 'none' && !(state.letters[code] > 0 && readLetter(code))) throw new Error('その手紙は持っていません。');
    state.armor.charm = code;
  });
}
// 売る：身につけている1通は残す。戻り値は {売った数, お金}
export function sellLetters(wanted) { // wanted：{手紙: 数}
  return change(state => {
    const before = state.money; let count = 0;
    for (const [code, asked] of Object.entries(wanted)) {
      if (!readLetter(code)) continue;
      const n = Math.min(asked, (state.letters[code] || 0)-(code === state.armor.charm ? 1 : 0));
      if (n > 0) { dropLetter(state, code, n); count += n; }
    }
    if (!count) throw new Error('身につけている手紙は売れません。');
    return {count, money:state.money-before};
  });
}

export function materialText(items) {
  return Object.entries(items).map(([id, quantity]) => `${materials[id].name} ×${quantity}`).join('、');
}

// broken：壊した部位のid。壊すと、その部位の素材が必ず1つ（半々で2つ）増える
// rare：レア素材率スキル（必ず出る素材には関係ない）
// rolls：素材を何回分引くか（上位は多い）
export function awardHunt(enemy, broken = [], rare = 0, random = Math.random, rolls = 1) {
  const boss = bosses[enemy];
  const table = {...mondan.dropTables[mondan.enemies[enemy].table], ...boss.drops};
  return change(state => {
    const gained = {};
    for (const id of Array(rolls).fill(boss.materials).flat()) {
      const [chance, min, max] = table[id];
      if (random() >= Math.min(1, chance*(1+rare/100))) continue;
      const quantity = min + Math.floor(random()*(max-min+1));
      gained[id] = (gained[id] || 0) + quantity;
      state.materials[id] = (state.materials[id] || 0) + quantity;
    }
    const guaranteed = boss.guaranteedMaterial;
    if (guaranteed && !gained[guaranteed]) {
      gained[guaranteed] = table[guaranteed][1];
      state.materials[guaranteed] = (state.materials[guaranteed] || 0) + gained[guaranteed];
    }
    for (const id of new Set(broken)) {
      const part = breakable(enemy, id); if (!materials[part?.mat]) continue;
      const quantity = 1 + (random() < .5);
      gained[part.mat] = (gained[part.mat] || 0) + quantity;
      state.materials[part.mat] = (state.materials[part.mat] || 0) + quantity;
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
    if (weapon?.slot !== 'weapon' || !state.crafted[weapon.id]) {
      throw new Error('先に武器を作ってください。');
    }
    state.weapon = weapon.id;
  });
}

export function currentWeapon(state) {
  const weapon = available.get(state.weapon);
  return weapon?.slot === 'weapon' && state.crafted[weapon.id] ? weapon : starterWeapon;
}

// ===== 村：お金（文）と道具 =====
export const shopItems = {
  potion: {name:'回復薬', price:60, max:10, heal:50, text:'体力を50回復する。狩りの中で納刀して飲む。'},
  pitfall: {name:'落とし穴', short:'落とし穴', price:200, max:2, text:'地面に仕掛け、かかった獣を穴に落として、しばらく動けなくする。飛ぶ小型獣は落ちない。'},
  shock: {name:'しびれ罠', short:'しびれ罠', price:200, max:2, text:'地面に仕掛け、かかった獣をしびれさせて、しばらく動けなくする。'},
};
export const huntRewardMoney = {meadow_bull:400, boar:420, rhino:480, wolf:600, stag_beetle:620,
  forest_rabbit:580, giant_frog:800, swamp_croc:840, mushroom:900,
  turtle:1050, thunderEel:1000, aquarios:1100, ...Object.fromEntries(Object.entries(BOSS_STATS).map(([id, boss]) => [id, boss.money]))};
export const highMoney = quest => Math.round((huntRewardMoney[quest.boss] || 300)*quest.money/10)*10;
export function awardMoney(enemy) {
  const high = highQuest(enemy), gain = high ? highMoney(high) : huntRewardMoney[enemy] || 300;
  return change(state => { state.money += gain; return gain; });
}
export function buyItem(id) {
  const item = shopItems[id];
  return change(state => {
    const have = state.items[id] || 0;
    if (state.money < item.price) throw new Error('お金が足りません。');
    state.money -= item.price;
    // 道具袋がいっぱいなら道具蔵へ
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

// 道具蔵 ⇔ 道具袋（持っていく道具）
export function moveItem(id, toPouch, count = 1) {
  const item = shopItems[id];
  return change(state => {
    const pouch = state.items[id] || 0, box = state.box[id] || 0;
    const n = toPouch ? Math.min(count, box, item.max - pouch) : Math.min(count, pouch);
    if (n <= 0) throw new Error(toPouch ? 'これ以上持てません。' : '道具袋にありません。');
    state.items[id] = pouch + (toPouch ? n : -n);
    state.box[id] = box + (toPouch ? -n : n);
    return n;
  });
}
export function ownedEquipment(state = progress()) {
  return allEquipment.filter(item => state.crafted[item.id]);
}

// ===== 狩場（順番に解放）と小型獣（もんだんの魔物） =====
// 狩場は前の狩場の大型獣をすべて狩ると開く。テストモード（討伐所の題字を5回タップ）なら全部開く
// 並びと中身は data/world.json の stages（ゴブリンとゴブリン弓兵は、いったん出さない。戻すときは meadow の mobs に足す）
// 禍獣討伐録の小型獣ID → もんだんの魔物ID（キノコの小型獣だけ、大型獣の「沼冠の菌王」とIDが重なるので名前を変えている）
const mobSource = {spore_mushroom:'mushroom'};
const mondanId = id => mobSource[id] || id;
const ownName = {slime:'スライム', eel:'雷電ウナギ'}; // 三面図が青いので「グリーン」を外した
export const mobName = id => ownName[id] || WORLD.mobs[id]?.name || mondan.enemies[mondanId(id)]?.name || id;
export const stageOf = id => STAGES.find(stage => stage.bosses.includes(id) || stage.mobs.includes(id))?.n || 1;
export function testMode() { try { return localStorage.getItem('kajutou_test') === '1'; } catch { return false; } }
export function toggleTestMode() {
  const on = !testMode();
  try { on ? localStorage.setItem('kajutou_test','1') : localStorage.removeItem('kajutou_test'); } catch {}
  return on;
}
// 次の狩場が開くまでに狩る数（open）。大型の枠の獣を後から足しても、前に開いた狩場が閉じないようにする
export const stageNeed = stage => Math.min(stage.open ?? stage.bosses.length, stage.bosses.length);
export function stageOpen(n, state = progress()) {
  if (n <= 1 || testMode()) return true;
  const before = STAGES[n-2];
  return Boolean(before) && stageCleared(n-1, state);
}
export function stageCleared(n, state = progress()) {
  const stage = STAGES[n-1];
  return Boolean(stage) && stage.bosses.filter(id => state.cleared[id]).length >= stageNeed(stage);
}
export function markCleared(id) {
  return change(state => {
    state.cleared[id] = (state.cleared[id] || 0) + 1;
    // 共闘でいきなり上位を狩った時も、その獣を狩ったことにする
    const high = highQuest(id); if (high) state.cleared[high.boss] ||= 1;
  });
}

// 小型獣の討伐討伐依頼（もんだんの「〜の討伐」と同じ報酬。もんだんにないものは同じ形で作った）
const mobQuestReward = {
  goblin:{money:240, mats:{goblin_hide:2}}, goblin_archer:{money:240, mats:{goblin_string:2}},
  slime:{money:240, mats:{slime_gel:2}}, field_rat:{money:240, mats:{herb:2}}, wild_boar:{money:240, mats:{boar_hide:2}},
  forest_wolf:{money:300, mats:{beast_hide:2}}, beetle:{money:300, mats:{hard_shell:2}},
  worker_bee:{money:300, mats:{poison_spore:2}},
  poison_frog:{money:300, mats:{toxic_gland:2}}, leech:{money:300, mats:{leech_skin:2}},
  spore_mushroom:{money:300, mats:{poison_spore:2}},
  water_lizard:{money:360, mats:{water_scale:2}}, piranha:{money:360, mats:{piranha_tooth:2}}, jellyfish:{money:360, mats:{jelly_gel:2}},
  crab:{money:360, mats:{crab_shell:2}}, eel:{money:360, mats:{eel_sac:2}},
  // ほかは data/world.json（stages の mobMoney と mobs の reward）
  ...Object.fromEntries(STAGES.flatMap(stage => stage.mobs.filter(mob => WORLD.mobs[mob]).map(mob => [mob, {money:WORLD.mobs[mob].money ?? stage.mobMoney, mats:WORLD.mobs[mob].reward}]))),
};
export const MOB_QUESTS = Object.fromEntries(STAGES.flatMap(stage => stage.mobs.map(mob => ['min_'+mob, {
  id:'min_'+mob, stage:stage.n, mob, count:sizeOf(mob) === 'medium' ? 3 : 10, name:mobName(mob)+'の討伐',
  ...mobQuestReward[mob],
}])));
// 狩場の小型獣をまとめて退治（どの小型獣でも数える）
const mixedReward = {meadow:{money:420, mats:{boar_hide:2, slime_gel:2}}, forest:{money:520, mats:{beast_hide:2, hard_shell:2}},
  swamp:{money:520, mats:{toxic_gland:2, swamp_moss:2}}, shore:{money:640, mats:{water_scale:2, crab_shell:2}},
  ...Object.fromEntries(STAGES.filter(stage => stage.mix).map(stage => [stage.key, stage.mix]))};
for (const stage of STAGES) if (stage.mobs.length) MOB_QUESTS['mix_'+stage.n] = {id:'mix_'+stage.n, stage:stage.n, mob:'any', count:10,
  name:stage.name+'の小型獣退治', ...mixedReward[stage.key]};
// 倒す数：共闘では1人増えるごとに、小型獣は3体、中型獣は1体増える
export const mobQuestNeed = (q, players = 1) => q.count+(sizeOf(q.mob) === 'medium' ? 1 : 3)*Math.max(0, players-1);
// 倒すと数に入る相手。「どれでも」の依頼は小型獣だけ
export const mobQuestPool = q => q.mob === 'any' ? STAGES[q.stage-1].mobs.filter(id => sizeOf(id) === 'small') : [q.mob];
export const mobQuestTarget = q => q.mob === 'any' ? STAGES[q.stage-1].name+'の小型獣' : mobName(q.mob);
const mobDrops = mob => Object.keys(mondan.dropTables[mondan.enemies[mondanId(mob)].table] || {});
export const mobMaterials = new Set(STAGES.flatMap(stage => stage.mobs.flatMap(mobDrops)));
Object.values(MOB_QUESTS).forEach(quest => Object.keys(quest.mats).forEach(id => mobMaterials.add(id)));

// 小型獣を1体倒したときの素材（もんだんのドロップ表をそのまま使う。rare はレア素材率スキル）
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
    markFound(state, mob, gained);
    return gained;
  });
}
export function completeMobQuest(id) {
  const quest = MOB_QUESTS[id];
  return change(state => {
    state.money += quest.money;
    for (const [mat, quantity] of Object.entries(quest.mats)) state.materials[mat] = (state.materials[mat] || 0) + quantity;
    if (quest.mob !== 'any') markFound(state, quest.mob, quest.mats);
    state.cleared[id] = (state.cleared[id] || 0) + 1;
    return {money:quest.money, mats:quest.mats};
  });
}

// 小型獣素材の装備（もんだんのシリーズ。数値とスキルはもんだんのまま）
export const MOB_GEAR = [
  {stage:1, name:'草原の小型獣素材', items:['cloth_cap','cloth','cloth_gloves','cloth_belt','cloth_boots','goblin_cap','goblin_vest','goblin_gloves','goblin_belt','goblin_boots',
    'leather_cap','leather_vest','leather_gloves','leather_belt','leather_boots','goblin_bow','hunter_sword']},
  {stage:1, name:'大鎌蟷螂の素材', items:['kama_head','kama_body','kama_arms','kama_waist','kama_legs','kama_sword']},
  {stage:2, name:'森林の小型獣素材', items:['beast_hood','beast_vest','beast_gloves','beast_belt','beast_boots',
    'beetle_helm','beetle_vambrace','beetle_greaves','beast_lance','beast_db','beetle_gs','beetle_hammer',
    'bee_sword','bee_gs','bee_tachi','bee_dual','bee_hammer','bee_lance','bee_bow']},
  {stage:3, name:'沼地の小型獣素材', items:['frog_hood','frog_vest','frog_gloves','frog_belt','frog_boots',
    'frog_lance']},
  {stage:3, name:'大山椒魚の素材', items:['sanshou_helm','sanshou_mail','sanshou_vambrace','sanshou_faulds','sanshou_greaves','sanshou_bow','sanshou_dual']},
];
// 禍獣討伐録にまだいない大型獣の素材を使うレシピは、同じ狩場の小型獣素材に置きかえる
const mobCost = {
  leather_cap:{goblin_hide:2, scrap_iron:1}, leather_belt:{goblin_hide:2, goblin_string:1}, leather_boots:{goblin_hide:2, slime_gel:1},
  beast_vest:{beast_hide:3, poison_spore:1}, beast_belt:{beast_hide:2, poison_spore:1},
  beetle_helm:{hard_shell:2, slime_gel:1}, beetle_vambrace:{hard_shell:2, scrap_iron:1},
  frog_lance:{toxic_gland:4}, frog_vest:{toxic_gland:3, swamp_moss:1}, frog_belt:{toxic_gland:1, swamp_moss:2}, // 毒袋（膨張体の素材）は手に入らない
  venom_helm:{venom_shell:2, venom_king_fang:1}, venom_mail:{venom_shell:3, toxic_gland:2}, venom_faulds:{venom_shell:2, venom_king_fang:1, toxic_gland:1},
};
for (const [id, cost] of Object.entries(mobCost)) if (all.has(id)) all.get(id).cost = cost;
// ゴブリンと屍人（りょうさん決定で削除）が出ない間は、その素材を同じ狩場の小型獣の素材に読みかえる（狩場に戻せば元のレシピに戻る）
const lives = mob => STAGES.some(stage => stage.mobs.includes(mob));
const standIn = {slime_gel__mud_whale:'slime_gel', ...(lives('goblin') ? {} : {goblin_hide:'boar_hide', goblin_string:'herb', scrap_iron:'slime_gel'}), ...(lives('zombie') ? {} : {rotten_cloth:'old_bone'})};
for (const item of all.values()) {
  if (!item.cost || !Object.keys(item.cost).some(id => standIn[id])) continue;
  const cost = {};
  for (const [id, quantity] of Object.entries(item.cost)) cost[standIn[id] || id] = (cost[standIn[id] || id] || 0)+quantity;
  item.cost = cost;
}

// まだ出てこないモンスターの素材を使うレシピは、同じ狩場の小型獣の素材に読みかえる
replaceMissing({all, gear, mondan, bosses, STAGES, materials, WORLD, mondanId});

// ===== 防具スキル（もんだんと同じ：ポイント10・15・20で1〜3段階。効き目の数値ももんだんのまま） =====
// 名前と説明は、3Dの狩りの言葉と効き方に合わせる。wait：効かせる遊び（角笛・採取）がまだない
const skillWords = {
  weakness:{fmt:'弱点への攻撃の会心率 +{v}%'}, boss_hunter:{name:'大型獣特効', fmt:'大型獣へのダメージ +{v}%'},
  minion_hunter:{name:'小型獣特効', fmt:'小型獣へのダメージ +{v}%'}, hp_up:{fmt:'最大体力 +{v}'}, regen:{fmt:'体力が毎秒 {v} ずつ回復'},
  flinch_free:{fmt:'攻撃を受けた時の吹き飛び -{v}%（100%なら小さな攻撃でひるまず、大きな攻撃でも倒れない）'},
  status_res:{fmt:'状態異常のたまりやすさ -{v}%（100%ならかからない）'}, heal_up:{fmt:'回復薬の回復量 +{v}%'}, charge_up:{name:'溜め短縮', fmt:'溜めの速さ +{v}%'},
  // もんだんは回復薬に2秒かかり、そこから0.3・0.6・0.9秒短くなる。こちらは飲む時間が違うので、同じ割合で短くする
  item_speed:{name:'道具使用高速化', vals:[15,30,45], fmt:'回復薬を飲む時間と、罠を仕掛ける時間 -{v}%'},
  renkiri:{fmt:'ダメージを受けずに3秒以内に続けて攻撃を当てると、ダメージ +{v}%'}, rare_up:{fmt:'確定でない素材の出る確率 {v}%増し'},
  item_power:{name:'道具使用強化', wait:true}, gather_up:{wait:true},
  // もんだんは助け起こす時間が1.5・3・4.5秒短くなる。こちらは4秒で助け起こせるので、割合に直した（試し）
  rescue:{vals:[25,50,75], fmt:'倒れた仲間を助け起こす時間 -{v}%'},
};
export const armorSkills = Object.fromEntries(Object.entries(gear.armorSkills).map(([id, spec]) => [id, {...spec, ...skillWords[id]}]));
const skillStep = n => [10,15,20][n-1] ?? 20+5*(n-3);
export function skillText(skills) {
  return Object.entries(skills || {}).filter(([id]) => armorSkills[id])
    .map(([id, points]) => `${armorSkills[id].name}+${points}`).join(' ');
}
const wornArmor = equip => Object.keys(armorSlots).map(slot => armorRecipe(equip?.[slot], slot)).filter(Boolean);
export function skillLevels(equip) {
  const points = {};
  for (const item of [...wornArmor(equip), readLetter(equip?.charm)]) for (const [skill, value] of Object.entries(item?.skills || {})) points[skill] = (points[skill] || 0) + value;
  return Object.entries(points).map(([id, pts]) => {
    const spec = armorSkills[id];
    if (!spec) return null;
    let level = 0;
    while (level < (spec.max || 1) && pts >= skillStep(level+1)) level++;
    return {id, name:spec.name, pts, level, wait:Boolean(spec.wait), next:level < (spec.max || 1) ? skillStep(level+1) : 0, value:level ? spec.vals[level-1] : 0,
      text:level ? spec.fmt.replace('{v}', spec.vals[level-1]) : ''};
  }).filter(Boolean).sort((a, b) => b.level-a.level || b.pts-a.pts);
}

// シリーズ効果（もんだんと同じ）：同じシリーズを2部位で eff2、5部位そろえると eff も加わる
// 属性は生き物に合わせる（elements.js の BEAST_POWER と同じ考え）。もんだんの土竜は雷、百足は火、怨霊武者は水だった
gear.armorSets.mole.eff = {statusPct:10};
gear.armorSets.centi.eff = {statusPct:8};
gear.armorSets.onry.eff = {elemAtk:{mei:10}};
gear.seriesResistances.bwolf = {thunder:3, mei:-2}; // 雷の武器になる黒狼が、もんだんでは雷に弱かったので入れかえた
// [狩りでの効き目の名前, 説明]。elemAtk（属性攻撃）だけは、属性ごとの表で持つ
const setWords = {atk:['atk','攻撃力 +{v}'], def:['def','防御力 +{v}'], maxHp:['hp','最大体力 +{v}'], crit:['crit','会心率 +{v}%'], critDmg:['critDmg','会心ダメージ +{v}%'],
  weakCrit:['weak','弱点への会心率 +{v}%'], bossDmgPct:['boss','大型獣へのダメージ +{v}%'], minionDmgPct:['minion','小型獣へのダメージ +{v}%'], dmgCut:['cut','受けるダメージ -{v}%'],
  healPct:['heal','回復薬の回復量 +{v}%'], regen:['regen','体力が毎秒 {v} ずつ回復'], dodgeDistPct:['dodge','回避距離 +{v}%'], statusPct:['status','武器の状態異常のたまりやすさ +{v}%']};
const effectText = effect => Object.entries(effect || {}).flatMap(([key, value]) => key === 'elemAtk'
  ? Object.entries(value).map(([element, v]) => `武器の${ELEMENTS[element].name}属性ダメージ +${v}%`) : [setWords[key][1].replace('{v}', value)]).join('、');
export function setBonuses(equip) {
  const count = {};
  for (const item of wornArmor(equip)) for (const id of gear.indexes.armorSetsByPiece[item.id] || []) count[id] = (count[id] || 0)+1;
  return Object.entries(count).map(([id, n]) => {
    const set = gear.armorSets[id], need = Object.keys(set.pieces).length;
    return {id, name:set.name, bonus:set.bonus, count:n, need, steps:[{need:2, on:n >= 2, effect:set.eff2, text:effectText(set.eff2)}, {need, on:n >= need, effect:set.eff, text:effectText(set.eff)}]};
  });
}
// 防具1つごとの属性耐性（もんだんと同じ：シリーズで決まり、着けた分を足す。1で1%）
export const armorResist = item => gear.seriesResistances[item.id.split('_')[0]] || {};
export const resistText = resist => ELEMENT_KEYS.filter(key => resist?.[key]).map(key => `${ELEMENTS[key].name} ${resist[key] > 0 ? '+' : ''}${resist[key]}%`).join('　');
const skillEffect = {elem_up:'elem', atk_up:'atk', crit_up:'crit', crit_dmg:'critDmg', weakness:'weak', boss_hunter:'boss', minion_hunter:'minion', def_up:'def', hp_up:'hp', dmg_cut:'cut', heal_up:'heal',
  regen:'regen', evade:'evade', rare_up:'rare', status_res:'resist', status_up:'status', flinch_free:'steady', dodge_dist:'dodge', charge_up:'charge', item_speed:'quick', rescue:'aid', renkiri:'chain'};
// いま着ている防具の、スキルとシリーズ効果を合わせた効き目。elemAtk と res は属性ごとの表
export function armorEffects(equip) {
  const fx = {elemAtk:{}, res:{}}, add = (key, value, to = fx) => { if (key) to[key] = (to[key] || 0)+value; };
  const addAll = (table, to) => { for (const [key, value] of Object.entries(table)) add(key, value, to); };
  for (const skill of skillLevels(equip)) if (skill.level) add(skillEffect[skill.id], skill.value);
  for (const set of setBonuses(equip)) for (const step of set.steps) if (step.on) for (const [key, value] of Object.entries(step.effect || {})) {
    if (key === 'elemAtk') addAll(value, fx.elemAtk); else add(setWords[key]?.[0], value);
  }
  for (const item of wornArmor(equip)) addAll(armorResist(item), fx.res);
  return fx;
}
// 画面に出す行：[名前, 説明, 発動しているか]
export function armorEffectRows(equip) {
  const {res} = armorEffects(equip), resist = resistText(res);
  return [...skillLevels(equip).map(s => [`${s.name}${s.level ? ` ${s.level}段階` : ''}（${s.pts}${s.next ? `／${s.next}` : ''}）`, s.wait ? '準備中（まだ効きません）' : s.text || `あと${s.next-s.pts}で発動`, s.level > 0 && !s.wait]),
    ...setBonuses(equip).flatMap(set => set.steps.map(step => [`${set.name} ${step.need}部位（${Math.min(set.count, step.need)}／${step.need}）`, step.text, step.on])),
    ...(resist ? [['属性耐性', resist, Object.values(res).some(value => value > 0)]] : [])];
}
