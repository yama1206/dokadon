// ===== セーブデータの引き継ぎ：2台を直接つないで送る（8けたの番号）か、ファイルで移す。どこのサーバーにも保存しない =====
import {peerLibrary, opening} from './peer-battle.js?v=0.169.0';
import {progress, savedHunter, saveKey} from './progression.js?v=0.169.0';
import {APPEARANCE_KEY, normalizeAppearance, readAppearance} from './lib/jsm/kajutou/appearance.js?v=0.122.0';

const BACKUP = 'kajutou3d_transfer_backup_v1', PREFIX = 'kajutou3d-save-', GAME = 'kajutou-save', LIMIT = 200_000;
const plain = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
const id = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v);
const count = v => Number.isSafeInteger(v) && v >= 0 && v <= 99_999_999;
const pick = (from, ok) => Object.fromEntries(Object.entries(plain(from) || {}).filter(([k, v]) => id(k) && ok(v)));

// 送る中身（クラウドでも同じ形を使う）
// found と letters は、まだ記録していないセーブでは送らない（更新しただけで「この端末が進んだ」と見なされないように）
export const payload = () => {
  const {found, letters, ...save} = progress(), kept = JSON.parse(savedHunter());
  return JSON.stringify({game:GAME, version:1, save:{...save, ...(kept?.found ? {found} : {}), ...(kept?.letters ? {letters} : {})}, look:readAppearance()});
};
export function exportSave() {
  if (!savedHunter()) throw new Error('この端末には、まだセーブデータがありません。');
  return JSON.stringify({...JSON.parse(payload()), at:new Date().toISOString()});
}
// 外から来た物なので、決まった形の所だけを取り出す
export function readTransfer(text) {
  let data = null; try { if (typeof text === 'string' && text.length <= LIMIT) data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch {}
  const from = plain(data?.save);
  if (data?.game !== GAME || !from) throw new Error('このゲームのセーブデータではありません。');
  if (data.version !== 1) throw new Error('新しいセーブデータです。この端末のゲームを開き直してから、もう一度試してください。');
  if (!count(from.money) || !id(from.weapon) || !plain(from.armor) || !plain(from.materials)) throw new Error('セーブデータがこわれています。');
  const name = typeof from.hunterName === 'string' ? from.hunterName.trim() : '';
  const save = {
    materials:pick(from.materials, count), crafted:pick(from.crafted, v => v === true), armor:pick(from.armor, id), weapon:from.weapon, money:from.money,
    items:pick(from.items, count), box:pick(from.box, count), cleared:pick(from.cleared, count), ...(plain(from.found) ? {found:pick(from.found, count)} : {}), ...(plain(from.letters) ? {letters:pick(from.letters, count)} : {}),
    hunterName:Array.from(name).length <= 16 && !/[\p{Cc}\p{Cf}]/u.test(name) ? name : '',
  };
  const at = new Date(data.at ?? NaN);
  return {save, look:normalizeAppearance(plain(data.look) || {}), at:isNaN(at) ? null : at};
}
export const summary = (save, at) => `狩人：${save.hunterName || '名前なし'}　所持金：${save.money}文　狩った大型獣：${Object.values(save.cleared).filter(Boolean).length}種` + (at ? `\n保存した日時：${at.toLocaleString('ja-JP')}` : '');

const locked = run => navigator.locks ? navigator.locks.request(saveKey, run) : run();
const put = (k, v) => v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
function swap(save, look, backup) { // 途中で失敗したら、元のまま残す
  const keys = [BACKUP, APPEARANCE_KEY, saveKey], old = keys.map(k => localStorage.getItem(k));
  try { [backup, look, save].forEach((v, i) => put(keys[i], v)); }
  catch { for (const k of keys) localStorage.removeItem(k); keys.forEach((k, i) => put(k, old[i])); throw new Error('この端末に保存できませんでした。元のセーブはそのままです。'); }
}
const now = () => JSON.stringify({save:localStorage.getItem(saveKey), look:localStorage.getItem(APPEARANCE_KEY)});
export const importSave = ({save, look}) => locked(() => swap(JSON.stringify(save), JSON.stringify(look), localStorage.getItem(saveKey) ? now() : null));
// 引き継ぐ前のセーブ（1つ前だけ）に戻す。もう一度押すと、引き継いだ方へ戻る
export function backupSave() { try { const b = JSON.parse(localStorage.getItem(BACKUP)); return b?.save ? b : null; } catch { return null; } }
export const keepBackup = ({save, look}) => put(BACKUP, JSON.stringify({save:JSON.stringify(save), look:JSON.stringify(look)}));
export const restoreBackup = () => locked(() => { const b = backupSave(); if (!b) throw new Error('前のセーブがありません。'); swap(b.save, b.look ?? null, now()); });

// ---------- 番号で送る・受け取る ----------
const friendly = e => e?.type === 'peer-unavailable' ? '番号が見つかりません。送る側の画面が開いたままか、番号が合っているか確かめてください。' : '通信が切れました。もう一度試してください。';
// 戻り値の done は、相手に届いたら終わる。stop でやめる
export async function sendSave() {
  const text = exportSave(), Peer = await peerLibrary(), code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e8).padStart(8, '0'), peer = new Peer(PREFIX+code, {debug:0});
  try { await opening(peer); } catch (e) { peer.destroy(); throw e; }
  let timer; const stop = () => { clearTimeout(timer); peer.destroy(); };
  const done = new Promise((resolve, reject) => {
    const fail = m => { stop(); reject(new Error(m)); };
    timer = setTimeout(() => fail('10分たったので、番号を消しました。もう一度「番号で送る」を押してください。'), 600_000);
    peer.on('error', e => fail(friendly(e)));
    let used = null;
    peer.on('connection', conn => {
      if (used) { conn.on('open', () => conn.close()); return; } used = conn; // 1つの番号で送れるのは1台だけ
      conn.on('open', () => conn.send(text));
      conn.on('data', m => { if (m === 'got') { setTimeout(stop, 500); clearTimeout(timer); resolve(); } });
      conn.on('close', () => { if (used === conn) used = null; });
      conn.on('error', () => { if (used === conn) used = null; });
    });
  });
  return {code, done, stop};
}
export async function receiveSave(code) {
  if (!/^\d{8}$/.test(code)) throw new Error('番号は、数字8けたで入れてください。');
  const Peer = await peerLibrary(), peer = new Peer({debug:0});
  try {
    await opening(peer);
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('つながりませんでした。2台を同じWi-Fiにつなぐか、ファイルで移してください。')), 25_000);
      const end = (run, v) => { clearTimeout(timer); run(v); }, fail = e => end(reject, new Error(friendly(e)));
      const conn = peer.connect(PREFIX+code, {reliable:true});
      peer.on('error', fail); conn.on('error', fail); conn.on('close', () => fail());
      conn.on('data', text => { try { const got = readTransfer(text); conn.send('got'); end(resolve, got); } catch (e) { end(reject, e); } });
    });
  } finally { setTimeout(() => peer.destroy(), 1500); }
}

// ---------- ファイル ----------
export async function saveFile() {
  const d = new Date(), two = n => String(n).padStart(2, '0'), name = `kaju-save-${d.getFullYear()}${two(d.getMonth()+1)}${two(d.getDate())}.txt`;
  const file = new File([exportSave()], name, {type:'text/plain'});
  // スマホは「共有」から、ファイルに保存したり自分に送ったりできる
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files:[file]})) {
    try { await navigator.share({files:[file]}); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return true;
}
export async function openFile(file) { if (file.size > LIMIT) throw new Error('このゲームのセーブデータではありません。'); return readTransfer(await file.text()); }
