// ===== ぎりぎり回避：攻撃が当たる直前によけると、次の一撃が強くなる（全部の武器） =====
// window：回避を始めてからこの秒数のうちに攻撃が来たら成功。time：反撃できる時間（秒）、power：反撃の倍率、
// stamina：戻るスタミナ、safe：成功してから攻撃を受けない時間（秒）、
// cut：成功した時だけ、回避の途中から攻撃に移れる時（秒）、slow：ひとりの時、まわりがゆっくりになる時間と速さ
// 数値はすべて試し（docs/GAME_DESIGN.md の14）
export const DODGE = {window:.25, time:3, power:1.5, stamina:20, safe:.45, cut:{roll:.44, hop:.26}, slow:{time:.3, rate:.3}};
