// ===== 武器出し攻撃：しまった武器の柄をつかみ、抜いた勢いのまま最初の技を出す（全部の武器） =====
// grab：手が柄に届くまでの秒、enter：抜いたあと、技の動きをどこから始めるか（秒。短いほど大きく振りかぶる）
// hold：長押しでためる技だけ、こちらの秒から始める
// 数値はすべて試し（docs/GAME_DESIGN.md の16）
export const DRAW = {
  sword: {grab:.16, enter:0}, greatsword: {grab:.2, enter:.06, hold:.24}, tachi: {grab:.18, enter:0}, dual: {grab:.16, enter:0},
  hammer: {grab:.2, enter:0}, lance: {grab:.15, enter:.17}, bow: {grab:.12, enter:.14},
};
// 走っていた勢いが消える速さ（大きいほど早く止まる）。draw 柄をつかむまで、swing 技の間、dash 自分で大きく踏み込む技、back 下がる技
export const GLIDE = {draw:2.5, swing:9, dash:14, back:30};
export function glideRate(clip) {
  const steps = clip?.move || [];
  if (steps.some(step => step[2] < 0)) return GLIDE.back;
  return steps.some(step => step[2] > 1) ? GLIDE.dash : GLIDE.swing;
}
