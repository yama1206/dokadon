// ===== クラウド保存：自分で決めた名前と合言葉で、どの端末でも同じセーブで遊ぶ =====
// モンダンのクラウド保存と同じ Firestore に置く。置き場所の名前は、名前と合言葉から作った64文字（合言葉を知らない人は開けない）。
// 端末の中のセーブが主で、クラウドはその写し。通信できなくても遊べる。
// 「最後にクラウドと合わせた時」から、どちらが変わったかだけで決める（端末の時計は使わない）。両方変わっていたら、人に聞く。
import {payload, readTransfer, importSave, keepBackup, summary} from './save-transfer.js?v=0.147.0';
import {progress, savedHunter} from './progression.js?v=0.147.0';

const VERSION = '0.104.0', LINK = 'kajutou3d_cloud_v1';
const CFG = {project:'mondan-5e231', key:'AIzaSyAsbA5pIwu1r9YXMJZRkNZPWRlkGiv7oE8'}; // ウェブに載せる前提の番号（秘密ではない）
const read = () => { try { const o = JSON.parse(localStorage.getItem(LINK)); return /^[0-9a-f]{64}$/.test(o?.id) ? o : null; } catch { return null; } };
const write = o => { if (o) localStorage.setItem(LINK, JSON.stringify(o)); else localStorage.removeItem(LINK); };
const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36)+(b >>> 0).toString(36)+s.length; };
const local = () => savedHunter() ? payload() : null;

const url = (id, ut) => `https://firestore.googleapis.com/v1/projects/${CFG.project}/databases/(default)/documents/saves/${id}?key=${CFG.key}`
  + (ut === undefined ? '' : ut === null ? '&currentDocument.exists=false' : '&currentDocument.updateTime='+encodeURIComponent(ut));
const body = raw => JSON.stringify({fields:{data:{stringValue:raw}, savedAt:{integerValue:String(Date.now())}, gameVersion:{stringValue:VERSION}}});
const trouble = () => new Error('クラウドにつながりませんでした。この端末のセーブでそのまま遊べます。');
async function call(link, options) {
  try { return await fetch(link, {cache:'no-store', signal:AbortSignal.timeout?.(12_000), ...options}); } catch { throw trouble(); }
}
async function load(id) {
  const r = await call(url(id)); if (r.status === 404) return null; if (!r.ok) throw trouble();
  const j = await r.json(); return {raw:j.fields?.data?.stringValue || '', at:new Date(Number(j.fields?.savedAt?.integerValue) || 0), ut:j.updateTime};
}
// 最後に見た時のままの時だけ書く。ほかの端末が先に書いていたら false
async function store(link, raw) {
  link.sent = [...(link.sent || []), hash(raw)].slice(-4); write(link);
  const r = await call(url(link.id, link.ut ?? null), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:body(raw)});
  if ([400, 404, 409, 412].includes(r.status)) return false; if (!r.ok) throw trouble();
  done(link, (await r.json()).updateTime, raw); return true;
}
function done(link, ut, raw) { if (read()?.id !== link.id) return; Object.assign(link, {ut, base:hash(raw), at:Date.now()}); write(link); }

let status = '', running = null, lastPush = -1e9, options = {ask:() => false, auto:() => false, applied() {}};
export const cloudInfo = () => { const l = read(); return l && {name:l.name, at:l.at || 0, status}; };
const locked = run => navigator.locks ? navigator.locks.request(LINK, run) : run();

// クラウドと合わせる。戻り値：'same' 同じ／'sent' 送った／'got' 読みこんだ／'wait' 人が決めるまで待つ／'off' つないでいない
export function syncCloud() { return running ||= locked(sync).then(v => { status = ''; return v; }, e => { status = e.message; throw e; }).finally(() => { running = null; }); }
async function sync() {
  for (let turn = 0; turn < 3; turn++) {
    const link = read(); if (!link) return 'off';
    const cloud = await load(link.id), mine = local(), changed = mine !== null && hash(mine) !== link.base;
    if (!cloud?.raw) { if (!mine) return 'same'; link.ut = cloud ? cloud.ut : null; if (await store(link, mine)) return 'sent'; continue; }
    if (cloud.raw === mine) { done(link, cloud.ut, mine); return 'same'; }
    // 返事を受け取れなかっただけで、自分が送った物ならそのまま続ける
    const own = cloud.ut === link.ut || link.sent?.includes(hash(cloud.raw));
    if (own && mine !== null) { link.ut = cloud.ut; if (!changed) { done(link, cloud.ut, mine); return 'same'; } if (await store(link, mine)) return 'sent'; continue; }
    const got = readTransfer(cloud.raw);
    if (mine === null || !changed && options.auto()) { await take(link, cloud, got); options.applied(); return 'got'; }
    if (options.ask()) choose(link, cloud, got, changed);
    return 'wait';
  }
  throw trouble();
}
async function take(link, cloud, got) { await importSave(got); done(link, cloud.ut, payload()); }

// ---------- どちらのセーブを使うか聞く ----------
let box = null, shut = null;
export const cloudBox = () => box;
export const closeCloud = () => shut?.();
function ask(title, text, buttons) {
  if (box) return;
  box = document.createElement('div'); box.id = 'cloud-ask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
  box.innerHTML = `<style>#cloud-ask{position:fixed;inset:0;z-index:58;display:flex;align-items:center;justify-content:center;padding:12px;background:#000b;pointer-events:auto;font:15px/1.6 sans-serif;color:#f6e2b0}
#cloud-ask section{box-sizing:border-box;width:min(480px,100%);max-height:100%;overflow:auto;padding:16px;border:1px solid #a77e46;border-radius:8px;background:#1c110b;text-align:left}
#cloud-ask h2{margin:0 0 8px;font-size:18px}#cloud-ask p{margin:0 0 10px;white-space:pre-line;overflow-wrap:anywhere}
#cloud-ask button{display:block;box-sizing:border-box;width:100%;min-height:44px;margin:6px 0 0;border:1px solid #967047;border-radius:5px;background:#2a1a10;color:inherit;font:inherit;cursor:pointer}</style><section><h2></h2><p></p></section>`;
  box.querySelector('h2').textContent = title; box.querySelector('p').textContent = text;
  const before = document.activeElement, keydown = e => { e.stopPropagation(); if (e.code === 'Escape') { e.preventDefault(); shut(); } };
  shut = () => { removeEventListener('keydown', keydown, true); box.remove(); box = shut = null; before?.focus?.({preventScroll:true}); };
  for (const [label, run] of buttons) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; box.querySelector('section').append(b);
    b.onclick = async () => { if (!run) return shut(); for (const el of box.querySelectorAll('button')) el.disabled = true; try { await run(); shut?.(); } catch (e) { shut?.(); ask('うまくいきませんでした', e.message, [['閉じる']]); } };
  }
  addEventListener('keydown', keydown, true); document.exitPointerLock?.(); document.body.append(box); box.querySelector('button').focus();
}
function choose(link, cloud, got, changed) {
  ask(changed ? 'どちらのセーブを使いますか？' : '別の端末で進んだセーブがあります',
    `【クラウド】\n${summary(got.save, cloud.at)}\n\n【この端末】\n${summary(progress())}\n\n使わなかった方は、1つ前のセーブとしてこの端末に残ります。`, [
    ['クラウドのセーブを使う', async () => { await take(link, cloud, got); options.applied(); }],
    ['この端末のセーブを使う', async () => {
      const old = link.ut; link.ut = cloud.ut; keepBackup(got);
      if (!await store(link, payload())) { link.ut = old; write(link); throw new Error('また別の端末で保存されました。もう一度選んでください。'); }
    }],
    ['あとで決める'],
  ]);
}

// ---------- つなぐ・外す ----------
async function place(name, pass) {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:text.encode('kajutou-save:'+name), iterations:200_000}, key, 256);
  return [...new Uint8Array(bits)].map(v => v.toString(16).padStart(2, '0')).join('');
}
// はじめての名前と合言葉なら、確かめてから新しく作る。もうある所なら、その中身と合わせる
export async function connectCloud(name, pass) {
  name = name.normalize('NFKC').trim(); pass = pass.normalize('NFKC').trim();
  if (!name) throw new Error('名前を入れてください。'); if (Array.from(pass).length < 6) throw new Error('合言葉は、6文字以上にしてください。');
  const id = await place(name, pass), cloud = await load(id), link = {id, name, ut:null, base:'', sent:[]};
  if (cloud?.raw) {
    const got = readTransfer(cloud.raw), mine = local();
    if (mine === null || mine === cloud.raw) { write(link); if (mine === null) { await take(link, cloud, got); options.applied(); } else done(link, cloud.ut, mine); return; }
    return choose2(link, cloud, got);
  }
  if (!savedHunter()) throw new Error('この名前と合言葉のセーブは見つかりません。文字が合っているか確かめてください。');
  ask('新しくクラウド保存を始めますか？', `「${name}」とこの合言葉のセーブは、まだクラウドにありません。\nこの端末のセーブで始めます。\n\n${summary(progress())}\n\nもう別の端末で始めているのに、これが出た時は、文字がちがっています。`, [
    ['始める', async () => { write(link); link.ut = cloud ? cloud.ut : null; try { if (!await store(link, payload())) throw trouble(); } catch (e) { write(null); throw e; } options.applied(); }], ['やめる']]);
}
function choose2(link, cloud, got) { // つなぐ時：選ぶまでは、つながない
  ask('どちらのセーブを使いますか？', `【クラウド】\n${summary(got.save, cloud.at)}\n\n【この端末】\n${summary(progress())}\n\n使わなかった方は、1つ前のセーブとしてこの端末に残ります。`, [
    ['クラウドのセーブを使う', async () => { write(link); await take(link, cloud, got); options.applied(); }],
    ['この端末のセーブを使う', async () => { write(link); link.ut = cloud.ut; keepBackup(got); try { if (!await store(link, payload())) throw trouble(); } catch (e) { write(null); throw e; } options.applied(); }],
    ['やめる'],
  ]);
}
export const disconnectCloud = () => write(null);

// ---------- 自動で合わせる（画面ごとに1回呼ぶ） ----------
// ask：今、聞いてよいか／auto：この端末が変わっていなければ、聞かずに読みこんでよいか／applied：セーブが入れかわった後
export function startCloud(set) {
  options = {...options, ...set};
  const quiet = () => syncCloud().catch(() => {});
  const changed = () => { const link = read(), mine = link && local(); return mine && hash(mine) !== link.base ? [link, mine] : null; };
  let seen = '', since = 0;
  setInterval(() => { // セーブが変わって4秒落ち着いたら送る（続けて変わっても、15秒に1回まで）
    if (document.hidden || box || running) return; const c = changed(); if (!c) return;
    const h = hash(c[1]), now = performance.now(); if (h !== seen) { seen = h; since = now; return; }
    if (now-since > 4000 && now-lastPush > 15_000) { lastPush = now; quiet(); }
  }, 2000);
  const flush = () => { // 画面を閉じる時・移る時：待たずに送る
    const c = changed(); if (!c || box || !c[0].ut) return; const [link, mine] = c, b = body(mine); if (b.length > 60_000) return;
    link.sent = [...(link.sent || []), hash(mine)].slice(-4); write(link);
    fetch(url(link.id, link.ut), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:b, keepalive:true}).catch(() => {});
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else quiet(); });
  return quiet();
}
