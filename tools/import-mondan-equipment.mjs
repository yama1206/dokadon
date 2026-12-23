import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const [directory, ...extra] = process.argv.slice(2);
if (!directory || extra.length) {
  console.error('Usage: node tools/import-mondan-equipment.mjs <Mondan repository>');
  process.exit(1);
}

const repo = resolve(directory);
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repo, encoding: 'utf8'}).trim();
// Read the committed source so the recorded revision identifies the input.
const source = execFileSync('git', ['show', revision + ':index.html'], {cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
const start = source.indexOf('const DATA={');
assert(start !== -1, 'Mondan DATA object not found');
const end = /^};/m.exec(source.slice(start));
assert(end, 'Mondan DATA closing brace not found');
const data = source.slice(start, start + end.index);

function section(name) {
  const match = new RegExp('^  ' + name + ':([\\s\\S]*?)^  ([}\\]]),\\r?$', 'm').exec(data);
  assert(match, 'Mondan DATA section not found: ' + name);
  // Evaluate only the selected data literals, with no app globals or external access.
  return runInNewContext('(' + match[1] + match[2] + ')', Object.create(null), {
    timeout: 1000,
    contextCodeGeneration: {strings: false, wasm: false},
  });
}

function index(values, keysFor) {
  const output = Object.create(null);
  for (const [id, value] of Object.entries(values)) {
    for (const key of keysFor(value)) (output[key] ??= []).push(id);
  }
  return output;
}

const weaponTypes = section('weaponTypes');
const weaponSkills = section('weaponSkills');
const equipment = section('equipment');
const armorSets = section('armorSets');
// 手裏剣は禍獣討伐録では使わない
delete weaponSkills[weaponTypes.shuriken?.ws];
delete weaponTypes.shuriken;
for (const [id, item] of Object.entries(equipment)) if (item.wtype === 'shuriken') delete equipment[id];
const weapons = Object.fromEntries(Object.entries(equipment).filter(([, item]) => item.slot === 'weapon'));
const armorSlots = ['head', 'body', 'arms', 'waist', 'legs'];
const armor = Object.fromEntries(Object.entries(equipment).filter(([, item]) => armorSlots.includes(item.slot)));
const armorSkills = Object.fromEntries(Object.entries(section('armorSkills')).map(([id, skill]) => {
  const {apply, ...definition} = skill;
  return [id, definition];
}));
const equipmentRecipes = section('recipes').filter(recipe =>
  recipe.out?.type === 'equip' && (Object.hasOwn(weapons, recipe.out.id) || Object.hasOwn(armor, recipe.out.id)));
assert.equal(new Set(equipmentRecipes.map(recipe => recipe.id)).size, equipmentRecipes.length, 'Duplicate recipe IDs');
const recipes = Object.fromEntries(equipmentRecipes.map(recipe => [recipe.id, recipe]));
const materials = section('materials');
const elements = section('elements');
const statusEffects = section('playerStatus');
const seriesResistances = section('seriesRes');
const materialCatalog = JSON.parse(readFileSync(new URL('../data/mondan-materials.json', import.meta.url), 'utf8'));

for (const [id, weapon] of Object.entries(weapons)) {
  assert(Object.hasOwn(weaponTypes, weapon.wtype), 'Unknown weapon type on ' + id);
  assert(!weapon.el || Object.hasOwn(elements, weapon.el.k), 'Unknown element on ' + id);
  assert(!weapon.st || Object.hasOwn(statusEffects, weapon.st.k), 'Unknown status on ' + id);
}
for (const [id, type] of Object.entries(weaponTypes)) {
  assert(!type.ws || Object.hasOwn(weaponSkills, type.ws), 'Unknown weapon skill on ' + id);
}
for (const [id, set] of Object.entries(armorSets)) {
  for (const [slot, piece] of Object.entries(set.pieces)) {
    assert.equal(armor[piece]?.slot, slot, 'Invalid piece ' + piece + ' in ' + id);
  }
}
for (const [id, piece] of Object.entries(armor)) {
  for (const skill of Object.keys(piece.skills ?? {})) {
    assert(Object.hasOwn(armorSkills, skill), 'Unknown armor skill ' + skill + ' on ' + id);
  }
}

const recipeMaterialIds = new Set(Object.values(recipes).flatMap(recipe => Object.keys(recipe.cost)));
const extraMaterials = {};
for (const id of recipeMaterialIds) {
  assert(Object.hasOwn(materials, id), 'Unknown recipe material ' + id);
  if (!Object.hasOwn(materialCatalog.materials, id)) extraMaterials[id] = materials[id];
}

const catalog = {
  schemaVersion: 1,
  source: {repository: 'mondan', revision},
  weaponTypes,
  weaponSkills,
  elements,
  statusEffects,
  weapons,
  armor,
  armorSets,
  armorSkills,
  seriesResistances,
  recipes,
  extraMaterials,
  indexes: {
    weaponsByType: index(weapons, weapon => [weapon.wtype]),
    weaponsByBoss: index(weapons, weapon => weapon.boss ? [weapon.boss] : []),
    armorBySlot: index(armor, piece => [piece.slot]),
    armorSetsByPiece: Object.create(null),
    recipesByEquipment: index(recipes, recipe => [recipe.out.id]),
    recipesByMaterial: index(recipes, recipe => Object.keys(recipe.cost)),
  },
};
for (const [id, set] of Object.entries(armorSets)) {
  for (const piece of Object.values(set.pieces)) (catalog.indexes.armorSetsByPiece[piece] ??= []).push(id);
}

writeFileSync(new URL('../data/mondan-equipment.json', import.meta.url), JSON.stringify(catalog, null, 2) + '\n');
console.log({
  weaponTypes: Object.keys(weaponTypes).length,
  weapons: Object.keys(weapons).length,
  armor: Object.keys(armor).length,
  armorSets: Object.keys(armorSets).length,
  recipes: equipmentRecipes.length,
});
