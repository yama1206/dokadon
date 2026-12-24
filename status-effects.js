// ===== 状態異常 =====
// 毒・麻痺・睡眠・暗闇・気絶・出血・炎上・凍え・泥まみれ・防御低下。狩人・大型獣・小型獣で同じ仕組みを使う。
// 攻撃が当たるたびに「たまり」が増え、need に届くと発症する。数値はすべて試し（docs/GAME_DESIGN.md の7）。
// ここは計算だけ。発症した時に何が起きるかは hunt3d.html（狩人・大型獣）と mobs.js（小型獣）、見た目は status-view.js。

export const AILMENTS = {
  poison:{name:'毒', color:0xa24fd6, css:'#d79bff', say:'毒におかされた', cure:'回復薬で治る', beast:'体力がじわじわ減る'},
  para:{name:'麻痺', color:0xffd83a, css:'#ffe574', say:'しびれて動けない', cure:'ボタンを続けて押すと早く治る', beast:'しびれて動けなくなる'},
  sleep:{name:'睡眠', color:0xbfe0ff, css:'#cfe6ff', say:'眠ってしまった', cure:'ボタンを続けて押すと早く起きる', beast:'眠る。最初の一撃は2倍'},
  dark:{name:'暗闇', color:0x3a2c50, css:'#b9a4e0', say:'目がくらんだ', cure:'時間がたつと治る', beast:'狩人を見失い、攻撃の狙いがずれる'},
  stun:{name:'気絶', color:0xfff0a0, css:'#fff3b0', say:'目が回って動けない', cure:'ボタンを続けて押すと早く治る', beast:'目を回して倒れる。頭に打撃を当てるとたまる'},
  bleed:{name:'出血', color:0xc81e28, css:'#ff8f8f', say:'血が止まらない', cure:'立ち止まると、しゃがんで止血する', beast:'動くほど体力が減る'},
  burn:{name:'炎上', color:0xff7a20, css:'#ffb070', say:'体に火がついた', cure:'2回転がるか、水に入ると消える', beast:'短い間、体力が大きく減る'},
  chill:{name:'凍え', color:0x8fdcff, css:'#aee8ff', say:'体がこごえる', cure:'時間がたつと治る', beast:'動きがにぶり、攻撃の間があく'},
  mud:{name:'泥まみれ', color:0x7a5632, css:'#dcb484', say:'泥だらけになった', cure:'水に入ると落ちる', beast:'足が重くなり、向きを変えるのが遅くなる'},
  soft:{name:'防御低下', color:0x5a8ae0, css:'#a8c4ff', say:'守りが弱くなった', cure:'時間がたつと治る', beast:'体がやわらかくなり、受けるダメージが増える'},
};
export const AILMENT_KEYS = Object.keys(AILMENTS);
export const isAilment = key => Object.hasOwn(AILMENTS, key);
// もんだんの武器データにある名前 → ここでの名前（「鈍足」は使わず、暗闇にする）
export const WEAPON_AILMENT = {poison:'poison', paralysis:'para', sleep:'sleep', slow:'dark'};
// 動けなくなる物。同時には1つしか起きない
export const HELD = ['para', 'sleep', 'stun'];

// need：発症するたまり、time：続く時間（秒）、grow：発症するたびに need が増える倍率、rest：治ったあと、たまらない時間、fade：1秒に減るたまり
export const HUNTER_RULE = {grow:1, rest:10, fade:3, need:Object.fromEntries(AILMENT_KEYS.map(key => [key, 100])),
  time:{poison:12, para:2.2, sleep:4.5, dark:8, stun:2.2, bleed:14, burn:6, chill:12, mud:12, soft:15}};
export const BOSS_RULE = {grow:1.35, rest:3, fade:1,
  need:{poison:120, para:150, sleep:150, dark:120, stun:260, bleed:120, burn:110, chill:120, mud:120, soft:130},
  time:{poison:15, para:4.5, sleep:12, dark:10, stun:5.5, bleed:15, burn:6.5, chill:15, mud:14, soft:16}};
export const MOB_RULE = {grow:1.2, rest:2, fade:2, need:{poison:30, para:40, sleep:40, dark:35, stun:70, bleed:32, burn:30, chill:30, mud:30, soft:32},
  time:{poison:12, para:4, sleep:8, dark:8, stun:3.5, bleed:12, burn:6, chill:12, mud:12, soft:14}};
// 続いている間に減る体力。大型獣と小型獣は最大体力に対する割合（全部で）、狩人は1秒あたり
export const BEAST_DRAIN = {poison:.04, burn:.03, bleed:.045};
export const HUNTER_DRAIN = {poison:2, burn:5, bleed:4};

export class Ailments {
  constructor(rule) { this.rule = rule; this.reset(); }
  reset() { this.meter = {}; this.left = {}; this.wait = {}; this.need = {...this.rule.need}; }
  on(key) { return this.left[key] > 0; }
  held() { return HELD.find(key => this.on(key)) || null; }
  active() { return AILMENT_KEYS.filter(key => this.on(key)); }
  // たまりを増やす。発症したら true
  add(key, amount) {
    if (!isAilment(key) || !(amount > 0) || this.on(key) || this.wait[key] > 0) return false;
    this.meter[key] = (this.meter[key] || 0)+amount;
    if (this.meter[key] < this.need[key] || HELD.includes(key) && this.held()) return false;
    this.start(key); return true;
  }
  start(key) { this.meter[key] = 0; this.need[key] *= this.rule.grow; this.left[key] = this.rule.time[key]; }
  clear(key) { if (this.on(key)) { this.left[key] = 0; this.wait[key] = this.rule.rest; } }
  shorten(key, seconds) { if (this.on(key)) { this.left[key] -= seconds; if (this.left[key] <= 0) { this.left[key] = .001; this.clear(key); } } }
  update(dt) {
    for (const key of AILMENT_KEYS) {
      if (this.wait[key] > 0) this.wait[key] -= dt;
      if (this.on(key)) { this.left[key] -= dt; if (this.left[key] <= 0) { this.left[key] = 0; this.wait[key] = this.rule.rest; } }
      else if (this.meter[key] > 0) this.meter[key] = Math.max(0, this.meter[key]-this.rule.fade*dt);
    }
  }
  // 通信用：続いている物の番号の印（1つ1ビット）
  get bits() { return AILMENT_KEYS.reduce((sum, key, i) => sum+(this.on(key) ? 1<<i : 0), 0); }
}
export const fromBits = bits => AILMENT_KEYS.filter((_, i) => bits & 1<<i);
export const validBits = bits => Number.isInteger(bits) && bits >= 0 && bits < 1<<AILMENT_KEYS.length;
