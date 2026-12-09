export const saveKey = 'dokadon3d_forge_v1';
export const starterWeapon = {id:'starter', name:'鉄の大剣', attack:0};

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('素材・装備データを読み込めませんでした。');
  return response.json();
}

const [catalog, mondan] = await Promise.all([load('./data/forge.json'), load('./data/mondan-materials.json')]);
export const bosses = catalog;
export const materials = mondan.materials;
const sameSlot = (enemy, slot) => bosses[enemy]?.recipes.find(recipe => recipe.slot === slot);
export const armorRecipe = (set, slot) => sameSlot(Object.keys(bosses).find(enemy => bosses[enemy].set === set), slot);
const recipes = new Map(Object.values(bosses).flatMap(boss => boss.recipes).map(recipe => [recipe.id, recipe]));

export function progress() {
  let stored;
  try { stored = JSON.parse(localStorage.getItem(saveKey)); } catch {}
  return { materials: stored?.materials || {}, crafted: stored?.crafted || {},
    armor: stored?.armor || {}, weapon: stored?.weapon || starterWeapon.id };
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
  return change(state => {
    const gained = {};
    for (const id of bosses[enemy].materials) {
      const [chance, min, max] = table[id];
      if (random() >= chance) continue;
      const quantity = min + Math.floor(random()*(max-min+1));
      gained[id] = quantity;
      state.materials[id] = (state.materials[id] || 0) + quantity;
    }
    return gained;
  });
}

export function canForge(state, recipe) {
  return Object.entries(recipe.cost).every(([id, quantity]) => (state.materials[id] || 0) >= quantity);
}

export function forge(id) {
  const recipe = recipes.get(id);
  if (!recipe) throw new Error('装備が見つかりません。');
  return change(state => {
    if (state.crafted[id]) return;
    if (!canForge(state, recipe)) throw new Error('素材が足りません。');
    for (const [material, quantity] of Object.entries(recipe.cost)) state.materials[material] -= quantity;
    state.crafted[id] = true;
  });
}

export function equipArmor(slot, set) {
  return change(state => {
    if (set !== 'none' && !state.crafted[armorRecipe(set, slot)?.id]) throw new Error('先に防具を作ってください。');
    state.armor[slot] = set;
  });
}

export function equipWeapon(id) {
  return change(state => {
    if (id !== starterWeapon.id && (!state.crafted[id] || recipes.get(id)?.slot !== 'weapon')) {
      throw new Error('先に武器を作ってください。');
    }
    state.weapon = id;
  });
}

export function currentWeapon(state) {
  const weapon = recipes.get(state.weapon);
  return weapon?.slot === 'weapon' && state.crafted[state.weapon] ? weapon : starterWeapon;
}
