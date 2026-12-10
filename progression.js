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
export const bosses = catalog;
export const materials = {...mondan.materials, ...gear.extraMaterials};
export const weaponTypes = gear.weaponTypes;
export const armorSlots = {head:'頭', body:'胴', arm:'腕', waist:'腰', leg:'脚'};
const modelSets = {
  bull:'bull', wolf:'wolf', boar:'boar', stag:'stag_beetle', toad:'swamp_frog', rabbit:'forest_rabbit',
  rhino:'rhino', hydra:'hydra', venom:'venom_king', turtle:'turtle', eel:'thunder_eel',
  aqua:'sea_dragon', centi:'centipede', grados:'crystal_king', mole:'mole', felg:'felgnas',
  serpent:'crimson_serpent', dragon:'volcano_dragon', wyv:'frost_wyvern',
};
const legacyRecipes = new Map(Object.values(bosses).flatMap(boss =>
  boss.recipes.map(recipe => [recipe.id, {...recipe, modelSet:boss.set}])));
const slots = {arms:'arm', legs:'leg'};
const all = new Map();
for (const [id, item] of Object.entries({...gear.weapons, ...gear.armor})) {
  const sourceRecipe = gear.recipes[gear.indexes.recipesByEquipment[id]?.[0]];
  const set = gear.indexes.armorSetsByPiece[id]?.[0];
  all.set(id, {id, name:item.name, slot:slots[item.slot] || item.slot, type:item.wtype,
    attack:item.atk, crit:item.crit, defense:item.def, modelSet:modelSets[set],
    element:item.el?.k, boss:item.boss, cost:sourceRecipe?.cost ?? null});
}
for (const [id, recipe] of legacyRecipes) {
  all.set(id, {...all.get(id), ...recipe, type:recipe.slot === 'weapon' ? 'greatsword' : undefined});
}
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

export function progress() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(saveKey)); } catch {}
  return { materials: stored?.materials || {}, crafted: stored?.crafted || {},
    armor: stored?.armor || {}, weapon: stored?.weapon || starterWeapon.id,
    money: stored?.money ?? 300, items: stored?.items || {potion: 2}, box: stored?.box || {} };
}

async function change(update) {
  const write = () => {
    const state = progress();
    const result = update(state);
    localStorage.setItem(saveKey, JSON.stringify(state));
    return result;
  };
  return navigator.locks ? navigator.locks.request(saveKey, write) : write();
}

export function materialText(items) {
  return Object.entries(items).map(([id, quantity]) => `${materials[id].name} ×${quantity}`).join('、');
}

export function awardHunt(enemy, random = Math.random) {
  const table = mondan.dropTables[mondan.enemies[enemy].table];
  const boss = bosses[enemy];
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
  forest_rabbit:580, giant_frog:800, swamp_croc:840, mushroom:900};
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
