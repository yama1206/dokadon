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
const show = ids => visibleItems({materials:Object.fromEntries(ids.map(id => [id, 0])), crafted:{}});
const names = ids => show(ids).map(group => group.id);

const every = show(Object.keys(materials));
for (const {id, signs, items} of every) {
  assert.ok(signs.length, id+' の元の素材がない');
  for (const item of items) {
    const cost = Object.keys(item.cost);
    assert.ok(cost.some(mat => signs.includes(mat)), item.name+' に元の獣の素材が使われていない');
    // ほかの素材を全部持っていても出ない
    assert.ok(!names(cost.filter(mat => !signs.includes(mat))).includes(id), item.name+' がほかの素材だけで出る');
  }
  for (const sign of signs) assert.ok(names([sign]).includes(id), id+' が '+sign+' で出ない');
  // 大型獣の元の素材は、ほかの大型獣からは手に入らない
  if (bosses[id]) for (const other of Object.keys(bosses)) if (other !== id) for (const sign of signs) assert.ok(!bossDrops(other).includes(sign), `${id} の ${sign} を ${other} も落とす`);
}
assert.deepEqual(names([]), []);
console.log(`forge: ${every.length} groups, ${every.reduce((n, group) => n+group.items.length, 0)} items passed`);
