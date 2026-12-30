// 見えている様子から音と曲を鳴らす：足音・武器・獣の声・BGM。
// 姿勢や位置を読むだけなので、共闘で部屋の主でも仲間でも同じ音になり、戦いの計算や通信には触らない
import {ear, hum, loadSong, loadSounds, sfx, song} from './sound.js?v=0.173.0';

const VILLAGE_SONG = 'otogi4';
// 狩場ごとの [歩き回る時の曲, 大型獣と戦う時の曲, まわりの音]
const STAGE_SONGS = {
  1:['spirit_steeds', 'kengeki', 'forest'], 2:['endless_woods', 'ametsuchi', 'forest'], 3:['misty_hollow', 'amenoshita2', 'water'], 4:['limpid_water', 'amenoshita3', 'water'],
  5:['black_crystal', 'kengeki'], 6:['overworld_folk', 'epicbattle_j', 'fire'], 7:['morning_snowfields', 'amenoshita3', 'wind'], 8:['foreboding', 'thunderclap'],
  9:['desert6', 'raid_ethnic', 'wind'], 10:['legacy_ruins', 'ametsuchi', 'forest'], 11:['ancient_gust', 'epicbattle_j', 'wind'], 12:['depthborn', 'epicbattle_deity', 'wind'],
};
// 小型獣：[声, 高さ]。1より小さいと低い声
const MOB_VOICE = {
  slime:['slime', 1], crystal_slime:['slime', 1.25], jellyfish:['slime', 1.15], leech:['slime', .8], slug:['slime', .75], sea_slug:['slime', .9], nautilus:['slime', .7],
  field_rat:['rat', 1], cave_bat:['rat', 1.45], meerkat:['rat', 1.2], hedgehog:['rat', .85], echidna:['rat', .75], kangaroo:['rat', .6],
  wild_boar:['boar', 1], tapir:['boar', 1.15], aardvark:['boar', 1.3], ice_seal:['boar', .75], camel:['boar', .65], okapi:['boar', .85], molten_beast:['boar', .55],
  boar:['boar', .6], wolf:['wolf', .65], forest_rabbit:['wolf', 1.15], giant_frog:['frog', .6],
  forest_wolf:['wolf', 1], snow_fox:['wolf', 1.35], civet:['wolf', 1.5], goblin:['monkey', .7], goblin_archer:['monkey', .8], snow_monkey:['monkey', 1],
  beetle:['beetle', 1], rock_shell:['beetle', .6], cave_spider:['beetle', 1.25], magma_beetle:['beetle', .75], scorpion:['beetle', 1.1], ice_beetle:['beetle', 1.2], ice_mantis:['beetle', 1.35], crab:['beetle', .7], kama_mantis:['beetle', 1.1], salamander:['lizard', .6],
  worker_bee:['bee', 1], locust:['bee', 1.4], poison_frog:['frog', 1], spore_mushroom:['spore', 1],
  water_lizard:['lizard', 1], eel:['lizard', .8], fire_wyvern:['lizard', .7], snow_owl:['bird', .7], toucan:['bird', 1.15], albatross:['bird', .85],
  piranha:['fish', 1.1], flying_fish:['fish', 1.25], skeleton:['bone', 1], archer:['bone', 1.15], cursed_knight:['zombie', .8], shaman:['ghost', .8], wisp:['ghost', 1.25],
};
// 大型獣：[声, 高さ, 足音の大きさ（0は足音なし）]
const BOSS_VOICE = {
  meadow_bull:['beast', 1, 1], boar:['beast', 1.15, .9], rhino:['beast', .85, 1.2], musk_ox:['beast', .92, 1.1], wolverine:['beast', 1.3, .5], anteater:['beast', 1.12, .6], mole:['beast', 1.25, .5], ice_ape:['beast', .78, 1], eternal_beast:['beast', .72, 1.2], grados:['beast', .65, 1.3],
  wolf:['wolf', 1, .5], forest_rabbit:['wolf', 1.4, .5], stag_beetle:['bug', 1, .5], centipede:['bug', .85, .3], abyss_spider:['bug', .75, .4], giant_scorpion:['bug', .9, .5],
  giant_frog:['frog', 1, .8], swamp_croc:['dragon', .85, .7], volcano_dragon:['dragon', .85, 1.2], felgnas:['dragon', .95, 1], frost_wyvern:['dragon', 1.12, .7], aquarios:['dragon', 1.05, 0],
  mushroom:['fungus', 1, .7], turtle:['sea', .9, 1], thunderEel:['sea', 1.1, 0], marlin:['sea', 1.3, 0], manta:['sea', 1, 0], crimson_serpent:['snake', .85, 0], sidewinder:['snake', 1.1, 0],
  yomi_samurai:['dead', 1, .7], bone_dragon:['dead', .8, 1], cassowary:['bird', 1, .6],
  armadillo:['beast', 1.1, .9], flower_dragon:['dragon', 1.2, .7], hermit_crab:['bug', .7, .6], venomKing:['bug', .8, .4], dune_horn:['dragon', .8, 1.3], pangolin:['beast', 1, 1],
  stone_lion:['beast', .8, 1.1], plumed_serpent:['snake', 1.2, 0], griffon:['bird', .8, .8], basilisk:['dragon', .9, 1],
};
const VOICES = {beast:['roar', 'growl', 'bullHurt', 'bullDie'], wolf:['howl', 'growl']};
for (const [key, name] of Object.entries({bug:'Bug', dragon:'Dragon', bird:'Bird', frog:'Frog', sea:'Sea', dead:'Dead', fungus:'Fungus', snake:'Snake'})) VOICES[key] = ['roar'+name, 'cry'+name];

const crossed = (from, to, shift) => Math.floor(to-shift) > Math.floor(from-shift);
const passed = (from, to, at) => from < at && to >= at;

// c：{H, M, HC, MCL, weapon, ranged, boss, windup, stage, quest, village, mobs(), yaw(), fighting(), finished()}
export function createListener(c) {
  const {H, M} = c, [field, battle, around] = STAGE_SONGS[c.stage] || STAGE_SONGS[1], heavy = ['greatsword', 'hammer'].includes(c.weapon);
  const [family, pitch, feet] = BOSS_VOICE[c.boss] || BOSS_VOICE.meadow_bull, [roar, growl, hurt = growl, die = roar] = VOICES[family];
  const mobs = new WeakMap(), me = {act:'', t:0, stride:0, demon:false}, boss = {act:'', t:0, ph:0, calm:3};
  let calm = 0, over = false, dead = false;
  loadSounds(['step', ...(c.village ? ['fire', 'coin', 'wear', 'forge', 'depart', 'ready'] : ['roll', 'draw', 'sheathe', 'hurt', 'guard', 'hit', 'hitBig', 'down', 'drink', 'loot', 'win', 'lose', 'charge1', 'charge2', 'charge3',
    ...(c.ranged ? ['bowDraw', 'bowShoot', 'arrowHit'] : ['swing', 'swingBig']), ...(c.quest ? [] : [roar, growl, hurt, die, 'stomp', 'hoof', 'scrape', 'swingBig'])])]);

  function hunter() {
    // 足が地面につくのは、1周期に2回（位相の 1/4 と 3/4。狩人の動きも同じ位相で進む）
    const stride = H.ph*2; if (H.spd > .6 && (H.act === 'loco' || H.act === 'draw' || H.stepping) && Math.abs(stride-me.stride) < .5 && crossed(Math.min(me.stride, stride), Math.max(me.stride, stride), .5)) sfx('step', {gain:.55+.06*H.spd, rate:H.drawn ? .92 : 1});
    me.stride = stride;
    const act = H.act, clip = c.HC[act], from = act !== me.act || H.t < me.t-.02 ? -1 : me.t, t = H.t;
    if (from < 0) {
      if (act === 'roll' || act === 'hop') sfx('roll', {rate:act === 'hop' ? 1.15 : 1});
      if (c.ranged && act.startsWith('atk') && !clip?.demonOnly) sfx('bowDraw');
    }
    if (act === 'down' && passed(from, t, .35)) sfx('down');
    if ((act === 'draw' || act === 'sheathe') && passed(from, t, clip?.swap ?? .3)) sfx(act);
    // 刃が走り出すところで風を切る
    if (!c.ranged && act.startsWith('atk')) for (const [i, hit] of (clip?.hits || (clip?.hit ? [clip.hit] : [])).entries()) if (passed(from, t, Math.max(0, hit[0]-.07)))
      sfx(heavy || H.charge ? 'swingBig' : 'swing', {gain:1+.12*(H.charge || 0), rate:(heavy && !H.charge ? 1.1 : 1)-.05*(H.charge || 0)+.05*(i%3)});
    if (H.demon && !me.demon) sfx('charge3', {rate:.8}); else if (!H.demon && me.demon) sfx('back', {rate:.8});
    Object.assign(me, {act, t, demon:H.demon});
  }

  function smallBeasts() {
    for (const m of c.mobs()) {
      const [voice, rate] = MOB_VOICE[m.id] || MOB_VOICE.slime, was = mobs.get(m), at = {x:m.x, z:m.z}, old = !['frog', 'bird', 'lizard', 'fish', 'bone', 'zombie', 'ghost', 'monkey', 'spore'].includes(voice);
      if (!was) { mobs.set(m, {state:m.state, hp:m.hp, dead:m.dead, slam:false, hop:0}); loadSounds(old ? [voice, voice+'Hurt', voice+'Die'] : [voice]); continue; }
      if (m.dead && !was.dead) old ? sfx(voice+'Die', {at, rate}) : sfx(voice, {at, rate:rate*.68, gain:1.2});
      else if (!m.dead) {
        if (m.hp < was.hp-.01) old ? sfx(voice+'Hurt', {at, rate}) : sfx(voice, {at, rate:rate*1.35, gain:.8});
        if (m.state !== was.state) { was.slam = false; if (m.state === 'wind' || m.state === 'dash') sfx(voice, {at, rate, gain:m.state === 'dash' ? 1.3 : 1}); if (m.state === 'strike' && !['hop', 'spore', 'archer'].includes(m.d?.ai)) sfx('swing', {at, gain:.7, rate:1.2}); }
        if (m.state === 'strike' && m.d?.ai === 'spore' && !was.slam) { was.slam = true; sfx('spore', {at}); }
        if (m.state === 'strike' && m.d?.ai === 'hop' && m.t >= .5 && !was.slam) { was.slam = true; sfx('slimeSlam', {at}); }
      }
      Object.assign(was, {state:m.state, hp:m.hp, dead:m.dead});
    }
  }

  // 大型獣の動きごとの [秒, 音, 大きさ, 高さ]。火や水など技の音は boss-effects.js が鳴らす
  function cues(act) {
    const k = c.MCL[act]; if (!k) return act === 'poison' ? [[.05, growl]] : [];
    if (act === 'roar') return [[k.shout, roar, 1.2]];
    if (act === 'cprep') return [...k.scrape.map(t => [t*c.windup, 'scrape']), [Math.max(0, k.dur*c.windup-.12), growl, 1.3]];
    if (act === 'stomp') return [[.1, growl, .8], [k.slam, 'stomp', 1.2]];
    if (act === 'butt') return [[.05, growl, .8], [.5, 'swingBig', 1.1, .75]];
    if (act === 'flinch') return [[0, hurt, 1.1, 1.1]];
    if (act === 'die') return [[0, die, 1.2, .85]];
    if (act === 'brake') return [[0, 'scrape', 1.1, .85]];
    if (act === 'airDive') return [[k.leave, growl, 1.2, 1.2], [k.slam-.25, 'swingBig', 1.2, .7], [k.slam, 'stomp', 1.2]];
    if (act === 'capSlam') return [[.05, growl], [k.slam, 'stomp', 1.2]];
    if (act === 'crocBite' || act === 'crocSweep') return [[.05, growl, .9], [k.hit[0], 'swingBig', 1.2, .75]];
    if (k.impact) return [[.05, growl, .9], [k.impact, ['leapSlam', 'shockFan'].includes(act) ? 'stomp' : 'swingBig', 1.1, .8]];
    return [[.05, growl]];
  }
  function bigBeast(dt) {
    const at = {x:M.x, z:M.z}, act = M.act, from = act !== boss.act || M.t < boss.t-.3 ? -1 : boss.t;
    if (act === 'knockdown' && from < 0) { sfx(hurt, {at, wide:true, gain:1.2, rate:pitch*.9}); }
    else for (const [t, name, gain = 1, rate = 1] of cues(act)) if (passed(from, M.t, t)) {
      const voice = [roar, growl, hurt, die].includes(name); sfx(name, {at, gain, rate:voice ? rate*pitch : rate, wide:voice || name === 'stomp'});
    }
    // 4本の足：駆ける時は強く
    const run = ['dash', 'flee'].includes(act) || M.ph-boss.ph > dt*1.6;
    if (feet && !M.dead && M.ph > boss.ph && M.ph-boss.ph < .4) for (const leg of run ? [.13, .25] : [.25, .75]) if (crossed(boss.ph, M.ph, leg)) sfx('hoof', {at, gain:(run ? 1.6 : .8)*feet, rate:Math.min(1.15, .75+.25*pitch)});
    if (!M.dead && ['idle', 'walk', 'turn', 'wander'].includes(act) && (boss.calm -= dt) <= 0) { boss.calm = M.tired ? 2.2 : 6+Math.random()*7; sfx(growl, {at, gain:M.tired ? .45 : .6, rate:pitch*(M.tired ? .75 : 1)}); }
    if (act === 'sleep' && (boss.calm -= dt) <= 0) { boss.calm = 3.6; sfx('growl', {at, gain:.4, rate:.6*pitch}); }
    Object.assign(boss, {act, t:M.t, ph:M.ph});
  }

  // 曲：里 → 狩場 → 大型獣に気づかれると戦いの曲 → 離れてしばらくすると戻る
  function music(dt) {
    if (c.village) { song(VILLAGE_SONG); hum('fire', {at:{x:0, z:0}, gain:1}); return; }
    if (around) hum(around, {gain:.8});
    const done = c.finished();
    if (done && !over) { song(null, 1); sfx('win'); } over = done;
    if (H.dead && !dead) { song(null, 1.2); sfx('lose'); } dead = Boolean(H.dead);
    if (done || dead) { calm = 0; return; }
    if (c.fighting()) calm = 6; else calm = Math.max(0, calm-dt);
    const next = calm > 0 ? battle : field; song(next, next === battle ? .5 : 2.5);
    if (!c.quest) loadSong(battle);
  }
  return dt => {
    Object.assign(ear, {x:H.x, z:H.z, yaw:c.yaw()});
    if (dt > 0) { hunter(); smallBeasts(); if (!c.village && !c.quest) bigBeast(dt); }
    music(dt);
  };
}
