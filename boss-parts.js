// ===== 斬・打・刺と、部位ごとの効きやすさ・部位破壊・敵の状態異常攻撃 =====
// 数値はすべて試し（docs/GAME_DESIGN.md の7）。大型獣を足す時は BOSS に1行、小型獣を足す時は MOB_MEAT と MOB_AILMENT に足す。
// 書かなくても動く（その時は、体つきが beast の標準になり、壊せる部位はない）。

export const HIT_TYPES = {slash:'斬', blunt:'打', pierce:'刺'};
const ORDER = ['slash', 'blunt', 'pierce'], TYPE_OF = {hammer:'blunt', lance:'pierce', bow:'pierce'};
// 武器の種類ごとの系統。なぎ払い・体当たり・盾の攻撃（hunter-moves.js の blunt）は、どの武器でも打
export const hitType = (weapon, move) => move?.blunt ? 'blunt' : TYPE_OF[weapon] || 'slash';

export const ZONES = {head:'頭', neck:'首', body:'胴', arm:'前脚', leg:'脚', tail:'尻尾', wing:'翼'};
// 部位の効きやすさ [斬, 打, 刺]（％）。高いほどよく通る。低くてもはじかれない。尻尾は、いちばんの弱点にしない
const MEAT = {
  beast:{head:[115, 130, 120], neck:[130, 100, 125], body:[100, 90, 105], arm:[90, 105, 80], leg:[90, 105, 80], tail:[105, 70, 85], wing:[110, 80, 125]},
  armored:{head:[100, 130, 110], neck:[125, 105, 130], body:[75, 110, 85], arm:[85, 115, 80], leg:[95, 105, 90], tail:[100, 80, 85], wing:[110, 80, 120]},
  soft:{head:[125, 110, 120], neck:[130, 100, 135], body:[110, 75, 105], arm:[95, 100, 85], leg:[95, 100, 85], tail:[105, 70, 90], wing:[115, 80, 110]},
  dragon:{head:[120, 125, 125], neck:[125, 95, 115], body:[90, 95, 110], arm:[90, 105, 80], leg:[90, 105, 80], tail:[105, 75, 85], wing:[95, 80, 130]},
  serpent:{head:[115, 125, 120], neck:[125, 100, 115], body:[95, 90, 105], arm:[90, 100, 80], leg:[90, 100, 80], tail:[100, 80, 90], wing:[110, 80, 120]},
};
export const WEAK = 1.2, TOUGH = .8;

// 壊せる部位のひな形。rate：壊れるまでに要るダメージ（最大体力に対する割合）、power：壊れた後、その部位を使う技の威力、
// need：その系統の攻撃でしか壊せない、moves：その部位を使う技
const KIND = {
  horn:{zone:'head', rate:.14, power:.7, effect:'突進や突き上げの威力が下がる', moves:['cprep', 'returnRush', 'butt', 'headLift', 'toss', 'zig', 'zigzag', 'line']},
  fang:{zone:'head', rate:.13, power:.7, effect:'かみつきの威力が下がる', moves:['bite', 'biteCombo', 'flankBite', 'doubleBite', 'leapBite', 'snapBite', 'poisonBite', 'crocBite', 'gulp', 'deathRoll', 'butt', 'cprep', 'headLift', 'zigzag', 'toss']},
  jaw:{zone:'head', rate:.14, power:.7, effect:'大顎の攻撃の威力が下がる', moves:['airDive', 'jawSnap', 'jawSweep', 'butt', 'headLift', 'cprep', 'rockFling']},
  crest:{zone:'head', rate:.13, power:.7, effect:'頭を使う攻撃の威力が下がる', moves:['butt', 'headLift', 'cprep', 'bite', 'tongue', 'earWhip', 'capSlam', 'capButt', 'capSpin', 'breath', 'wrath', 'slam', 'toss']},
  claw:{zone:'arm', rate:.14, power:.7, effect:'爪や腕の攻撃の威力が下がる', moves:['clawPair', 'claws', 'pounce', 'digStrike', 'digChain', 'armSwings', 'armSpin', 'star', 'dig', 'spin', 'leap', 'backPounce', 'balls', 'toss']},
  shell:{zone:'body', rate:.18, soften:.25, effect:'胴にダメージが通りやすくなる'},
  wing:{zone:'wing', rate:.1, power:.7, effect:'翼を使う攻撃の威力が下がる', moves:['gust', 'wingGust', 'leap', 'flyReturn', 'pounce', 'spin', 'ring', 'sweep', 'rain']},
  sac:{zone:'body', rate:.16, power:.75, ailment:.4, effect:'状態異常攻撃が弱くなる', moves:[]},
  tail:{zone:'tail', rate:.11, need:'slash', power:.6, reach:.75, cut:'tail2', effect:'尻尾攻撃が狭く、弱くなる',
    moves:['crocSweep', 'tailSlam', 'tailCyclone', 'tailSpin', 'tailWhip', 'tailSwing', 'tailSweep', 'tail', 'coilCrush']},
};
const part = (kind, name, mat, extra = {}) => ({kind, id:kind, name, mat, ...KIND[kind], ...extra});

// meat：効きやすさのひな形、zones：変える所だけ。chop：角などの先が折れる向きと、残る長さ、snap：横へ張り出した角の片方が折れる高さ
const BOSS = {
  meadow_bull:{meat:'beast', zones:{head:[100, 130, 105], neck:[130, 105, 130]}, parts:[part('horn', '角', 'bull_horn', {snap:['y', .4]}), part('tail', '尻尾', 'bull_hide', {moves:['rearKick', 'sideCheck'], effect:'切り落とせる（斬だけ）。後ろ蹴りと横体当たりが弱くなる'})]},
  boar:{meat:'beast', parts:[part('fang', '牙', 'boar_tusk')]},
  rhino:{meat:'armored', parts:[part('horn', '角', 'rhino_horn', {chop:['z', .86]}), part('shell', '背の鎧', 'rhino_plate')]},
  wolf:{meat:'beast', arms:true, parts:[part('fang', '牙', 'wolf_fang'), part('claw', '前脚の爪', 'wolf_claw'), part('tail', '尻尾', 'wolf_pelt')]},
  stag_beetle:{meat:'armored', parts:[part('jaw', '大顎', 'stag_mandible'), part('shell', '背の甲殻', 'stag_shell')]},
  forest_rabbit:{meat:'beast', parts:[part('crest', '耳', 'rabbit_tuft', {chop:['y', .8]}), part('claw', '後ろ脚', 'rabbit_fur', {zone:'leg', effect:'蹴りの威力が下がる', moves:['kickBack', 'tripleHop', 'spinKick', 'moonDrop', 'sideKick', 'stomp', 'leapSlam']})]},
  giant_frog:{meat:'soft', parts:[part('sac', '毒袋', 'toxic_gland', {zone:'neck', moves:['poison', 'venomSpit', 'poisonRing', 'tongue', 'tongueSweep']}), part('crest', '頭のこぶ', 'toad_gland', {moves:['tongue', 'tongueSweep', 'butt', 'headLift']})]},
  swamp_croc:{meat:'armored', parts:[part('fang', '牙', 'croc_scale'), part('shell', '背の鱗', 'croc_scale'), part('tail', '尻尾', 'croc_scale')]},
  mushroom:{meat:'soft', parts:[part('crest', '傘', 'king_cap', {rate:.17}), part('sac', '胞子袋', 'poison_spore', {moves:['sporeCast', 'sporeShot', 'sporeRain']})]},
  turtle:{meat:'armored', parts:[part('shell', '甲羅', 'crab_shell'), part('tail', '尻尾', 'turtle_moss', {cut:'tail1', moves:['tailSwing', 'shellSpin']})]},
  thunderEel:{meat:'soft', parts:[part('sac', '発電器官', 'thunder_core', {moves:['shockRing', 'boltLine', 'thunderFan', 'thunderRain', 'thunderRush']}), part('tail', '尾びれ', 'eel_skin', {cut:'tail3'})]},
  aquarios:{meat:'dragon', parts:[part('horn', '角', 'aqua_horn', {chop:['y', .8], moves:['cprep', 'butt', 'headLift', 'diveLeap', 'waterBreath', 'breathSweep']}), part('tail', '尻尾', 'aqua_fin')]},
  mole:{meat:'armored', arms:true, parts:[part('claw', '大爪', 'mole_claw'), part('shell', '背の結晶', 'crystal_shard')]},
  centipede:{meat:'armored', parts:[part('fang', '毒牙', 'centi_ember', {ailment:.5, moves:[...KIND.fang.moves, 'fireBalls', 'fireSweep', 'fireRain']}), part('shell', '晶殻', 'centi_shell'), part('tail', '尾', 'centi_shell', {cut:'seg7'})]},
  grados:{meat:'armored', arms:true, parts:[part('claw', '岩腕', 'grados_ore'), part('shell', '胸の岩', 'grados_core')]},
  volcano_dragon:{meat:'dragon', parts:[part('fang', '牙', 'hell_fang'), part('wing', '翼', 'black_scale'), part('tail', '尻尾', 'black_scale')]},
  felgnas:{meat:'armored', parts:[part('horn', '角', 'felg_horn', {snap:['x', .91]}), part('shell', '熔けた甲殻', 'molten_armor')]},
  crimson_serpent:{meat:'serpent', parts:[part('fang', '牙', 'centi_ember__crimson_serpent'), part('tail', '尾', 'centi_shell__crimson_serpent', {cut:'seg8', moves:['spin', 'sweep']})]},
  ice_ape:{meat:'beast', arms:true, parts:[part('claw', '氷の腕', 'ice_arm')]},
  frost_wyvern:{meat:'dragon', parts:[part('fang', '牙', 'frost_fang'), part('wing', '翼', 'frost_scale'), part('tail', '尻尾', 'frost_scale')]},
  eternal_beast:{meat:'beast', parts:[part('fang', '大牙', 'beast_fang__eternal_beast'), part('shell', '背の氷', 'mammoth_hide')]},
  yomi_samurai:{meat:'armored', arms:true, parts:[part('crest', '鬼面', 'onry_mask', {moves:['breath', 'wrath', 'butt', 'headLift', 'cprep', 'gust']}), part('claw', '籠手', 'onry_iron')]},
  abyss_spider:{meat:'soft', parts:[part('fang', '牙', 'curse_powder'), part('sac', '糸袋', 'abyss_thread', {zone:'tail', moves:['balls', 'breath', 'rain']})]},
  bone_dragon:{meat:'dragon', parts:[part('horn', '角', 'dragon_bone', {moves:['bite', 'toss', 'butt', 'cprep', 'headLift', 'breath']}), part('wing', '翼', 'dragon_bone'), part('tail', '尻尾', 'dragon_bone')]},
  giant_scorpion:{meat:'armored', arms:true, parts:[part('claw', '大ばさみ', 'scorpion_pincer'), part('tail', '毒針', 'scorpion_venom', {moves:['tail', 'bite'], ailment:.4})]},
  sidewinder:{meat:'serpent', parts:[part('fang', '毒牙', 'winder_fang', {ailment:.5}), part('tail', '尾', 'winder_scale', {cut:'seg7', moves:['spin', 'zig']})]},
  cassowary:{meat:'beast', parts:[part('crest', '冠', 'casso_crest', {chop:['y', .72]}), part('wing', '羽', 'casso_plume')]},
  wolverine:{meat:'beast', arms:true, parts:[part('claw', '爪', 'wolverine_claw'), part('fang', '牙', 'wolverine_fang')]},
  marlin:{meat:'soft', parts:[part('horn', '角', 'marlin_bill', {chop:['z', .8]}), part('wing', '胸びれ', 'marlin_fin')]},
  manta:{meat:'soft', parts:[part('wing', '大びれ', 'manta_wing'), part('tail', '尾', 'manta_skin', {cut:'seg3', moves:['spin', 'ring']})]},
  anteater:{meat:'beast', arms:true, parts:[part('claw', '爪', 'anteater_claw'), part('tail', '尻尾', 'anteater_fur', {moves:['spin', 'ring']})]},
  musk_ox:{meat:'beast', parts:[part('horn', '角', 'musk_horn', {snap:['x', .62]})]},
  armadillo:{meat:'armored', parts:[part('shell', '背の甲板', 'armd_plate'), part('tail', '尻尾', 'rock_scale__armadillo', {moves:['tail', 'spin']})]},
  flower_dragon:{meat:'soft', parts:[part('crest', '花冠', 'hana_petal', {moves:['bite', 'breath', 'balls', 'rain']}), part('tail', '尻尾', 'spider_silk__flower_dragon')]},
  hermit_crab:{meat:'armored', arms:true, parts:[part('claw', '大ばさみ', 'hard_shell'), part('shell', '背の殻', 'yado_shell')]},
  venomKing:{meat:'armored', parts:[part('fang', '毒牙', 'venom_king_fang', {ailment:.5}), part('shell', '甲殻', 'venom_shell')]},
  dune_horn:{meat:'armored', parts:[part('horn', '大角', 'dune_horn_tip'), part('tail', '尻尾', 'dune_hide')]},
  pangolin:{meat:'armored', arms:true, parts:[part('claw', '割り爪', 'pango_claw'), part('shell', '背の石鱗', 'pango_scale'), part('tail', '尻尾', 'pango_scale')]},
  stone_lion:{meat:'armored', arms:true, parts:[part('claw', '石爪', 'lion_stone'), part('fang', '石牙', 'lion_mane')]},
  plumed_serpent:{meat:'serpent', parts:[part('crest', '冠羽', 'plume_crown'), part('wing', '翼羽', 'plume_feather'), part('tail', '尾', 'plume_scale', {cut:'seg7', moves:['spin']})]},
  griffon:{meat:'beast', arms:true, parts:[part('wing', '翼', 'griffon_plume'), part('claw', '鉤爪', 'griffon_talon')]},
  basilisk:{meat:'dragon', parts:[part('fang', '毒牙', 'basil_fang', {ailment:.5}), part('tail', '尻尾', 'basil_scale')]},
};
const NONE = {meat:'beast', parts:[]};
const bossOf = id => BOSS[id] || NONE;
export const breakables = id => bossOf(id).parts;
export const breakable = (id, key) => breakables(id).find(entry => entry.id === key);
export const usesArms = id => Boolean(bossOf(id).arms);
export const zoneName = (id, zone) => zone === 'arm' && ['grados', 'ice_ape', 'yomi_samurai'].includes(id) ? '腕' : zone === 'arm' && ['giant_scorpion', 'hermit_crab'].includes(id) ? 'はさみ'
  : zone === 'tail' && id === 'abyss_spider' ? '腹' : zone === 'wing' && ['marlin', 'manta'].includes(id) ? 'ひれ' : ZONES[zone];
// 部位の効きやすさ（1＝100％）。broken：もう壊れた部位のid
export function meatOf(id, zone, type, broken = []) {
  const boss = bossOf(id), row = boss.zones?.[zone] || MEAT[boss.meat][zone] || MEAT[boss.meat].body;
  const soften = zone === 'body' && broken.some(key => breakable(id, key)?.soften) ? KIND.shell.soften : 0;
  return row[ORDER.indexOf(type)]/100+soften;
}
export const meatRow = (id, zone) => ORDER.map(type => meatOf(id, zone, type));

// 部位を使う技を、壊れた分だけ弱くする（ホストが技を始める時に使う。範囲も威力も、技の情報に入れて全員へ送られる）
export function weakenPlan(id, plan, broken) {
  let {damage} = plan, reach = 1;
  for (const key of broken) {
    const entry = breakable(id, key);
    if (!entry?.moves?.includes(plan.attackId)) continue;
    damage *= entry.power ?? 1; reach *= entry.reach ?? 1;
  }
  if (damage === plan.damage && reach === 1) return plan;
  const areas = reach === 1 ? plan.areas : plan.areas.map(area => ({...area, radius:area.radius*reach, ...(area.width ? {width:area.width*reach} : {})}));
  return {...plan, damage:Math.round(damage), areas};
}

// ---------- 大型獣の状態異常攻撃 ----------
// [状態異常, たまる量]。狩人は100で発症する。技の見た目（fx）で決まる物と、技ごとに決める物
const FX_AILMENT = [[/^venom|^poison/, ['poison', 100]], [/^thunder/, ['para', 45]], [/^(fire|lava)/, ['burn', 60]], [/^ic/, ['chill', 50]], [/^mud/, ['mud', 60]], [/^dark/, ['dark', 70]]];
// どれも、その生き物の体や暮らしに合う物だけにする（牙と爪は出血、蹴りと角の体当たりは気絶、毒を持つ物は毒）。null＝見た目からは決めない
const MOVE_AILMENT = {
  meadow_bull:{headLift:['stun', 45], cprep:['stun', 40]},
  boar:{headLift:['bleed', 50], butt:['bleed', 35]},
  rhino:{headLift:['soft', 60], butt:['soft', 40]},
  wolf:{clawPair:['bleed', 50], biteCombo:['bleed', 50], flankBite:['bleed', 50], crossRush:['bleed', 40]},
  stag_beetle:{jawSnap:['soft', 60], jawSweep:['soft', 45]},
  forest_rabbit:{dirtKick:['dark', 60], kickBack:['stun', 50], spinKick:['stun', 45], sideKick:['stun', 45]},
  giant_frog:{poison:['poison', 50], tongue:['poison', 45], tongueSweep:['poison', 45]},
  swamp_croc:{crocBite:['bleed', 45], doubleBite:['bleed', 45], leapBite:['bleed', 50], deathRoll:['bleed', 60]},
  mushroom:{sporeCast:['poison', 45], sporeShot:['sleep', 50], sporeRain:['sleep', 45], capSpin:['sleep', 45]},
  thunderEel:{shockRing:['para', 50], boltLine:['para', 45], thunderFan:['para', 45]},
  mole:{dirtToss:['dark', 60], clawPair:['bleed', 45], digStrike:['bleed', 40]},
  centipede:{poisonBite:['poison', 100], coilCrush:null, fireBalls:['poison', 50], fireSweep:['poison', 50], fireRain:['poison', 45]},
  grados:{armSwings:['soft', 50], rockThrow:['soft', 40]},
  crimson_serpent:{bite:['poison', 70]},
  ice_ape:{claws:['stun', 40]},
  yomi_samurai:{claws:['bleed', 50], bite:['bleed', 60], spin:['bleed', 50]},
  abyss_spider:{bite:['para', 60], balls:['para', 45]},
  giant_scorpion:{bite:['poison', 100], balls:['dark', 50]},
  sidewinder:{bite:['poison', 100], ring:['dark', 50]},
  cassowary:{toss:['bleed', 45], leap:['bleed', 50], spin:['bleed', 45]},
  wolverine:{claws:['bleed', 50], bite:['soft', 60]},
  marlin:{bite:['bleed', 60]},
  anteater:{claws:['bleed', 60]},
  armadillo:{zig:['stun', 45], leap:['stun', 45]},
  flower_dragon:{bite:['poison', 60]},
  hermit_crab:{claws:['soft', 50], toss:['soft', 50]},
  venomKing:{bite:['poison', 100], ring:['poison', 45]},
  dune_horn:{toss:['stun', 50], dig:['dark', 50]},
  pangolin:{claws:['bleed', 50], balls:['bleed', 40]},
  stone_lion:{claws:['stun', 40], bite:['soft', 60]},
  plumed_serpent:{bite:['bleed', 50]},
  griffon:{claws:['bleed', 50], bite:['bleed', 45]},
  basilisk:{bite:['poison', 100], sweep:['para', 60]},
  musk_ox:{toss:['stun', 45], zig:['poison', 50], line:['poison', 50], star:['poison', 50], rain:['poison', 45]},
};
export function attackAilment(id, attackId, fx, broken = []) {
  const own = MOVE_AILMENT[id]?.[attackId];
  const found = own !== undefined ? own : fx && FX_AILMENT.find(([pattern]) => pattern.test(fx))?.[1]
    || (attackId === 'poison' ? ['poison', 50] : null);
  if (!found) return null;
  let amount = found[1];
  for (const key of broken) { const entry = breakable(id, key); if (entry?.ailment && (entry.kind === 'sac' || entry.moves?.includes(attackId))) amount *= entry.ailment; }
  return [found[0], amount];
}
// 「この大型獣は、どの状態異常にしてくるか」（獣生態録に出す）
export const bossAilments = (id, moves) => [...new Set(moves.map(move => attackAilment(id, move.id, move.fx)?.[0]).filter(Boolean))];

// ---------- 小型獣 ----------
const MOB_MEAT = {
  salamander:[120, 80, 105], slime:[120, 70, 100], slug:[120, 70, 100], sea_slug:[120, 70, 100], jellyfish:[125, 70, 110], leech:[120, 80, 100],
  beetle:[80, 130, 90], crab:[80, 130, 90], rock_shell:[75, 135, 85], crystal_slime:[80, 130, 90], magma_beetle:[80, 130, 90], ice_beetle:[80, 130, 90], scorpion:[85, 125, 95], nautilus:[80, 130, 90],
  worker_bee:[100, 90, 125], cave_bat:[100, 90, 125], snow_owl:[100, 90, 125], fire_wyvern:[100, 90, 125], locust:[105, 95, 120], toucan:[100, 90, 125], albatross:[100, 90, 125], flying_fish:[100, 90, 125], wisp:[90, 90, 120],
  skeleton:[85, 135, 75], archer:[85, 135, 75], cursed_knight:[80, 130, 90], hedgehog:[90, 115, 85], echidna:[90, 115, 85], spore_mushroom:[125, 85, 105], cave_spider:[110, 100, 120],
};
export const mobMeat = (id, type) => (MOB_MEAT[id]?.[ORDER.indexOf(type)] ?? 100)/100;
export const mobMeatRow = id => ORDER.map(type => mobMeat(id, type));
const MOB_AILMENT = {
  poison:'giant_frog worker_bee poison_frog spore_mushroom scorpion sea_slug', bleed:'boar wolf forest_wolf leech piranha cave_bat ice_mantis hedgehog echidna kama_mantis',
  para:'jellyfish eel cave_spider', soft:'beetle rock_shell crab', burn:'magma_beetle fire_wyvern molten_beast', chill:'snow_owl ice_seal ice_beetle snow_fox snow_monkey',
  dark:'wisp cursed_knight nautilus civet', sleep:'shaman', mud:'slug slime salamander', stun:'forest_rabbit kangaroo',
};
const mobTable = Object.fromEntries(Object.entries(MOB_AILMENT).flatMap(([key, ids]) => ids.split(' ').map(id => [id, key])));
export const mobAilment = id => mobTable[id] ? [mobTable[id], 40] : null;

// ---------- 当たり判定の球がどの部位か ----------
// 部品のid（neck1・wingL など）から部位を決める。長い体（seg）は、前の半分が胴、後ろの半分が尻尾
export function partZone(boss, id, role, parts) {
  const name = id.replace(/[LR]?\d*$/, ''), number = Number(id.match(/\d+$/)?.[0]);
  if (role === 'head' || ['jaw', 'ear', 'trunk'].includes(name)) return 'head';
  if (name === 'neck') return 'neck';
  if (name === 'seg') return boss !== 'manta' && number <= (boss === 'marlin' ? 2 : parts.filter(p => p.id.startsWith('seg')).length/2) ? 'body' : 'tail';
  if (name === 'abd') return boss === 'abyss_spider' ? 'tail' : 'body';
  if (name === 'tail') return 'tail';
  if (['wing', 'tip', 'fin'].includes(name)) return 'wing';
  if (name === 'arm' || name === 'hand') return usesArms(boss) ? 'arm' : 'leg';
  if (['giant_scorpion', 'hermit_crab'].includes(boss) && /^(leg|shin)[LR]1$/.test(id)) return 'arm';
  return role === 'leg' || role === 'foot' ? 'leg' : 'body';
}
// 半径が決まっていない部品（翼・尻尾の先・足など）にも当たるよう、足りない球を作る。solid＝狩人の体が通りぬけない球
export function bossSpheres(boss, parts) {
  return parts.map(p => {
    const zone = partZone(boss, p.id, p.role, parts), solid = p.radius > 0 && !['head', 'leg', 'foot'].includes(p.role);
    if (p.radius > 0) return {id:p.id, zone, offset:p.offset.map((v, i) => v-p.pivot[i]), radius:p.radius*1.25, solid};
    const mean = (p.size[0]+p.size[1]+p.size[2])/3;
    if (zone === 'head' || p.role === 'joint' && zone === 'body' || mean < .2) return null;
    return {id:p.id, zone, offset:p.offset.map((v, i) => v-p.pivot[i]), radius:Math.max(.35, Math.min(.65, mean*(zone === 'wing' ? .62 : .5))), solid:false};
  }).filter(Boolean);
}
