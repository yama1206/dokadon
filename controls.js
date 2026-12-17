// ===== 操作の割り当て（コントローラー・キーボード）。はじめの配置はモンハンワイルズに合わせ、この端末に保存する =====
import {capturePad, padName} from './pad-nav.js?v=0.104.0';

const SAVE = 'dokadon3d_controls_v1';
// [id, 名前, コントローラーのボタン（標準の番号、null＝なし、undefined＝キーボードだけの項目）, キー]
const ACTIONS = [
  ['tri', '攻撃 △', 3, ['Mouse0', 'KeyJ', 'KeyZ']],
  ['cir', '攻撃 ○', 1, ['Mouse2', 'KeyL', 'KeyX']],
  ['both', '△＋○ の技（1つのボタンで）', null, []],
  ['r2', '武器の技・ガード', 7, ['KeyR', 'KeyG']],
  ['aim', '狙う・集中（押している間）', 6, ['KeyC', 'AltLeft', 'AltRight']],
  ['roll', '回避', 0, ['Space', 'KeyK']],
  ['item', 'アイテムを使う・納刀', 2, ['KeyE', 'KeyV']],
  ['sheathe', '納刀だけ', null, ['ShiftLeft', 'ShiftRight']],
  ['bar', 'アイテムを選ぶ（押している間）', 4, ['KeyI']],
  ['next', '次のアイテム', null, ['WheelDown']],
  ['prev', '前のアイテム', null, ['WheelUp']],
  ['dash', '走る（押している間）', 5, ['ShiftLeft', 'ShiftRight']],
  ['run', '走る（1回押し）', 10, []],
  ['lock', 'ボスのほうを見る', 11, ['KeyB', 'KeyQ']],
  ['talk', '話す・調べる（村）', 1, ['KeyF']],
  ['equip', '装備を開く', 8, []],
  ['up', '前へ歩く', undefined, ['KeyW']],
  ['down', '後ろへ歩く', undefined, ['KeyS']],
  ['left', '左へ歩く', undefined, ['KeyA']],
  ['right', '右へ歩く', undefined, ['KeyD']],
];
export const PAD = {}, KEYS = {}, OPTIONS = {dpadMove:false};
function reset() {
  for (const [id, , pad, keys] of ACTIONS) { if (pad !== undefined) PAD[id] = pad; KEYS[id] = [...keys]; }
  OPTIONS.dpadMove = false;
}
reset();
try {
  const saved = JSON.parse(localStorage.getItem(SAVE)) || {};
  for (const [id] of ACTIONS) {
    const pad = saved.pad?.[id], keys = saved.keys?.[id];
    if (id in PAD && (pad === null || Number.isInteger(pad) && pad >= 0 && pad < 32 && pad !== 9)) PAD[id] = pad;
    if (Array.isArray(keys) && keys.every(k => typeof k === 'string' && k !== 'Escape')) KEYS[id] = keys.slice(0, 4);
  }
  OPTIONS.dpadMove = saved.dpadMove === true;
} catch {}
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({pad:PAD, keys:KEYS, dpadMove:OPTIONS.dpadMove})); } catch {} };

// 同じボタンでもよい組：走ると納刀（武器を出しているかで分かれる）、村だけの「話す」
const pair = (a, b, x, y) => a === x && b === y || a === y && b === x;
const share = (a, b) => a === 'talk' || b === 'talk' || pair(a, b, 'dash', 'sheathe');
const label = id => ACTIONS.find(a => a[0] === id)[1];
// ほかの操作で使っているボタンを選んだら入れかえる。戻り値は、入れかわった操作の名前
export function bindPad(id, button) {
  const old = PAD[id], other = Object.keys(PAD).find(k => k !== id && PAD[k] === button && !share(id, k));
  PAD[id] = button; if (other) PAD[other] = old;
  save(); return other ? label(other) : '';
}
export function bindKey(id, code) {
  const old = KEYS[id].filter(k => k !== code), others = Object.keys(KEYS).filter(k => k !== id && KEYS[k].includes(code) && !share(id, k));
  KEYS[id] = [code];
  for (const k of others) { KEYS[k] = KEYS[k].filter(c => c !== code); if (!KEYS[k].length) KEYS[k] = old.splice(0); }
  save(); return others.map(label).join('・');
}

const NAMES = {Mouse0:'左クリック', Mouse1:'ホイール押し', Mouse2:'右クリック', Mouse3:'マウス4', Mouse4:'マウス5', WheelUp:'ホイール上', WheelDown:'ホイール下',
  Space:'スペース', ShiftLeft:'Shift', ShiftRight:'右Shift', ControlLeft:'Ctrl', ControlRight:'右Ctrl', AltLeft:'Alt', AltRight:'右Alt',
  ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→'};
export const codeName = code => NAMES[code] || code.replace(/^(Key|Digit)/, '').replace('Numpad', 'テンキー');
export const padLabel = id => PAD[id] == null ? 'なし' : padName(PAD[id]);
export const keyLabel = id => KEYS[id].length ? codeName(KEYS[id][0]) : 'なし';
export const inputName = (id, device) => device === 'pad' ? padLabel(id) : keyLabel(id);

// ---------- 操作の設定の画面（タイトルの設定と、遊んでいる時のメニューで共通） ----------
const CSS = `#ctl{position:fixed;inset:0;z-index:59;display:flex;justify-content:center;background:#000b;color:#f6e2b0;font:15px sans-serif;text-align:left;pointer-events:auto}
#ctl>section{box-sizing:border-box;width:min(720px,100%);height:100%;display:flex;flex-direction:column;gap:8px;padding:max(10px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) calc(env(safe-area-inset-bottom,0px) + 36px) max(14px,env(safe-area-inset-left));background:#1c110b}
#ctl h2{margin:0;font-size:20px}#ctl p{margin:0;font-size:13px;line-height:1.5;color:#e6c792}#ctl p:empty{display:none}
#ctl .list{flex:1;min-height:0;overflow:auto;border-block:1px solid #6a4c2c}
#ctl .row{display:grid;grid-template-columns:minmax(0,1fr) minmax(76px,26%) minmax(84px,30%);gap:8px;align-items:center;padding:4px 6px;border-bottom:1px solid #3a281a}
#ctl .row.head{position:sticky;top:0;background:#2a1a10;font-size:13px;z-index:1}
#ctl button{box-sizing:border-box;width:auto;min-height:40px;margin:0;padding:4px 8px;border:1px solid #967047;border-radius:5px;background:#2a1a10;color:#f6e2b0;font:inherit;overflow-wrap:anywhere;cursor:pointer}
#ctl .list button{scroll-margin:36px 0 8px}
#ctl .feet{display:flex;flex-wrap:wrap;gap:8px}#ctl label{display:flex;align-items:center;gap:8px;min-height:40px}#ctl input{width:22px;height:22px;min-height:0;margin:0}
@media(max-height:500px){#ctl h2,#ctl .note{display:none}}
#ctl-wait{position:fixed;inset:0;z-index:66;display:flex;align-items:center;justify-content:center;background:#000d;color:#f6e2b0;font:18px/1.7 sans-serif;text-align:center;white-space:pre-line;touch-action:none;outline:0}`;
let box = null, closeNow = null;
export const controlsBox = () => box;
export const closeControls = () => closeNow?.();
export function openControls(onClose) {
  if (box) return;
  if (!document.getElementById('ctl-style')) { const css = document.createElement('style'); css.id = 'ctl-style'; css.textContent = CSS; document.head.append(css); }
  const before = document.activeElement;
  box = document.createElement('div'); box.id = 'ctl'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '操作の設定');
  box.innerHTML = `<section><h2>操作の設定</h2><p class="note">変えたい所を選んで、新しいボタンを押してね。ほかで使っているボタンを選ぶと、入れかわるよ。</p>
<div class="list"></div><p role="status"></p>
<div class="feet"><button type="button" data-close>戻る</button><button type="button" data-reset>はじめの配置に戻す</button><label><input type="checkbox">十字キーでも歩く</label></div></section>`;
  const list = box.querySelector('.list'), status = box.querySelector('[role=status]'), dpad = box.querySelector('input');
  const draw = () => {
    const at = list.scrollTop;
    list.innerHTML = '<div class="row head"><span>操作</span><span>コントローラー</span><span>キー・マウス</span></div>'; dpad.checked = OPTIONS.dpadMove;
    for (const [id, name] of ACTIONS) {
      const row = document.createElement('div'), text = document.createElement('span'); row.className = 'row'; text.textContent = name; row.append(text);
      for (const type of ['pad', 'key']) {
        if (type === 'pad' && !(id in PAD)) { const s = document.createElement('span'); s.textContent = '左スティック'; row.append(s); continue; }
        const b = document.createElement('button'); b.type = 'button'; b.dataset.bind = type + ':' + id;
        b.textContent = type === 'pad' ? padLabel(id) : KEYS[id].map(codeName).join('・') || 'なし';
        b.setAttribute('aria-label', `${name}：${type === 'pad' ? 'コントローラー' : 'キー・マウス'} ${b.textContent}`);
        b.onclick = () => wait(id, name, type); row.append(b);
      }
      list.append(row);
    }
    const menu = document.createElement('div'); menu.className = 'row'; menu.innerHTML = `<span>メニュー（変えられない）</span><span>${padName(9)}</span><span>Esc</span>`; list.append(menu);
    list.scrollTop = at;
  };
  let cancel = null;
  function wait(id, name, type) {
    const pad = type === 'pad', cover = document.createElement('div'); cover.id = 'ctl-wait'; cover.tabIndex = -1;
    cover.textContent = `「${name}」\n${pad ? 'コントローラーのボタンを押してね' : 'キーかマウスのボタンを押してね'}\n\nやめる：${pad ? `画面をさわる・${padName(9)}` : 'Esc'}`;
    const ac = new AbortController(), on = (target, kind, run) => target.addEventListener(kind, run, {capture:true, passive:false, signal:ac.signal});
    const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
    const end = (text, other) => {
      ac.abort(); clearTimeout(timer); capturePad(null); cover.remove(); cancel = null; draw();
      if (text) status.textContent = `「${name}」を ${text} にしたよ。` + (other ? `「${other}」と入れかえたよ。` : '');
      box.querySelector(`[data-bind="${type}:${id}"]`)?.focus();
    };
    const timer = setTimeout(end, 10000); cancel = () => end();
    const take = code => { const other = bindKey(id, code); end(codeName(code), other); };
    on(window, 'keydown', e => { stop(e); if (e.repeat) return; if (pad || e.code === 'Escape') end(); else if (e.code) take(e.code); });
    on(cover, 'click', e => { stop(e); if (pad || e.pointerType !== 'mouse') end(); });
    if (!pad) { // 離した時に決める（押した時だと、続きが下の画面に届く）
      on(cover, 'mousedown', stop); on(cover, 'mouseup', e => { stop(e); if (!e.sourceCapabilities?.firesTouchEvents) take('Mouse' + e.button); });
      on(cover, 'contextmenu', stop); on(cover, 'auxclick', stop);
      on(cover, 'wheel', e => { stop(e); if (e.deltaY) take(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); });
    }
    capturePad(button => { if (button === 9 || !pad) return end(); const other = bindPad(id, button); end(padName(button), other); });
    document.body.append(cover); cover.focus();
  }
  // 開いている間のキーは、うしろの画面へ渡さない
  const keydown = e => { if (cancel) return; e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); closeNow(); } };
  addEventListener('keydown', keydown, true);
  closeNow = () => {
    if (cancel) return cancel();
    removeEventListener('keydown', keydown, true); box.remove(); box = closeNow = null; before?.focus?.({preventScroll:true}); onClose?.();
  };
  box.querySelector('[data-close]').onclick = () => closeNow();
  box.querySelector('[data-reset]').onclick = () => { reset(); save(); draw(); status.textContent = 'はじめの配置に戻したよ。'; };
  dpad.onchange = () => { OPTIONS.dpadMove = dpad.checked; save(); };
  draw(); document.body.append(box); box.querySelector('[data-bind]').focus();
}
