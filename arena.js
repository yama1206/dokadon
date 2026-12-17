// ===== 狩り場の中で動ける範囲 =====
// ふだんは真ん中が原点の丸い広場。広いマップ（field-map.js）で遊ぶ時だけ arena.field が入り、壁や岩の形に合わせる。
export const arena = {field:null};

// 体を範囲の中へ戻す。limit: 丸い広場の半径、body: 広いマップでの体の太さ
export function hold(o, limit, body) {
  if (arena.field) { arena.field.push(o, body); return; }
  const r = Math.hypot(o.x, o.z);
  if (r > limit) { o.x *= limit/r; o.z *= limit/r; }
}
// 技のねらう場所を範囲の中へ直す。from から見て、壁の向こうにはしない
export function keepPoint(from, p, limit) {
  if (arena.field) return arena.field.reach(from, p, 1.2);
  const r = Math.hypot(p.x, p.z);
  return r > limit ? {x:p.x*limit/r, z:p.z*limit/r} : p;
}
// (x,z) の向きへ、まっすぐ進める長さ
export function runLength(from, x, z, desired, limit) {
  if (arena.field) {
    const end = arena.field.reach(from, {x:from.x+x*desired, z:from.z+z*desired}, 1.6);
    return Math.hypot(end.x-from.x, end.z-from.z);
  }
  const dot = from.x*x+from.z*z;
  return Math.max(0, Math.min(desired, -dot+Math.sqrt(Math.max(0, dot*dot+limit*limit-from.x*from.x-from.z*from.z))));
}
