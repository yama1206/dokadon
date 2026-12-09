import {bosses, materials, progress, materialText, canForge, forge, equipArmor, equipWeapon, currentWeapon, starterWeapon} from './progression.js';

const panel = document.getElementById('forge');
const select = document.getElementById('forge-boss');
const items = document.getElementById('forge-items');
const status = document.getElementById('forge-status');
const stock = document.getElementById('forge-stock');
const weapon = document.getElementById('forge-weapon');
for (const [id, button] of Object.entries({meadow_bull:'暴角獣',stag_beetle:'大顎クワガタ',forest_rabbit:'跳ね兎'})) {
  select.add(new Option(button, id));
}

function render() {
  const state = progress();
  const {set, recipes, materials: loot} = bosses[select.value];
  const activeWeapon = currentWeapon(state);
  weapon.textContent = `装備中の武器：${activeWeapon.name}`;
  stock.textContent = loot.map(id => `${materials[id].name} ×${state.materials[id] || 0}`).join('、');
  const rows = recipes.map(recipe => {
    const row = document.createElement('li');
    const owned = state.crafted[recipe.id];
    const isWeapon = recipe.slot === 'weapon';
    const equipped = isWeapon ? activeWeapon.id === recipe.id : state.armor[recipe.slot] === set;
    const name = document.createElement('strong');
    name.textContent = recipe.name;
    const detail = document.createElement('small');
    detail.textContent = owned ? (isWeapon ? `攻撃 +${recipe.attack}` : `防御 ${recipe.defense}`) : materialText(recipe.cost);
    const button = document.createElement('button');
    button.textContent = equipped ? '装備中' : owned ? '装備' : canForge(state, recipe) ? '作る' : '素材不足';
    button.disabled = equipped || (!owned && !canForge(state, recipe));
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (owned) {
          await (isWeapon ? equipWeapon(recipe.id) : equipArmor(recipe.slot,set));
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
    row.append(name, detail, button);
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
