// ===== コントローラーで画面のボタンを選ぶ（タイトル・支度・村・メニュー・ギャラリーで共通） =====
// もんだんと同じ決まり：十字キー／左スティックで選ぶ、下のボタンで決定、右のボタンで戻る、L1・R1 でタブ、右スティックで送る。
const NAMES = {
  ps:['×','○','□','△','L1','R1','L2','R2','SHARE','OPTIONS','L3','R3','十字↑','十字↓','十字←','十字→','PS','タッチパッド'],
  switch:['B','A','Y','X','L','R','ZL','ZR','−','+','L押しこみ','R押しこみ','十字↑','十字↓','十字←','十字→','HOME','キャプチャー'],
  xbox:['A','B','X','Y','LB','RB','LT','RT','BACK','START','L押しこみ','R押しこみ','十字↑','十字↓','十字←','十字→','Xbox','共有'],
};
// 外枠（play.html）の中で開いている時は、外枠からコントローラーを読む。画面が替わっても、ボタンを押し直さずに効く
let shell = null;
try { if (parent !== window && parent.kajutouShell) shell = parent; } catch {}
export const inShell = Boolean(shell);
// ゲームへ入る時の行き先。タッチだけで遊ぶ時は、外枠を使わない（画面のふちまで使うため）
export const playURL = url => inShell || location.pathname.includes('/trial/') || matchMedia('(pointer:coarse)').matches && !activePad() ? url : 'play.html#' + url;
let last = null;
const connectedPads = new Map();
window.addEventListener('gamepadconnected', ({gamepad}) => {
  connectedPads.set(gamepad.index, gamepad);
});
window.addEventListener('gamepaddisconnected', ({gamepad}) => {
  connectedPads.delete(gamepad.index);
  if (last === gamepad.index) last = null;
});
const pressed = button => typeof button === 'number' ? button > .35 : button?.pressed || button?.value > .35;
export function activePad() {
  let slots;
  const from = shell?.navigator || navigator;
  try { slots = (from.getGamepads || from.webkitGetGamepads)?.call(from); } catch {}
  const pads = Array.from(slots ?? connectedPads.values()).filter(p => p && p.connected !== false);
  // スマホ内蔵センサーの傾きより、実際に押されたボタンを優先する。
  const controllers = pads.filter(p => p.buttons.length);
  const candidates = controllers.length ? controllers : pads;
  const used = candidates.find(p => Array.prototype.some.call(p.buttons, pressed))
    || candidates.find(p => Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > .5);
  if (used) last = used.index;
  return used || candidates.find(p => p.index === last) || candidates.find(p => p.buttons.length >= 10) || candidates[0] || null;
}
// 標準の並びで届かないコントローラーは、十字キーが10番目の軸で届くことがある（上から右回りに -1〜1、はなすと1より大きい）
const HAT = {12:[7, 0, 1], 15:[1, 2, 3], 13:[3, 4, 5], 14:[5, 6, 7]};
const hat = pad => { const v = pad.mapping === 'standard' ? 9 : pad.axes[9] ?? 9; return v > 1.1 || v === 0 ? -1 : Math.round((v+1)*3.5); };
export const padDown = (pad, i) => Boolean(pad && (pressed(pad.buttons[i]) || HAT[i]?.includes(hat(pad))));
// 丸い遊び（少しの傾きは0にして、ななめも素直に）
export function padStick(pad, side) {
  const [a, b] = !side ? [0, 1] : pad && pad.mapping !== 'standard' && pad.axes.length >= 10 ? [2, 5] : [2, 3];
  const x = pad?.axes[a] || 0, y = pad?.axes[b] || 0, m = Math.hypot(x, y); if (m < .2) return [0, 0];
  const k = Math.min(1, (m-.2)/.8)/m; return [x*k, y*k];
}
// 操作の設定で、次に押したボタンを受け取る（その間は画面のボタン選びを止める）
let capture = null, held = null;
export function capturePad(run) { capture = run; held = null; }
// コントローラーだけで遊ぶと、画面にさわらないのでスマホの画面が消える。使っている間は消えないようにする
let awake = null, asked = -1e9;
async function keepAwake() {
  if (awake || document.hidden || !navigator.wakeLock || performance.now()-asked < 5000) return; asked = performance.now();
  try { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } catch {}
}
export function padName(i) {
  const id = (activePad()?.id || '').toLowerCase();
  return NAMES[/xbox|xinput/.test(id) ? 'xbox' : /playstation|dualshock|dualsense|sony|054c|wireless controller/.test(id) ? 'ps' : /nintendo|switch|pro controller|joy-con|057e/.test(id) ? 'switch' : 'xbox'][i] || 'ボタン'+(i+1);
}

const PICK = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[data-pad]';
// たたんだ <details> の中は、場所があっても選べないので checkVisibility で見る
const visible = el => !el.disabled && el.getClientRects().length > 0 && (el.checkVisibility ? el.checkVisibility({visibilityProperty:true}) : getComputedStyle(el).visibility !== 'hidden');
const typing = el => el?.tagName === 'TEXTAREA' || el?.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit', 'file', 'number', 'color'].includes(el.type);
const fire = (el, ...types) => types.forEach(t => el.dispatchEvent(new Event(t, {bubbles:true})));

// root: いま選べる範囲を返す（なければ null）／back: 戻る／start: メニューのボタン／tab: L1・R1／look: 右スティック
export function createPadNav({root = () => document.body, back, start, tab, look, first}) {
  let prev = [], way = null, wait = 0, keys = null, seen = null;
  if (!document.getElementById('pad-style')) {
    const css = document.createElement('style'); css.id = 'pad-style';
    css.textContent = `.pad-focus{outline:3px solid #ffd86a!important;outline-offset:2px!important}
#pad-hint{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 6px);transform:translateX(-50%);z-index:60;max-width:96vw;overflow:hidden;padding:4px 14px;border-radius:14px;background:#1a0f08e0;color:#f6e2b0;font:13px sans-serif;pointer-events:none;white-space:nowrap}#pad-hint[hidden]{display:none}
#pad-keys{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;background:#000a}
#pad-keys section{box-sizing:border-box;max-width:96vw;max-height:96vh;overflow:auto;padding:14px;border:1px solid #b08840;border-radius:10px;background:#1c110b;color:#f6e2b0;font:16px sans-serif}
#pad-keys output{display:block;min-height:1.5em;margin:0 0 10px;padding:6px 12px;border:1px solid #6a4c2c;border-radius:6px;font-size:22px;letter-spacing:.08em}
#pad-keys div{display:grid;gap:5px}#pad-keys button{min-width:42px;min-height:40px;padding:4px;border:1px solid #967047;border-radius:5px;background:#2a1a10;color:inherit;font:inherit}`;
    document.head.append(css);
  }
  const hint = document.createElement('div'); hint.id = 'pad-hint'; hint.hidden = true; document.getElementById('pad-hint')?.remove(); document.body.append(hint);
  const area = () => keys?.box || root();
  const list = () => { const r = area(); return r ? [...r.querySelectorAll(PICK)].filter(visible) : []; };
  const current = () => { const el = document.activeElement; return el && area()?.contains(el) && el.matches(PICK) && visible(el) ? el : null; };
  const unmark = () => document.querySelectorAll('.pad-focus').forEach(el => el.classList.remove('pad-focus'));
  function focus(el) { unmark(); if (!el) return; el.classList.add('pad-focus'); el.focus({preventScroll:true}); el.scrollIntoView({block:'nearest', inline:'nearest'}); }
  const begin = () => { const els = list(); focus(current() || !keys && first?.() || els.find(e => e.matches('[data-first]')) || els[0]); };
  const leave = () => { unmark(); hint.hidden = true; };
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, leave, true);

  function change(el, by, loop) { // 選ぶ欄・つまみは左右で値を変える。loop：最後まで行ったら最初に戻る
    if (el?.tagName === 'SELECT') {
      let i = el.selectedIndex; do i += by; while (el.options[i]?.disabled);
      if (loop && !el.options[i]) i = [...el.options].findIndex(o => !o.disabled);
      if (el.options[i]) { el.selectedIndex = i; fire(el, 'input', 'change'); } return true;
    }
    if (el?.tagName === 'INPUT' && (el.type === 'range' || el.type === 'number')) { by > 0 ? el.stepUp() : el.stepDown(); fire(el, 'input', 'change'); return true; }
    return false;
  }
  function go(dir) {
    const from = current(), els = list(); if (!from) return begin();
    if ((dir === 'left' || dir === 'right') && change(from, dir === 'right' ? 1 : -1)) return focus(current());
    const a = from.getBoundingClientRect(), flat = dir === 'left' || dir === 'right', gap = (a1, a2, b1, b2) => Math.max(0, b1-a2, a1-b2);
    let best = null, cost = Infinity;
    for (const el of els) {
      if (el === from) continue; const b = el.getBoundingClientRect();
      const edge = dir === 'right' ? b.left-a.right : dir === 'left' ? a.left-b.right : dir === 'down' ? b.top-a.bottom : a.top-b.bottom;
      if (edge < -4) continue; // 押した方へ、完全に先にある物だけ
      const cross = flat ? gap(a.top, a.bottom, b.top, b.bottom) : gap(a.left, a.right, b.left, b.right), off = Math.abs(flat ? b.top+b.height/2-a.top-a.height/2 : b.left+b.width/2-a.left-a.width/2);
      const score = Math.max(0, edge)+cross*2.5+off*.05+(dir === 'down' && b.left > a.left+4 ? (b.left-a.left)*.5 : 0);
      if (score < cost) { cost = score; best = el; }
    }
    if (!best && !flat) { const i = els.indexOf(from); best = els[i+(dir === 'down' ? 1 : -1)]; } // 段ちがいで見つからない時は、並び順で
    if (best) focus(best);
  }
  function press() {
    const el = current(); if (!el) return begin();
    if (typing(el)) return write(el);
    if (el.tagName === 'SELECT' || el.type === 'range') return change(el, 1, true); // 決定だけでも全部を選べるように
    el.click();
    const r = area(); if (r && !current()) begin(); else if (current()) focus(current());
  }
  function scroll(by) {
    const can = el => el.scrollHeight > el.clientHeight+2 && /auto|scroll/.test(getComputedStyle(el).overflowY);
    for (let el = current(); el && el !== document.body; el = el.parentElement) if (can(el)) { el.scrollTop += by; return; }
    const box = [...(area()?.querySelectorAll('*') || [])].find(can); if (box) box.scrollTop += by; else scrollBy(0, by);
  }

  // 文字を入れる欄：画面に文字の板を出す
  const PAGES = {あ:'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんぁぃぅぇぉっゃゅょ', A:'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'};
  PAGES.ア = [...PAGES.あ].map(c => String.fromCharCode(c.charCodeAt(0)+96)).join('')+'ーヴ';
  const VOICED = {か:'が', き:'ぎ', く:'ぐ', け:'げ', こ:'ご', さ:'ざ', し:'じ', す:'ず', せ:'ぜ', そ:'ぞ', た:'だ', ち:'ぢ', つ:'づ', て:'で', と:'ど', は:'ば', ひ:'び', ふ:'ぶ', へ:'べ', ほ:'ぼ', ば:'ぱ', び:'ぴ', ぶ:'ぷ', べ:'ぺ', ぼ:'ぽ', ぱ:'は', ぴ:'ひ', ぷ:'ふ', ぺ:'へ', ぽ:'ほ', う:'ゔ', ゔ:'う'};
  for (const [a, b] of Object.entries({...VOICED})) if (/[がぎぐげござじずぜぞだぢづでど]/.test(b)) VOICED[b] = a;
  const up = c => String.fromCharCode(c.charCodeAt(0)+96);
  for (const [a, b] of Object.entries({...VOICED})) VOICED[up(a)] = up(b);
  function write(input) {
    const number = input.inputMode === 'numeric', box = document.createElement('div'), max = input.maxLength > 0 ? input.maxLength : 99; box.id = 'pad-keys';
    let page = 'あ', text = input.value;
    const put = () => { box.querySelector('output').textContent = text || '　'; };
    const draw = at => {
      const letters = number ? '1234567890' : PAGES[page], extra = number ? ['消す', '決定'] : [...Object.keys(PAGES), '゛゜', '消す', '決定'];
      box.innerHTML = `<section><output></output><div style="grid-template-columns:repeat(${number ? 5 : 10},1fr)"></div><div style="grid-template-columns:repeat(${extra.length},1fr);margin-top:10px"></div></section>`;
      const [a, b] = box.querySelectorAll('div'), add = (to, label, run) => { const el = document.createElement('button'); el.type = 'button'; el.textContent = label; el.onclick = run; to.append(el); return el; };
      for (const c of letters) add(a, c, () => { if (Array.from(text).length < max) text += c; put(); });
      for (const c of extra) add(b, c, () => {
        if (c === '決定') return done(true); if (c === '消す') text = Array.from(text).slice(0, -1).join('');
        else if (c === '゛゜') { const end = text.slice(-1); if (VOICED[end]) text = text.slice(0, -1)+VOICED[end]; }
        else { page = c; return draw(c); } put();
      });
      put(); focus([...box.querySelectorAll('button')].find(el => el.textContent === at) || box.querySelector('button'));
    };
    const done = ok => { box.remove(); keys = null; if (ok) { input.value = text; fire(input, 'input', 'change'); } focus(input); };
    keys = {box, done, erase() { text = Array.from(text).slice(0, -1).join(''); put(); }}; document.body.append(box); draw();
  }

  return {
    busy:() => Boolean(keys),
    // 1コマごとに呼ぶ。root が null の間は、押した・離したを覚えるだけ
    update(dt) {
      const pad = activePad(); if (!pad) { prev = []; return; }
      const now = Array.from({length:Math.max(18, pad.buttons.length)}, (_, i) => padDown(pad, i)), was = prev, edge = i => now[i] && !was[i]; prev = now;
      if (now.some((v, i) => v && !was[i])) keepAwake();
      if (capture) { // 決定で押していたボタンは、一度はなすまで受け取らない
        held = held ? held.map((v, i) => v && now[i]) : now;
        const i = now.findIndex((v, n) => v && !held[n]); if (i >= 0) capture(i); return;
      }
      const [x, y] = padStick(pad, 0), [rx, ry] = padStick(pad, 1), target = area();
      const dir = now[12] ? 'up' : now[13] ? 'down' : now[14] ? 'left' : now[15] ? 'right' : Math.max(Math.abs(x), Math.abs(y)) < .5 ? null : Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up';
      if (!target) { if (seen) leave(); seen = null; way = dir; wait = .35; return; }
      const used = now.some((v, i) => v && !was[i]) || dir || rx || ry;
      // 画面が替わった時と、はじめの1回は、選ぶ場所を見せるだけ（前の画面で押したボタンを持ちこまない）
      if (target !== seen || used && hint.hidden) { const same = target === seen; seen = target; way = dir; wait = .35; if (same || !hint.hidden || used || now.some(Boolean)) { hint.hidden = false; begin(); } return; }
      const at = !hint.hidden && current(); if (at && !at.classList.contains('pad-focus')) { unmark(); at.classList.add('pad-focus'); } // 画面の側が選ぶ場所を動かした時
      const can = keys ? `${padName(1)} 1文字消す　${padName(9)} 決定` : back ? `${padName(1)} 戻る` : ''; hint.textContent = `${padName(0)} 決定　${can}`;
      if (dir !== way) { way = dir; wait = .35; if (dir) go(dir); } else if (dir && (wait -= dt) <= 0) { wait = .12; go(dir); }
      if (edge(0)) press();
      else if (edge(1)) keys ? keys.erase() : back?.();
      else if (edge(9)) keys ? keys.done(true) : start?.();
      else if (edge(4) || edge(5)) { if (!keys) tab?.(edge(5) ? 1 : -1); }
      if (look && !keys && (rx || ry)) look(rx*dt, ry*dt); else if (ry) scroll(ry*dt*900);
    },
  };
}
// ゲームの時計がない画面（タイトル・支度・ギャラリー）用：自分で毎コマ動く
export function runPadNav(options) {
  const nav = createPadNav(options); let before = performance.now();
  const tick = now => { if (!document.hidden) nav.update(Math.min(.05, (now-before)/1000)); before = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return nav;
}
