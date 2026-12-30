// 効果音と BGM。元の素材と曲は snd/SOURCES.md、作る道具は tools/build-sounds.py と tools/build-music.py
import {readSound, saveSound} from './game-settings.js?v=0.173.0';
const V = '0.131.0';
// 名前：[種類の数, 大きさ, 高さのばらつき, 続けて鳴らす時の間（秒）]
const BANK = {
  swing:[2, .5, .08, .04], swingBig:[2, .75, .06, .05], hit:[3, .8, .08, .03], hitBig:[2, 1, .05, .03], guard:[2, .8, .05, .05], hurt:[2, .9, .06, .08],
  roll:[2, .7, .06, .1], draw:[1, .7, .03, .1], sheathe:[1, .7, .03, .1], bowDraw:[1, .7, .05, .2], bowShoot:[2, .8, .05, .05], arrowHit:[2, .7, .08, .03],
  charge1:[1, .7, 0, .1], charge2:[1, .75, 0, .1], charge3:[1, .85, 0, .1], step:[4, .45, .08, .08], down:[1, .9, 0, .3], rise:[1, .8, 0, .5],
  drink:[1, .8, .03, .3], loot:[1, .7, .04, .15], coin:[1, .8, .04, .05], wear:[1, .8, .04, .05], forge:[1, .9, .03, .1], depart:[1, .9, 0, .5],
  boar:[2, .8, .1, .12], boarHurt:[1, .7, .1, .12], boarDie:[1, .8, .08, .08], rat:[2, .6, .12, .1], ratHurt:[1, .6, .1, .1], ratDie:[1, .7, .1, .08],
  slime:[3, .5, .12, .1], slimeHurt:[1, .7, .1, .1], slimeSlam:[1, .9, .08, .08], slimeDie:[1, .8, .08, .08], wolf:[2, .7, .1, .15], wolfHurt:[1, .6, .1, .12], wolfDie:[1, .7, .08, .08],
  beetle:[2, .7, .1, .12], beetleHurt:[1, .6, .1, .1], beetleDie:[1, .8, .08, .08], bee:[2, .6, .1, .12], beeHurt:[1, .6, .1, .1], beeDie:[1, .7, .1, .08],
  frog:[2, .7, .08, .12], bird:[2, .7, .08, .12], lizard:[2, .7, .08, .12], fish:[2, .7, .08, .12], bone:[2, .7, .08, .12], zombie:[2, .7, .08, .15], ghost:[2, .7, .06, .15], monkey:[2, .7, .08, .12], spore:[2, .7, .08, .12],
  roar:[1, 1, .02, 1], growl:[3, .7, .05, .4], bullHurt:[1, .9, .03, .5], bullDie:[1, 1, 0, 1], howl:[1, 1, .02, 1], roarBug:[1, 1, .02, 1], cryBug:[2, .8, .05, .4], roarDragon:[1, 1, .02, 1], cryDragon:[2, .8, .05, .4],
  roarBird:[1, 1, .02, 1], cryBird:[2, .8, .05, .4], roarFrog:[1, 1, .02, 1], cryFrog:[2, .8, .05, .4], roarSea:[1, 1, .02, 1], crySea:[2, .8, .05, .4], roarDead:[1, 1, .02, 1], cryDead:[2, .8, .05, .4],
  roarFungus:[1, 1, .02, 1], cryFungus:[2, .8, .05, .4], roarSnake:[1, 1, .02, 1], crySnake:[2, .8, .05, .4],
  hoof:[2, .55, .08, .05], scrape:[2, .8, .05, .1], stomp:[2, 1, .04, .08], thunder:[1, .8, .06, .1], fireBurst:[1, .9, .06, .1], iceBurst:[1, .9, .06, .08], waterBurst:[2, .9, .06, .1], windBurst:[1, .9, .06, .1],
  poisonBurst:[1, .9, .06, .1], darkBurst:[1, .9, .05, .1], boneBurst:[1, .9, .06, .08],
  win:[1, 1, 0, .5], lose:[1, 1, 0, .5], deny:[1, .7, 0, .15], ready:[1, .8, 0, .1], move:[1, .6, .02, .03], ok:[1, .7, 0, .05], back:[1, .7, 0, .05],
};
const LOOPS = {fire:.8, forest:.6, water:.7, wind:.7}, MAX = 28;
// くり返す長さ（秒。tools/build-music.py が出す値）
const SONGS = {sakuya:82.353, otogi4:117.6533, spirit_steeds:121.1429, endless_woods:120.6, misty_hollow:130.1818, limpid_water:157.5, black_crystal:95.8333, overworld_folk:75, morning_snowfields:85.8948, foreboding:129.8571,
  desert6:83.3333, legacy_ruins:155.2941, ancient_gust:63.1578, depthborn:121.0634, kengeki:98.9091, ametsuchi:112.5, amenoshita2:94.6479, amenoshita3:120, epicbattle_j:91.2, thunderclap:95, raid_ethnic:108, epicbattle_deity:117.6585};
const EDGE = .1;

// 聞いている所（狩人の場所とカメラの向き）。listen.js が毎コマ書く
export const ear = {x:0, z:0, yaw:0};
let AC = null, sfxBus = null, bgmBus = null, playing = 0;
const files = new Map(), sounds = new Map(), before = new Map(), last = new Map(), loops = new Map();
// 設定の 0〜100 を、耳で感じる大きさに近い形へ直す
const loud = v => (v/100)**1.6;

const get = path => fetch(`snd/${path}.mp3?v=${V}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
const filesOf = name => LOOPS[name] || !BANK[name] || BANK[name][0] === 1 ? [name] : Array.from({length:BANK[name][0]}, (_, i) => name+(i+1));
// 使う音を先に読む。音を出せるようになったら、使える形に直す
export function loadSounds(names) {
  for (const name of names) if (BANK[name] || LOOPS[name]) for (const file of filesOf(name)) if (!files.has(file)) {
    files.set(file, get(file).catch(error => { console.warn('音を読み込めませんでした', file, error); return null; }));
    if (AC) decode(file);
  }
}
async function decode(file) {
  const data = await files.get(file); if (!data || sounds.has(file)) return;
  try { const sound = await AC.decodeAudioData(data); sounds.set(file, LOOPS[file] ? seamless(sound) : sound); } catch (error) { console.warn('音を使えませんでした', file, error); }
}
// 鳴りつづける音：前後の無音を落とし、終わりを始めに重ねて、つなぎ目をなくす
function seamless(sound) {
  const rate = sound.sampleRate, cut = Math.round(rate*.1), cross = Math.round(rate*.8), from = sound.getChannelData(0).subarray(cut, sound.length-cut), n = from.length-cross;
  const out = AC.createBuffer(1, n, rate), to = out.getChannelData(0); to.set(from.subarray(0, n));
  for (let i = 0; i < cross; i++) { const k = i/cross; to[i] = from[i]*Math.sqrt(k)+from[n+i]*Math.sqrt(1-k); }
  return out;
}
// 画面をさわった時・ボタンを押した時に呼ぶ。ブラウザーは、さわるまで音を出させてくれない
export function audio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const set = readSound();
    sfxBus = AC.createGain(); sfxBus.gain.value = loud(set.sfx); bgmBus = AC.createGain(); bgmBus.gain.value = loud(set.bgm);
    // 同じ時にたくさん鳴っても割れないように、最後で頭をおさえる
    const lid = AC.createDynamicsCompressor(); lid.threshold.value = -8; lid.knee.value = 0; lid.ratio.value = 20; lid.attack.value = .001; lid.release.value = .08;
    const press = AC.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.release.value = .2;
    const out = AC.createGain(); out.gain.value = .75;
    sfxBus.connect(press).connect(lid); bgmBus.connect(lid); lid.connect(out).connect(AC.destination);
    for (const file of files.keys()) decode(file);
    AC.onstatechange = playSong;
  }
  if (AC.state !== 'running' && !document.hidden) AC.resume()?.catch?.(() => {});
}
// 前の画面から続けて音を出せる時はすぐに、だめなら最初にさわった時に鳴らす
export function startAudio() {
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, audio, {capture:true, passive:true});
  document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : audio(); });
  // iPhone：消音スイッチが入っていても、ゲームの音を出す
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  audio();
}
export function setVolume(kind, value) {
  saveSound({...readSound(), [kind]:value});
  if (AC) (kind === 'bgm' ? bgmBus : sfxBus).gain.setTargetAtTime(loud(value), AC.currentTime, .03);
  if (kind === 'sfx') sfx('ok');
}
// 音量のつまみ：data-sound="bgm" か "sfx" を付けた input と、となりの output をつなぐ
export function volumeInputs(root) {
  for (const input of root.querySelectorAll('[data-sound]')) {
    const show = () => { root.querySelector(`output[for="${input.id}"]`).textContent = Number(input.value) ? input.value+'％' : 'なし'; };
    Object.assign(input, {min:0, max:100, step:10, value:readSound()[input.dataset.sound]}); show();
    input.addEventListener('input', () => { show(); setVolume(input.dataset.sound, Number(input.value)); });
  }
}

// 遠いほど小さく、カメラから見て右の物は右から聞こえる。wide はほえ声など、遠くまで届く音
function place(at, wide) {
  if (!at) return {near:1, pan:0};
  const dx = at.x-ear.x, dz = at.z-ear.z, d = Math.hypot(dx, dz), far = wide ? 120 : 45;
  if (d >= far) return {near:0, pan:0};
  const side = (-dx*Math.cos(ear.yaw)+dz*Math.sin(ear.yaw))/Math.max(4, d);
  return {near:(1-d/far)/(1+(d/(wide ? 24 : 10))**2), pan:Math.max(-1, Math.min(1, side))*.75};
}
// at：鳴る場所 {x,z}（なければ耳もと）　gain：大きさ　rate：高さ（1より小さいと低い）
export function sfx(name, {at = null, gain = 1, rate = 1, wide = false} = {}) {
  const bank = BANK[name]; if (!bank) { console.warn('知らない音', name); return; }
  sfx.log?.push(name);
  if (!files.has(filesOf(name)[0])) loadSounds([name]);
  if (AC?.state !== 'running') return;
  const [count, size, spread, gap] = bank, {near, pan} = place(at, wide), level = size*gain*near, now = AC.currentTime;
  if (level < .02 || now-(last.get(name) ?? -9) < gap || playing >= MAX && level < .6) return;
  let pick = Math.floor(Math.random()*count); if (count > 1 && pick === before.get(name)) pick = (pick+1)%count; // 同じ音を続けない
  const sound = sounds.get(filesOf(name)[pick]); if (!sound) return;
  last.set(name, now); before.set(name, pick);
  const source = AC.createBufferSource(), volume = AC.createGain(); source.buffer = sound; source.playbackRate.value = rate*(1+(Math.random()*2-1)*spread); volume.gain.value = level;
  let end = source.connect(volume); if (pan && AC.createStereoPanner) { const side = AC.createStereoPanner(); side.pan.value = pan; end = end.connect(side); }
  end.connect(sfxBus); playing++; source.onended = () => { playing--; end.disconnect(); }; source.start();
}
// 鳴りつづける音の大きさ（場所つき）
export function hum(name, {at = null, gain = 1} = {}) {
  if (!files.has(name)) loadSounds([name]);
  if (AC?.state !== 'running' || !sounds.has(name)) return;
  let one = loops.get(name);
  if (!one) { const source = AC.createBufferSource(); one = AC.createGain(); source.buffer = sounds.get(name); source.loop = true; one.gain.value = 0; source.connect(one).connect(sfxBus); source.start(); loops.set(name, one); }
  one.gain.setTargetAtTime(LOOPS[name]*gain*place(at).near, AC.currentTime, .2);
}
// 画面のボタン：選ぶ場所が動いた時と、決めた時。鳴らす音を変えたいボタンは data-se に音の名前を書く（none で鳴らさない）
export function menuSounds() {
  loadSounds(['move', 'ok', 'back', 'deny']);
  addEventListener('focusin', e => { if (e.target.classList?.contains('pad-focus')) sfx('move'); });
  addEventListener('change', e => { if (!e.target.matches?.('[data-sound]')) sfx('move'); });
  addEventListener('click', e => {
    const el = e.target.closest?.('button,a[href]'); if (!el) return;
    const name = el.dataset.se || (el.matches('[data-close],[data-menu]') || /^(‹|戻る|やめる|続ける|設定へ戻る)/.test(el.textContent.trim()) ? 'back' : 'ok');
    if (name !== 'none') sfx(name);
  }, true);
}

// ---------- BGM ----------
const PLACE = 'kajutou3d_song', tracks = new Map(), places = new Map();
let wanted = null, now = null; // now：{id, source, gain, start, from}
const here = song => EDGE+(song.from-EDGE+AC.currentTime-song.start)%SONGS[song.id];
// 曲を読んでおく（32kHz にして、スマホのメモリーを節約する）
export function loadSong(id) {
  if (tracks.has(id)) return tracks.get(id);
  const track = {id, buffer:null}; tracks.set(id, track);
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  get('bgm/'+id).then(data => new Offline(2, 1, 32000).decodeAudioData(data)).then(buffer => { track.buffer = buffer; playSong(); })
    .catch(error => { tracks.delete(id); console.warn('曲を読み込めませんでした', id, error); });
  return track;
}
// 曲を変える。null で止める。前に流した曲は、続きから流す
export function song(id, fade = 1.5) {
  if (wanted?.id === id || !wanted && !id) return;
  song.log?.push(id); wanted = id ? {id, fade} : null;
  if (id) loadSong(id);
  if (now && now.id !== id) {
    const old = now; now = null; places.set(old.id, here(old));
    const t = AC.currentTime; old.gain.gain.cancelScheduledValues(t); old.gain.gain.setValueAtTime(old.gain.gain.value, t); old.gain.gain.linearRampToValueAtTime(0, t+fade); old.source.stop(t+fade+.05);
  }
  playSong();
}
function playSong() {
  if (!wanted || now || AC?.state !== 'running') return;
  const buffer = tracks.get(wanted.id)?.buffer; if (!buffer) return;
  const {id, fade} = wanted, source = AC.createBufferSource(), gain = AC.createGain(), t = AC.currentTime;
  let from = places.get(id);
  if (from === undefined) try { const kept = JSON.parse(sessionStorage.getItem(PLACE)); if (kept?.id === id) from = kept.at; } catch {}
  if (!(from >= EDGE && from < EDGE+SONGS[id])) from = EDGE;
  source.buffer = buffer; source.loop = true; source.loopStart = EDGE; source.loopEnd = EDGE+SONGS[id];
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t+Math.min(fade, from > EDGE ? .8 : .15));
  source.connect(gain).connect(bgmBus); source.onended = () => gain.disconnect(); source.start(t, from);
  now = {id, source, gain, start:t, from};
}
// 次の画面でも同じ曲なら、続きから流す
addEventListener('pagehide', () => { try { if (now) sessionStorage.setItem(PLACE, JSON.stringify({id:now.id, at:here(now)})); else sessionStorage.removeItem(PLACE); } catch {} });
export const soundState = () => ({state:AC?.state, song:now?.id ?? null, at:now ? here(now) : 0, playing, sounds:sounds.size, loops:[...loops.keys()], bgm:bgmBus?.gain.value, sfx:sfxBus?.gain.value});
