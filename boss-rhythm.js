// ===== 大型獣の波：怒る → 疲れて隙だらけ → 息を整える → また怒る =====
// 表にない大型獣は、体力が半分を切ると最後まで怒ったまま（これまでどおり）。広げる時は RHYTHM に1行足すだけ。
// low：怒りだす体力の割合、rage・tired・calm：それぞれの長さ（秒）。数値はすべて試し（docs/GAME_DESIGN.md の12）
export const RHYTHM = {
  meadow_bull:{low:.5, rage:25, tired:12, calm:12},
};
// 疲れている間：動きの速さの倍率、次の攻撃までの間（秒）、突進のあとに足がもつれて倒れている時間（秒）
export const TIRED = {speed:.85, gap:[3.4, 4.4], rest:3.2, trip:2.8};
export const bossSpeed = boss => boss.rage ? 1.2 : boss.tired ? TIRED.speed : 1;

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
