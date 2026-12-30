// ===== 属性攻撃：火・水・雷・氷・冥 =====
// 属性は「当たったその瞬間に足されるダメージ」。時間をかけて効く状態異常（status-effects.js）とは別の物。
// 効きやすさは獣ごとの表に、部位の倍率を掛ける。数値はすべて試し（docs/GAME_DESIGN.md の9）。
import {breakable} from './boss-parts.js?v=0.171.0';

export const ELEMENTS = {
  fire:{name:'火', color:0xff6a20, css:'#ff9a5c'}, water:{name:'水', color:0x3f9cff, css:'#7cc0ff'}, thunder:{name:'雷', color:0xffe040, css:'#ffe85c'},
  ice:{name:'氷', color:0xa8ecff, css:'#b8f0ff'}, mei:{name:'冥', color:0x9a5cff, css:'#c39aff'},
};
export const ELEMENT_KEYS = Object.keys(ELEMENTS);

// その獣の体への効きやすさ [火, 水, 雷, 氷, 冥]（％、100がふつう）。生き物の体つきと、すむ場所から決める。
// 毛皮・虫・きのこは火、水にすむ物は雷、体の冷たい物（トカゲ・ヘビ・カエル・虫）は氷、岩と熔けた体は水に弱い
const HIDE = {
  meadow_bull:[125, 100, 110, 90, 100], boar:[80, 125, 110, 105, 100], rhino:[90, 100, 125, 115, 100],
  wolf:[130, 95, 110, 70, 90], stag_beetle:[130, 85, 100, 120, 100], forest_rabbit:[130, 110, 110, 80, 105],
  giant_frog:[110, 50, 120, 130, 90], swamp_croc:[85, 50, 115, 130, 95], mushroom:[135, 50, 90, 115, 70],
  turtle:[80, 40, 130, 115, 100], thunderEel:[115, 60, 20, 125, 100], aquarios:[85, 30, 130, 100, 110],
  mole:[105, 130, 60, 115, 95], centipede:[115, 100, 90, 130, 90], grados:[50, 130, 60, 110, 95],
  volcano_dragon:[20, 130, 95, 125, 100], felgnas:[20, 125, 100, 130, 100], crimson_serpent:[20, 120, 95, 135, 100],
  ice_ape:[135, 80, 110, 20, 100], frost_wyvern:[130, 70, 120, 20, 100], eternal_beast:[135, 75, 105, 30, 100],
  yomi_samurai:[130, 90, 110, 75, 20], abyss_spider:[130, 100, 95, 115, 50], bone_dragon:[130, 85, 95, 60, 20],
  giant_scorpion:[60, 120, 95, 130, 100], sidewinder:[65, 110, 95, 135, 100], cassowary:[110, 85, 130, 115, 120], wolverine:[130, 95, 110, 60, 115],
  marlin:[105, 40, 20, 130, 110], manta:[95, 30, 135, 110, 105], anteater:[130, 100, 105, 115, 120], musk_ox:[130, 90, 115, 45, 30],
  armadillo:[95, 120, 80, 125, 100], flower_dragon:[135, 45, 95, 120, 85], hermit_crab:[95, 50, 130, 115, 100], venomKing:[130, 60, 105, 120, 90],
  dune_horn:[60, 130, 80, 125, 100], pangolin:[100, 125, 75, 120, 100], stone_lion:[70, 130, 85, 105, 60], plumed_serpent:[110, 40, 125, 130, 90], griffon:[115, 90, 25, 130, 105], basilisk:[110, 95, 105, 130, 25],
};
// 部位の倍率：やわらかい首や翼はよく通り、足先や尻尾は通りにくい
const ZONE = {head:1.05, neck:1.15, body:1, arm:.85, leg:.85, tail:.8, wing:1.1};
const SHELL = .8; // 甲羅や背の鎧が壊れるまでは、胴に属性が通りにくい
const cap = value => Math.round(value*100)/100;
export function elementMeat(id, zone, element, broken = []) {
  const base = (HIDE[id]?.[ELEMENT_KEYS.indexOf(element)] ?? 100)/100;
  return cap(base*(ZONE[zone] || 1)*(zone === 'body' && breakable(id, 'shell') && !broken.includes('shell') ? SHELL : 1));
}

// 小型獣（全身で1つ）。ここにない物は、どの属性もふつう
const MOB_KIND = {
  fur:[[125, 100, 110, 85, 100], 'field_rat wild_boar forest_wolf cave_bat camel meerkat hedgehog tapir civet aardvark echidna okapi kangaroo'],
  bird:[[115, 85, 130, 105, 105], 'toucan albatross'],
  insect:[[130, 95, 100, 125, 95], 'beetle worker_bee cave_spider locust kama_mantis'],
  damp:[[115, 50, 120, 130, 90], 'slime poison_frog leech slug salamander'],
  fungus:[[135, 50, 90, 115, 70], 'spore_mushroom'],
  sea:[[95, 40, 130, 110, 105], 'water_lizard piranha jellyfish crab flying_fish nautilus sea_slug'],
  volt:[[110, 60, 20, 125, 100], 'eel'],
  stone:[[60, 130, 70, 115, 95], 'rock_shell crystal_slime'],
  hot:[[20, 130, 100, 130, 100], 'fire_wyvern magma_beetle molten_beast'],
  desert:[[60, 120, 95, 130, 100], 'scorpion'],
  cold:[[135, 80, 115, 20, 100], 'snow_owl ice_seal snow_fox ice_beetle ice_mantis snow_monkey'],
  dead:[[130, 95, 95, 75, 20], 'skeleton archer wisp cursed_knight shaman'],
};
const mobTable = Object.fromEntries(Object.values(MOB_KIND).flatMap(([row, ids]) => ids.split(' ').map(id => [id, row])));
export const mobElementMeat = (id, element) => (mobTable[id]?.[ELEMENT_KEYS.indexOf(element)] ?? 100)/100;

// 武器の属性ダメージ。軽い技にも少し多めに乗るので、手数の多い武器と相性がよい。base：技そのものの威力
export const elementDamage = (value, base, meat) => value*.16*Math.sqrt(Math.max(0, base))*meat;

// ---------- 獣の攻撃の属性 ----------
// 技の見た目（fx）から決まる。防具の属性耐性（hunt3d.html の skillFx の res）で減らせる
const ATTACK = [[/^(fire|lava)/, 'fire'], [/^(water|splash|tsunami)/, 'water'], [/^thunder/, 'thunder'], [/^ic/, 'ice'], [/^dark/, 'mei']];
export const attackElement = fx => fx && ATTACK.find(([pattern]) => pattern.test(fx))?.[1] || null;
export const bossElements = moves => [...new Set(moves.map(move => attackElement(move.fx)).filter(Boolean))];
const MOB_ATTACK = {fire_wyvern:'fire', magma_beetle:'fire', molten_beast:'fire', water_lizard:'water', jellyfish:'thunder', eel:'thunder', salamander:'water',
  snow_owl:'ice', ice_seal:'ice', snow_fox:'ice', ice_beetle:'ice', snow_monkey:'ice', wisp:'mei', cursed_knight:'mei', shaman:'mei'};
export const mobElement = id => MOB_ATTACK[id] || null;

// ---------- 武器の属性と状態異常 ----------
// 大型獣ごとの [属性, 状態異常]。その獣の体や攻撃に合う物だけにする。両方ある武器は、どちらも7割にする
export const BEAST_POWER = {
  meadow_bull:[null, 'stun'],       // 角の体当たりで目を回す
  boar:[null, 'bleed'],             // 牙でえぐる
  rhino:[null, 'soft'],             // 角で守りをくだく
  wolf:[null, 'bleed'],             // 牙と爪
  stag_beetle:[null, 'soft'],       // 大顎でしめくだく
  forest_rabbit:[null, 'stun'],     // 強い蹴り
  giant_frog:[null, 'poison'], swamp_croc:[null, 'mud'], mushroom:[null, 'sleep'],
  turtle:['water', null], thunderEel:['thunder', 'para'], aquarios:['water', null],
  mole:[null, 'dark'],              // 土をかけて目をつぶす
  centipede:[null, 'poison'], grados:[null, 'soft'],
  volcano_dragon:['fire', null], felgnas:[null, 'burn'], crimson_serpent:['fire', 'poison'],
  ice_ape:['ice', null], frost_wyvern:['ice', null], eternal_beast:[null, 'chill'],
  yomi_samurai:['mei', 'bleed'], abyss_spider:[null, 'para'], bone_dragon:['mei', null],
  giant_scorpion:[null, 'poison'], sidewinder:[null, 'poison'], cassowary:[null, 'bleed'], wolverine:[null, 'soft'],
  marlin:['thunder', 'bleed'], manta:['water', null], anteater:[null, 'bleed'], musk_ox:['mei', 'poison'],
  armadillo:[null, 'soft'], flower_dragon:[null, 'poison'], hermit_crab:[null, 'soft'], venomKing:[null, 'poison'], kama_mantis:[null, 'bleed'], salamander:['water', null],
  dune_horn:[null, 'stun'], pangolin:[null, 'bleed'], stone_lion:[null, 'stun'], plumed_serpent:['water', null], griffon:['thunder', null], basilisk:['mei', 'para'],
  // まだ狩りに出ない獣
  hydra:[null, 'poison'], mireGiant:[null, 'mud'], mud_whale:[null, 'mud'], queen_bee:[null, 'poison'],
  gale_bird:[null, null], rock_lizard:[null, 'bleed'],
  twin_shark:['water', 'bleed'], mola_fish:['water', null], deep_octopus:[null, 'dark'], giantWorm:[null, 'mud'], quake_dragon:[null, 'stun'], scarab:[null, 'soft'],
  crystal_scorpion:[null, 'poison'], giant_bat:[null, 'bleed'], fire_phoenix:['fire', null], fire_griffon:['fire', null],
  ice_bear:['ice', null], ice_unicorn:['ice', null], ice_deer:['ice', null], frost_cat:['ice', 'bleed'],
  black_wolf:['thunder', 'bleed'], headless_knight:['mei', null], ghost_moth:[null, 'sleep'], grave_rat:[null, 'poison'],
};
// 大型獣の物ではない武器
const ITEM_POWER = {wolf_lance:[null, 'bleed'], fang_king:[null, 'bleed'], rabbit_gs:[null, 'stun'], dorc_lance:['ice', null], bw_mola_fish_sword:['water', null], bw_mola_fish_dual:['water', null], bw_mola_fish_lance:['water', null],
  beast_lance:[null, 'bleed'], beast_db:[null, 'bleed'], croc_tachi:[null, 'mud'], mire_lance:[null, 'mud'], frog_lance:[null, 'poison'],
  hachi_bow:[null, 'poison'], ondo_bow:[null, 'stun'], bw_kama_mantis_dual:[null, 'bleed'], bw_armadillo_lance:[null, 'soft'], abyss_sword:[null, 'para']};
// 攻撃力の高い武器ほど、属性も状態異常も強い。気絶は大型獣にたまりにくいので多め、麻痺は控えめ
export function weaponPower(item) {
  const power = ITEM_POWER[item.id] || BEAST_POWER[item.boss]; if (!power) return null;
  const [element, ailment] = power, both = element && ailment ? .7 : 1, attack = item.attack || 0;
  return {element:element ? {k:element, v:Math.round((7+attack*.16)*both)} : null,
    status:ailment ? {k:ailment, n:Math.round((9+attack*.12)*both*({stun:2, para:.85}[ailment] || 1))} : null};
}
