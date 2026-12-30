// ===== 大型獣の波：怒る → 疲れて隙だらけ → 息を整える → また怒る =====
// 全部の大型獣と、1体を狩る依頼の中型獣で使う。個性を付ける時は OWN に1行足す（なければ大きさごとの標準）。
// low：怒りだす体力の割合、rage・tired・calm：それぞれの長さ（秒）。数値はすべて試し（docs/GAME_DESIGN.md の14）
const LARGE = {low:.5, rage:25, tired:12, calm:12}, MEDIUM = {low:.5, rage:18, tired:9, calm:9};
// QUICK：身軽でよく怒り、疲れても立ち直りが早い。HEAVY：長く怒るが、疲れると長く動けない
const QUICK = {low:.5, rage:20, tired:9, calm:9}, HEAVY = {low:.5, rage:32, tired:15, calm:13};
const OWN = Object.fromEntries([
  ...['stag_beetle', 'abyss_spider', 'griffon', 'stone_lion', 'marlin', 'sidewinder'].map(id => [id, QUICK]),
  ...['turtle', 'thunderEel', 'grados', 'eternal_beast', 'mushroom', 'musk_ox', 'dune_horn', 'hermit_crab', 'bone_dragon'].map(id => [id, HEAVY]),
]);
export const rhythmOf = (id, medium = false) => OWN[id] || (medium ? MEDIUM : LARGE);
// 疲れている間：動きの速さの倍率、次の攻撃までの間（秒）、突進のあとに足がもつれて倒れている時間（秒）
export const TIRED = {speed:.85, gap:[3.4, 4.4], rest:3.2, trip:2.8};
// tempo：上位の獣の速さの倍率（high-rank.js）
export const bossSpeed = boss => (boss.rage ? 1.2 : boss.tired ? TIRED.speed : 1)*(boss.tempo || 1);

export const newMood = () => ({now:'calm', left:0});
// 時間を進める。変わった時だけ、新しい様子（rage・tired・calm）を返す。
// hp：体力の割合、fighting：戦っている間だけ時間が進む、free：技の途中ではない（疲れるのは技が終わってから）
export function stepMood(mood, rule, {dt, hp, fighting, free}) {
  if (!fighting) return null;
  mood.left = Math.max(0, mood.left-dt);
  if (mood.left > 0) return null;
  const next = mood.now === 'calm' ? hp < rule.low && 'rage' : !free ? null : mood.now === 'rage' ? 'tired' : 'calm';
  if (!next) return null;
  mood.now = next; mood.left = rule[next];
  return next;
}
