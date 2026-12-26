// ===== 状態異常の見た目：体のまわりに出る泡・火・雪などの小さな絵 =====
// 狩人・仲間・大型獣・小型獣で共通。何が起きているか（keys）を渡すだけで、計算には関わらない。
import * as T from 'three';
import {AILMENTS} from './status-effects.js?v=0.149.0';

const picture = draw => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; draw(g);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
};
const shape = (g, points) => { g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
const paint = (g, fill, line, width = 4) => { g.lineWidth = width; g.strokeStyle = line; g.stroke(); g.fillStyle = fill; g.fill(); };
const puff = (g, rgb) => { const f = g.createRadialGradient(0, 0, 2, 0, 0, 30); f.addColorStop(0, `rgba(${rgb},.95)`); f.addColorStop(.6, `rgba(${rgb},.55)`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(-32, -32, 64, 64); };
const DRAW = {
  poison(g) { g.beginPath(); g.arc(0, 0, 22, 0, 7); paint(g, 'rgba(170,80,220,.75)', '#5a1f86'); g.beginPath(); g.arc(-8, -8, 5, 0, 7); g.fillStyle = '#f3dcff'; g.fill(); },
  para(g) { shape(g, [[6, -28], [-16, 4], [-2, 4], [-8, 28], [16, -6], [2, -6]]); paint(g, '#ffe14a', '#8a6200'); },
  sleep(g) { g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = '#34507c'; g.strokeText('Z', 0, 2); g.fillStyle = '#e4f1ff'; g.fillText('Z', 0, 2); },
  dark(g) { puff(g, '30,16,48'); },
  stun(g) { shape(g, Array.from({length:10}, (_, i) => { const r = i%2 ? 12 : 27, a = i*Math.PI/5-Math.PI/2; return [Math.cos(a)*r, Math.sin(a)*r]; })); paint(g, '#fff08a', '#a07400'); },
  bleed(g) { g.beginPath(); g.moveTo(0, -26); g.bezierCurveTo(6, -8, 18, 2, 18, 11); g.arc(0, 11, 18, 0, Math.PI); g.bezierCurveTo(-18, 2, -6, -8, 0, -26); paint(g, '#c4161f', '#5a0408'); },
  burn(g) { g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(24, -6, 24, 26, 0, 28); g.bezierCurveTo(-24, 26, -20, -2, -8, -10); g.bezierCurveTo(-4, -16, 0, -22, 0, -30); paint(g, '#ff7a1c', '#c23a00'); g.beginPath(); g.ellipse(0, 14, 9, 12, 0, 0, 7); g.fillStyle = '#ffe680'; g.fill(); },
  chill(g) { for (const [color, width] of [['#3f7fae', 9], ['#e8faff', 4]]) { g.strokeStyle = color; g.lineWidth = width; for (let i = 0; i < 3; i++) { g.rotate(Math.PI/3); g.beginPath(); g.moveTo(0, -25); g.lineTo(0, 25); g.moveTo(-7, -21); g.lineTo(0, -14); g.lineTo(7, -21); g.moveTo(-7, 21); g.lineTo(0, 14); g.lineTo(7, 21); g.stroke(); } } },
  mud(g) { g.beginPath(); g.ellipse(0, 0, 24, 17, .4, 0, 7); paint(g, '#7a5632', '#3c2814'); g.beginPath(); g.arc(-18, 14, 7, 0, 7); g.fillStyle = '#6a4826'; g.fill(); },
  soft(g) { shape(g, [[-10, -26], [10, -26], [10, 0], [24, 0], [0, 27], [-24, 0], [-10, 0]]); paint(g, '#78a4f4', '#22407c'); },
};
// 動き方：rise＝昇る、fall＝落ちる、orbit＝頭のまわりを回る
const WAY = {bleed:'fall', mud:'fall', soft:'fall', chill:'fall', stun:'orbit'};

export function createStatusView({addFx}) {
  const maps = {}, rnd = (a, b) => a+Math.random()*(b-a); let clock = 0;
  function one(target, key, k = 0) {
    const {x, y, z, r, h} = target, way = WAY[key] || 'rise', size = (key === 'dark' ? .8 : .34)*(.6+.4*r);
    const s = new T.Sprite(new T.SpriteMaterial({map:maps[key] ||= picture(DRAW[key]), transparent:true, depthWrite:false, fog:false, toneMapped:false}));
    const a = rnd(0, 7), far = way === 'orbit' ? r*.55 : r*(r > 1 ? rnd(.85, 1.15) : rnd(.55, 1)), from = way === 'orbit' ? h*1.08 : way === 'fall' ? h*rnd(.55, .95) : h*rnd(.2, .75);
    const phase = k*Math.PI*2/3+clock*3.4;
    s.renderOrder = 6; s.scale.setScalar(size);
    const place = f => {
      const u = f.t/f.life, turn = way === 'orbit' ? phase+f.t*3.4 : a;
      s.position.set(x()+Math.cos(turn)*far, y()+from+(way === 'rise' ? u*h*.4 : way === 'fall' ? -u*u*h*.5 : 0), z()+Math.sin(turn)*far);
      s.material.opacity = Math.min(1, u*6+.2)*(way === 'orbit' ? 1 : Math.min(1, (1-u)*2.5));
    };
    addFx(s, way === 'orbit' ? .24 : rnd(.7, 1.1), place); place({t:0, life:1});
  }
  return {
    // targets：{x(), y(), z(), r：体の太さ, h：体の高さ, keys：いま続いている状態異常}
    update(dt, targets) {
      const before = Math.floor(clock/.12); clock += dt; if (Math.floor(clock/.12) === before) return;
      const beat = Math.floor(clock/.12);
      for (const target of targets) for (const [i, key] of target.keys.entries()) {
        if (key === 'stun') { if (beat%2 === 0) for (let k = 0; k < 3; k++) one(target, key, k); }
        else if ((beat+i)%2 === 0) for (let k = target.r > 1 ? 3 : 1; k--;) one(target, key);
      }
    },
    burst(target, key) { for (let i = 0; i < 9; i++) one(target, key, i%3); },
    color:key => AILMENTS[key].color,
  };
}
