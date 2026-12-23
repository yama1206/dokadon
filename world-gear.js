// ===== もんだんに無いモンスターの素材・ドロップ・装備を、data/world.json から作って足す =====
const TYPE = {sword:'剣', greatsword:'大剣', tachi:'太刀', dual:'双剣', hammer:'大槌', lance:'槍', bow:'弓'};
const PARTS = [['head','head','兜',[2,1]], ['body','body','鎧',[4,2]], ['arms','arm','籠手',[2,1]], ['waist','waist','腰当て',[2,2]], ['legs','leg','具足',[3,1]]];

export function addWorldGear(world, mondan, gear) {
  Object.assign(mondan.materials, world.materials);
  for (const [id, table] of Object.entries(world.drops)) { mondan.dropTables[id] = table; mondan.enemies[id] = {name:(world.bosses[id] || world.mobs[id]).name, table:id}; }
  const put = (id, item, cost, stage) => {
    gear[item.wtype ? 'weapons' : 'armor'][id] = item; gear.recipes['r_'+id] = {id:'r_'+id, out:{type:'equip', id}, cost, stage};
    (gear.indexes.recipesByEquipment[id] ||= []).push('r_'+id);
  };
  // gear：series 名前の頭、look 防具の3Dの組（専用の3Dができるまでの代わり）、attack・defense、weapons 作れる武器
  for (const [boss, {series, look, attack, defense, element, skills, mobMaterial, weapons}] of Object.entries(world.gear)) {
    const [common, second, rare] = Object.keys(world.drops[boss]), stage = world.stages.findIndex(s => s.bosses.includes(boss))+1, names = Object.keys(skills);
    for (const type of weapons.split(' ')) put(`w_${boss}_${type}`, {name:series+'の'+TYPE[type], slot:'weapon', wtype:type, atk:type === 'greatsword' ? Math.round(attack*.8) : attack, crit:type === 'dual' || type === 'tachi' ? 15 : 8,
      boss, ...(element ? {el:{k:element, v:14}} : {})}, {[second]:4, [rare]:2, [mobMaterial]:3}, stage);
    PARTS.forEach(([slot, key, part, [a, b]], i) => put(`w_${boss}_${key}`, {name:series+'の'+part, slot, def:defense, boss, look, skills:i%2 ? {[names[1]]:skills[names[1]]+2, [names[0]]:2} : {...skills}},
      {[common]:a, [second]:b, [mobMaterial]:2}, stage));
  }
}

// 手に入らない素材（まだ出てこないモンスターの物）を使うレシピを、同じ狩場の小型獣の素材に読みかえる
export function replaceMissing({all, gear, mondan, bosses, STAGES, WORLD, mondanId}) {
  const found = new Set(['reinforce_orb']);
  for (const boss of Object.values(bosses)) boss.materials.forEach(id => found.add(id));
  for (const stage of STAGES) for (const mob of stage.mobs) Object.keys(mondan.dropTables[mondan.enemies[mondanId(mob)].table] || {}).forEach(id => found.add(id));
  for (const item of all.values()) {
    const recipe = gear.recipes[gear.indexes.recipesByEquipment[item.id]?.[0]], stage = STAGES[(recipe?.stage || 0)-1];
    if (!item.cost || !stage?.mobMoney) continue; // ステージ4までは前からの読みかえのまま
    const mobs = stage.mobs.map(mob => Object.keys(WORLD.mobs[mob].reward)[0]), cost = {}; let n = item.id.length;
    for (const [id, quantity] of Object.entries(item.cost)) { const use = found.has(id) ? id : mobs[n++%mobs.length]; cost[use] = (cost[use] || 0)+quantity; }
    item.cost = cost;
  }
}
