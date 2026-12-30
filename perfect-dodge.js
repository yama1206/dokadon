// ===== ぎりぎり回避：攻撃が当たる直前によけると、少しの間、攻撃力が上がる（全部の武器） =====
// window：回避を始めてからこの秒数のうちに攻撃が来たら成功。time：攻撃力が上がっている時間（秒。もう一度成功すると、この長さに戻る）、power：その間の倍率、
// stamina：戻るスタミナ、safe：成功してから攻撃を受けない時間（秒）、
// cut：成功した時だけ、回避の途中から攻撃に移れる時（秒）、slow：ひとりの時、まわりがゆっくりになる時間と速さ
// 数値はすべて試し（docs/GAME_DESIGN.md の15）
export const DODGE = {window:.25, time:5, power:1.2, stamina:20, safe:.45, cut:{roll:.44, hop:.26}, slow:{time:.3, rate:.3}};

// ===== ジャストガード：攻撃が当たる直前にガードすると、傷もスタミナの減りもない（ガードできる片手剣・大剣・槍） =====
// window：ガードを始めてからこの秒数のうちに攻撃が来たら成功。again：ガードをやめてからこの秒数は、構え直しても成功しない（連打よけ）
// glint：押し返せる攻撃が当たり始める何秒前に光るか、daze：ひるみのあと、獣が次に動くまでの秒数
export const JUST = {window:.25, again:.35, glint:.4, daze:1.1};
// 押し返せる攻撃（ジャストガードで獣がひるむ）：頭や体ごとぶつかってくる技。突進・頭のなぎ払い・突き上げ・体当たり・かみつき
export const PARRY = new Set(['cprep', 'butt', 'headLift', 'sideCheck', 'bite', 'crocBite', 'snapBite', 'poisonBite', 'gulp', 'jawSnap', 'capButt', 'sideKick', 'bellySlide']);
