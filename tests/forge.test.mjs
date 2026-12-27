// 鍛冶処の品ぞろえ：元になったモンスターの素材を手に入れるまで、装備を出さない（node tests/forge.test.mjs）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root = new URL('../', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, root)));
globalThis.fetch = async path => ({ok:true, json:async () => read(path)});
globalThis.localStorage = {getItem:() => null, setItem() {}};
globalThis.document ??= {addEventListener() {}};
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
const {visibleItems} = await import('../forge.js');
const version = readFileSync(new URL('../forge.js', import.meta.url), 'utf8').match(/progression\.js\?v=[\d.]+/)[0];
const {materials, bosses} = await import('../'+version);
const {breakables} = await import('../boss-parts.js');
const bossDrops = id => [...bosses[id].materials, ...breakables(id).map(part => part.mat)];
const {foundKey, progress, awardMob, awardHunt, completeMobQuest, saveKey} = await import('../'+version);
const show = (ids, found = {}) => visibleItems({materials:Object.fromEntries(ids.map(id => [id, 0])), crafted:{}, found});
const has = (groups, item) => groups.some(group => group.items.some(entry => entry.id === item.id));

const everything = Object.keys(materials), mobs = ['beetle', 'worker_bee', 'poison_frog'];
const every = show(everything, Object.fromEntries(mobs.flatMap(mob => everything.map(id => [foundKey(mob, id), 1]))));
for (const {id, signs, from, items} of every) for (const item of items) {
  const own = Object.keys(item.cost).filter(mat => signs.includes(mat));
  assert.ok(own.length, item.name+' に元の獣の素材が使われていない');
  const found = ids => from ? Object.fromEntries(ids.map(mat => [foundKey(from, mat), 1])) : {};
  assert.ok(has(show(own, found(own)), item), item.name+' が元の獣の素材で出ない');
  // ほかの素材を全部持っていても、元の獣の素材が1つでも欠けていれば出ない
  for (const lack of own) assert.ok(!has(show(from ? everything : everything.filter(mat => mat !== lack), found(own.filter(mat => mat !== lack))), item), `${item.name} が ${lack} なしで出る`);
  // 大型獣の元の素材は、ほかの大型獣からは手に入らない
  if (bosses[id]) for (const other of Object.keys(bosses)) if (other !== id) for (const mat of own) assert.ok(!bossDrops(other).includes(mat), `${id} の ${mat} を ${other} も落とす`);
}
assert.deepEqual(show([]), []);

// 狩りの流れ：大顎クワガタやヤドカリも「硬い甲殻」を落とすが、甲虫の装備は甲虫から手に入れるまで出ない
let saved = null;
globalThis.localStorage = {getItem:key => key === saveKey ? saved : null, setItem(key, value) { if (key === saveKey) saved = value; }};
const start = save => { saved = JSON.stringify({materials:{}, crafted:{}, hunterName:'a', ...save}); };
const beetles = () => visibleItems(progress()).some(group => group.id === 'mob_beetle');
start({}); await awardHunt('stag_beetle', [], 0, () => 0); await awardHunt('hermit_crab', [], 0, () => 0); await completeMobQuest('mix_2');
assert.ok(progress().materials.hard_shell > 0); assert.ok(!beetles(), '甲虫の装備が、ほかの獣の素材で出る');
await awardMob('beetle', 0, () => 0); assert.ok(beetles());
start({}); await completeMobQuest('min_beetle'); assert.ok(beetles());
// 記録ができる前のセーブ
start({materials:{hard_shell:3}, cleared:{stag_beetle:1}}); assert.ok(!beetles());
start({materials:{hard_shell:3}, cleared:{stag_beetle:1, min_beetle:1}}); assert.ok(beetles());
start({materials:{hard_shell:3}, cleared:{}}); assert.ok(beetles());
// 引き継ぎとクラウド保存でも、記録が残る
const {payload, readTransfer} = await import('../save-transfer.js?v=0.165.0');
start({}); await awardMob('beetle', 0, () => 0);
const sent = readTransfer(payload()); assert.equal((sent.save || sent).found[foundKey('beetle', 'hard_shell')], 1);
start({materials:{hard_shell:3}}); assert.ok(!payload().includes('"found"'));
console.log(`forge: ${every.length} groups, ${every.reduce((n, group) => n+group.items.length, 0)} items passed`);
