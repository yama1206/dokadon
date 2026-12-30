// 手紙（お守り）：くじと狩りの報酬、身につけた時のスキル、上限、引き継ぎ（node tests/letters.test.mjs）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root = new URL('../', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, root)));
globalThis.fetch = async path => ({ok:true, json:async () => read(String(path).replace(/^file:.*\/data\//, 'data/').replace(/\?.*$/, ''))});
let saved = null;
globalThis.localStorage = {getItem:key => key === 'kajutou3d_forge_v1' ? saved : null, setItem(key, value) { if (key === 'kajutou3d_forge_v1') saved = value; }};
globalThis.document ??= {addEventListener() {}}; globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {};
const link = readFileSync(new URL('save-transfer.js', root), 'utf8').match(/progression\.js\?v=[\d.]+/)[0], v = link.split('?')[1];
const P = await import('../'+link), L = await import('../letters.js?'+v), {payload, readTransfer} = await import('../save-transfer.js?'+v);
const start = save => { saved = JSON.stringify({materials:{}, crafted:{}, armor:{}, hunterName:'a', money:0, ...save}); };

// 作った手紙は全部読めて、効くスキルだけが付く。位は狩場の上限と、くじの下限を守る
for (const kind of L.LETTERS) for (const id of Object.keys(kind.pool)) assert.ok(P.armorSkills[id] && !P.armorSkills[id].wait, id);
for (let i = 0; i < 20000; i++) for (const stage of [1, 3, 5, 12]) for (const code of L.huntLetters('hunt', stage)) {
  const letter = L.readLetter(code); assert.ok(letter, code); assert.ok(letter.tier <= L.letterCap(stage)); assert.match(code, /^[\w-]{1,64}$/);
}
assert.ok(L.huntLetters('high', 1).every(code => L.readLetter(code).tier <= 2)); assert.equal(L.huntLetters('high', 12).length, 2);
for (const band of L.LETTER_BANDS) {
  let worth = 0; for (let i = 0; i < 20000; i++) { const letter = L.readLetter(L.drawBand(band)); assert.ok(letter.tier >= band.min && letter.tier <= L.letterCap(band.end)); worth += letter.price/20000; }
  assert.ok(worth < L.bandPrice(band, 10)/10, 'くじを引いて売ると、お金が増える');
}
for (const bad of ['', 'none', '9-atk_up-5', '2-atk_up-15', '2-atk_up-5-atk_up-3', '2-gather_up-5', '2-constructor-5', null]) assert.equal(L.readLetter(bad), null);

// 前からのセーブ：手紙なしで読める。記録がないうちは送らない
start({}); assert.deepEqual(P.ownedLetters(), []); assert.equal(P.currentLetter(P.progress()), null); assert.ok(!payload().includes('"letters"'));
// 狩猟は2通、何体か倒す依頼は1通
await P.awardLetters('hunt', 1); await P.awardLetters('quest', 1); assert.equal(P.ownedLetters().reduce((n, l) => n+l.count, 0), 3);
// 身につけると、防具のスキルに足される
const code = '4-atk_up-10-evade-4'; start({letters:{[code]:2}}); await P.equipLetter(code);
assert.equal(P.armorEffects(P.progress().armor).atk, 4); assert.ok(P.armorEffectRows(P.progress().armor).some(([name]) => name.includes('（4／10）')));
await assert.rejects(P.equipLetter('4-atk_up-9-evade-4'));
// 売る：身につけている1通は残る
assert.equal((await P.sellLetters({[code]:2})).count, 1); assert.equal(P.progress().letters[code], 1); await assert.rejects(P.sellLetters({[code]:1}));
// 引き継ぎとクラウド保存で運ばれる
const sent = readTransfer(payload()).save; assert.equal(sent.letters[code], 1); assert.equal(sent.armor.charm, code);
// 持ちきれない時は、安い物から売り、身につけている物は残る
const cheap = '0-hp_up-2'; start({letters:{[cheap]:L.LETTER_MAX}, armor:{charm:cheap}, money:5000});
const got = await P.buyLetters(1, 10); assert.equal(got.letters.length, 10); assert.equal(got.sold, 10); assert.ok(P.progress().letters[cheap] >= 1);
assert.equal(P.ownedLetters().reduce((n, l) => n+l.count, 0), L.LETTER_MAX); assert.equal(P.currentLetter(P.progress()).code, cheap);
// まだ開いていない狩場のくじと、お金が足りない時
await assert.rejects(P.buyLetters(4, 1), /まだ/); start({money:199}); await assert.rejects(P.buyLetters(1, 1), /お金/); assert.equal(P.progress().money, 199);
console.log('letters: passed');
