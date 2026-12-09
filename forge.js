import {allEquipment, armorRecipe, armorSlots, bosses, canForge, currentWeapon, equipArmor,
  equipWeapon, forge, materials, materialText, practiceWeapon, progress, starterWeapon,
  weaponTypes} from './progression.js';

const panel = document.getElementById('forge');
const select = document.getElementById('forge-boss');
const items = document.getElementById('forge-items');
const status = document.getElementById('forge-status');
const stock = document.getElementById('forge-stock');
const weapon = document.getElementById('forge-weapon');
for (const [id, button] of Object.entries({meadow_bull:'暴角獣',boar:'轟牙の大猪',rhino:'草原の鎧犀',
  wolf:'古狼',stag_beetle:'大顎クワガタ',forest_rabbit:'跳ね兎',giant_frog:'毒ガエル',
  swamp_croc:'沼喰いワニ',mushroom:'沼冠の菌王'})) {
  select.add(new Option(button, id));
}

for (const [id,type] of Object.entries(weaponTypes)) select.add(new Option(type.name, 'weapon:'+id));
for (const [id,label] of Object.entries(armorSlots)) select.add(new Option(label+'の防具','armor:'+id));
const dropped = new Set(Object.values(bosses).flatMap(boss => boss.materials));

function render() {
  const state = progress();
  const boss = bosses[select.value];
  const [kind,key] = select.value.split(':');
  const recipes = boss ? allEquipment.filter(item => boss.recipes.length
    ? boss.recipes.some(recipe => recipe.id === item.id) || (item.slot === 'weapon' && item.boss === select.value)
    : item.boss === select.value || item.modelSet === boss.set || boss.equipment?.includes(item.id))
    : kind === 'weapon'
    ? [practiceWeapon(key), ...allEquipment.filter(item => item.type === key)]
    : allEquipment.filter(item => item.slot === key);
  const loot = boss ? boss.materials : Object.keys(state.materials).filter(id => state.materials[id] > 0);
  const activeWeapon = currentWeapon(state);
  weapon.textContent = `装備中の武器：${activeWeapon.name}`;
  stock.textContent = loot.map(id => `${materials[id].name} ×${state.materials[id] || 0}`).join('、') || '所持素材なし';
  const rows = recipes.map(recipe => {
    const row = document.createElement('li');
    const owned = recipe.practice || state.crafted[recipe.id];
    const isWeapon = recipe.slot === 'weapon';
    const equipped = isWeapon ? activeWeapon.id === recipe.id :
      armorRecipe(state.armor[recipe.slot],recipe.slot)?.id === recipe.id;
    const name = document.createElement('strong');
    name.textContent = recipe.name;
    const detail = document.createElement('small');
    detail.textContent = owned ? (isWeapon ? `攻撃 +${recipe.attack}` : `防御 ${recipe.defense}`)
      : recipe.cost ? materialText(recipe.cost) : '作成レシピなし';
    const button = document.createElement('button');
    button.textContent = equipped ? '装備中' : owned ? '装備' : canForge(state, recipe) ? '作る'
      : !recipe.cost || Object.keys(recipe.cost).some(id => !dropped.has(id) && !state.materials[id]) ? '試用のみ' : '素材不足';
    button.disabled = equipped || (!owned && !canForge(state, recipe));
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (owned) {
          await (isWeapon ? equipWeapon(recipe.id) : equipArmor(recipe.slot,recipe.id));
          status.textContent = `${recipe.name}を装備しました。`;
        } else {
          await forge(recipe.id);
          status.textContent = `${recipe.name}を作りました。`;
        }
      } catch (error) {
        status.textContent = error.message;
      }
      render();
    };
    const preview = document.createElement('a');
    preview.className = 'forge-preview';
    preview.textContent = isWeapon ? '試し振り' : '試着';
    const query = new URLSearchParams({previewGear:recipe.id});
    if (boss && select.value !== 'meadow_bull') query.set('enemy',select.value);
    preview.href = 'hunt3d.html?'+query;
    row.append(name, detail, button, preview);
    return row;
  });
  items.replaceChildren(...rows);
  document.getElementById('forge-starter').disabled = activeWeapon.id === starterWeapon.id;
}

select.onchange = render;
document.getElementById('forge-starter').onclick = async () => {
  try { await equipWeapon(starterWeapon.id); } catch (error) { status.textContent = error.message; }
  render();
};
window.addEventListener('pageshow', render);
window.addEventListener('storage', render);
render();
panel.hidden = false;
