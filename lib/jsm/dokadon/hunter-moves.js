// モンハン（ワイルズ）風のボタン割り当てと、武器ごとの技のつながり。
// ボタン：tri=△（左クリック）、cir=○（右クリック）、both=△+○、r2=R2（R キー）。
// 各技：dur 長さ(秒)、hit 当たりの時間 or hits 複数ヒット、dmg 威力(1=武器の基本)、
// win この時間から次の技を受け付け、cancel 回避で中断できる時間、next ボタン→次の技、
// hold ためるボタンと止める時間、motion [モーション名, 開始, 当たり, 終了]（もんだんモーション）。

const GS = 'greatsword-slash', DUAL = 'dual-combo', HAM = 'hammer-combo', SNS = 'sword-slash';
const LANCE = 'spear-torch-stab', BOW = 'bow-shoot';
const gs = [[GS, .4, .73, 1.15], [GS, 1.15, 1.67, 2.12], [GS, 2.12, 2.53, 3.53]];
const dual = [[DUAL, 0, 1.07, 1.35], [DUAL, 1.35, 1.73, 2.37], [DUAL, 2.37, 2.6, 3.63]];
const ham = [[HAM, 0, 1.77, 2.23], [HAM, 2.23, 3.07, 3.5], [HAM, 3.5, 4.03, 5.43]];
const sns = [SNS, 0, .57, 1.5];
const stab = [LANCE, .45, 1.1, 1.75];

const sets = {
  // 大剣：△ため斬り→強ため斬り→真ため斬り（ため斬りは真上から真下へ振り下ろす手付けの動き）、○なぎ払い、△+○ タックル、R2 ガード
  greatsword: {
    r2: 'guard',
    start: { tri: 'ch1', cir: 'wide', both: 'tackle' },
    moves: {
      ch1: { style: 'charge', dur: 1.35, hold: { btn: 'tri', at: .46 }, hit: [.49, .6], win: .62, cancel: .85,
        move: [[.42, .6, .8]], dmgs: [100, 145, 195, 260], next: { tri: 'ch2', cir: 'tackle', both: 'tackle' } },
      wide: { style: 'side', dur: 1.25, hit: [.39, .56], win: .6, cancel: .75, move: [[.34, .56, .6]], dmgs: [95],
        motion: gs[1], next: { tri: 'ch1', cir: 'tackle', both: 'tackle' } },
      tackle: { style: 'tackle', dur: .75, hit: [.2, .38], win: .42, cancel: .5, move: [[.04, .36, 1.7]], dmgs: [45],
        armor: true, next: { tri: 'ch2', cir: 'wide' } },
      ch2: { style: 'charge', dur: 1.45, hold: { btn: 'tri', at: .5 }, hit: [.53, .7], win: .74, cancel: .95,
        move: [[.45, .65, .7]], dmgs: [110, 165, 220, 300], next: { tri: 'ch3', cir: 'tackle', both: 'tackle' } },
      ch3: { style: 'charge', dur: 1.7, hold: { btn: 'tri', at: .6 }, hits: [[.62, .72], [.8, .95]], win: 1.2, cancel: 1.1,
        move: [[.55, .9, .9]], dmgs: [130, 200, 270, 380], next: { tri: 'ch1', cir: 'wide' } },
    },
  },
  // 太刀：△縦斬り→突き→斬り上げ、○突き、△+○ 見切り斬り（後ろへ下がりながら）、R2 気刃斬り1→2→3
  tachi: {
    start: { tri: 'v', cir: 'th', both: 'fade', r2: 's1' },
    moves: {
      v: { style: 'over', dur: .8, hit: [.3, .42], win: .45, cancel: .5, dmg: 1, motion: gs[0], next: { tri: 'th', cir: 'th', both: 'fade', r2: 's1' } },
      th: { style: 'thrust', dur: .7, hit: [.22, .34], win: .36, cancel: .42, dmg: .8, move: [[.1, .3, .5]], motion: gs[1], next: { tri: 'rise', cir: 'rise', both: 'fade', r2: 's1' } },
      rise: { style: 'upper', dur: .8, hit: [.28, .42], win: .45, cancel: .5, dmg: .95, motion: gs[2], next: { tri: 'v', cir: 'th', both: 'fade', r2: 's1' } },
      fade: { style: 'fade', dur: .9, hit: [.22, .42], win: .5, cancel: .55, dmg: 1, move: [[.05, .5, -2.4]], motion: gs[1], next: { tri: 'v', cir: 'th', r2: 's1' } },
      s1: { style: 'over', dur: .8, hit: [.3, .42], win: .45, cancel: .5, dmg: 1.15, glow: true, motion: gs[0], next: { r2: 's2', tri: 'v', both: 'fade' } },
      s2: { style: 'side', dur: .85, hits: [[.28, .36], [.42, .5]], win: .52, cancel: .55, dmg: .75, glow: true, motion: gs[1], next: { r2: 's3', tri: 'v', both: 'fade' } },
      s3: { style: 'spin', dur: 1.2, hit: [.4, .62], win: .8, cancel: .75, dmg: 1.7, glow: true, move: [[.2, .5, .8]], motion: gs[2], next: { tri: 'v', cir: 'th', both: 'fade', r2: 's1' } },
    },
  },
  // 片手剣：△斬り下ろし→横斬り→剣盾コンボ、○突進斬り→斬り返し、△+○ シールドバッシュ、R2 ガード
  sword: {
    r2: 'guard',
    start: { tri: 'chop', cir: 'lat', both: 'bash' },
    moves: {
      chop: { style: 'over', dur: .55, hit: [.2, .3], win: .3, cancel: .34, dmg: .9, motion: sns, next: { tri: 'hz', cir: 'lat', both: 'bash' } },
      hz: { style: 'side', dur: .55, hit: [.2, .3], win: .3, cancel: .34, dmg: .9, motion: sns, next: { tri: 'fin', cir: 'lat', both: 'bash' } },
      fin: { style: 'over', dur: .75, hits: [[.24, .32], [.4, .48]], win: .5, cancel: .45, dmg: .8, motion: sns, next: { tri: 'chop', cir: 'lat', both: 'bash' } },
      lat: { style: 'side', dur: .65, hit: [.25, .36], win: .38, cancel: .4, dmg: 1, move: [[.08, .32, 1.1]], motion: sns, next: { tri: 'chop', cir: 'ret', both: 'bash' } },
      ret: { style: 'side', dur: .6, hit: [.22, .33], win: .35, cancel: .38, dmg: 1, motion: sns, next: { tri: 'chop', cir: 'lat', both: 'bash' } },
      bash: { style: 'bash', dur: .7, hit: [.25, .38], win: .42, cancel: .45, dmg: .7, stun: 40, move: [[.1, .3, .6]], next: { tri: 'fin', cir: 'lat' } },
    },
  },
  // 双剣：△二連斬り→斬り返し→回転斬り、○突進連斬、R2 鬼人化（もう一度で解除）、鬼人化中の△+○ 乱舞
  dual: {
    r2: 'demon',
    start: { tri: 'd1', cir: 'lunge', both: 'dance' },
    moves: {
      d1: { style: 'side', dur: .48, hits: [[.14, .2], [.24, .3]], win: .3, cancel: .3, dmg: .7, motion: dual[0], next: { tri: 'd2', cir: 'lunge', both: 'dance' } },
      d2: { style: 'side', dur: .48, hits: [[.14, .2], [.24, .3]], win: .3, cancel: .3, dmg: .7, motion: dual[1], next: { tri: 'd3', cir: 'lunge', both: 'dance' } },
      d3: { style: 'spin', dur: .62, hits: [[.16, .24], [.28, .36], [.4, .48]], win: .45, cancel: .42, dmg: .65, motion: dual[2], next: { tri: 'd1', cir: 'lunge', both: 'dance' } },
      lunge: { style: 'thrust', dur: .55, hits: [[.18, .25], [.3, .37]], win: .38, cancel: .38, dmg: .75, move: [[.05, .3, 1.8]], motion: dual[0], next: { tri: 'd2', cir: 'd3', both: 'dance' } },
      dance: { style: 'spin', dur: 1.6, hits: [[.2, .28], [.4, .48], [.6, .68], [.8, .88], [1.02, 1.1], [1.24, 1.34]], win: 1.36, cancel: 1.36,
        dmg: .55, demonOnly: true, motion: [DUAL, 0, 1.73, 3.63], next: { tri: 'd1', cir: 'lunge' } },
      demon: { style: 'pose', dur: .55, motion: ['dual-charge', 0, .5, 1.2], next: {} },
    },
  },
  // ハンマー：△縦振り1→2→かち上げ、○横殴り、R2 長押しで溜め→離して溜め攻撃
  hammer: {
    start: { tri: 'h1', cir: 'side', r2: 'charge' },
    moves: {
      h1: { style: 'over', dur: .8, hit: [.36, .48], win: .5, cancel: .55, dmg: 1, motion: ham[0], next: { tri: 'h2', cir: 'side', r2: 'charge' } },
      h2: { style: 'over', dur: .8, hit: [.34, .46], win: .5, cancel: .55, dmg: 1, motion: ham[1], next: { tri: 'h3', cir: 'side', r2: 'charge' } },
      h3: { style: 'upper', dur: 1.1, hit: [.45, .6], win: .7, cancel: .72, dmg: 1.6, motion: ham[2], next: { tri: 'h1', cir: 'side', r2: 'charge' } },
      side: { style: 'side', dur: .7, hit: [.28, .4], win: .44, cancel: .48, dmg: .9, motion: ham[1], next: { tri: 'h2', cir: 'h1', r2: 'charge' } },
      charge: { style: 'upper', dur: 1, hold: { btn: 'r2', at: .14, motion: ['hammer-charge', 0, 1.5] }, hit: [.42, .56], win: .6, cancel: .65,
        dmg: 1, motion: ham[2], next: { tri: 'h2', cir: 'side', r2: 'charge' } },
    },
  },
  // ランス（槍）：△中段突き×3、○上段突き×3、△+○ なぎ払い、R2 ガード、ガード中に△ カウンター突き、抜刀中の×はステップ
  lance: {
    r2: 'guard', hop: true,
    start: { tri: 'm1', cir: 'u1', both: 'sweep' },
    guardStart: { tri: 'counter' },
    moves: {
      m1: { style: 'thrust', dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, move: [[.1, .3, .25]], motion: stab, next: { tri: 'm2', cir: 'u2', both: 'sweep' } },
      m2: { style: 'thrust', dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, move: [[.1, .3, .25]], motion: stab, next: { tri: 'm3', cir: 'u3', both: 'sweep' } },
      m3: { style: 'thrust', dur: .7, hit: [.26, .38], win: .42, cancel: .4, dmg: 1.15, move: [[.1, .34, .35]], motion: stab, next: { tri: 'm1', cir: 'u1', both: 'sweep' } },
      u1: { style: 'thrust', dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, high: true, motion: stab, next: { tri: 'm2', cir: 'u2', both: 'sweep' } },
      u2: { style: 'thrust', dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, high: true, motion: stab, next: { tri: 'm3', cir: 'u3', both: 'sweep' } },
      u3: { style: 'thrust', dur: .7, hit: [.26, .38], win: .42, cancel: .4, dmg: 1.15, high: true, motion: stab, next: { tri: 'm1', cir: 'u1', both: 'sweep' } },
      sweep: { style: 'side', dur: .8, hit: [.3, .45], win: .5, cancel: .5, dmg: .8, arc: 4, motion: stab, next: { tri: 'm1', cir: 'u1' } },
      counter: { style: 'thrust', dur: 1, guardFrames: [0, .45], hit: [.55, .68], win: .72, cancel: .75, dmg: 1.4, move: [[.5, .65, .4]],
        motion: [LANCE, 0, 1.1, 1.8], next: { tri: 'm2', cir: 'u2' } },
    },
  },
  // 弓：L2 で狙う、R2 射撃（長押しで溜め）、△ すばやく射る、○ 竜の一矢（貫通）、回避で溜め段階が1つ上がる
  bow: {
    aim: true,
    start: { r2: 'shot', tri: 'quick', cir: 'power' },
    moves: {
      shot: { style: 'shot', dur: .6, hold: { btn: 'r2', at: .22, motion: [BOW, 1.7, 2.7] }, hit: [.3, .36], win: .36, cancel: .3,
        dmg: 1, motion: [BOW, 3.85, 4.02, 4.6], next: { r2: 'shot', tri: 'quick', cir: 'power' } },
      quick: { style: 'shot', dur: .5, hit: [.24, .3], win: .3, cancel: .26, dmg: .8, motion: [BOW, 3.7, 4.02, 4.5], next: { r2: 'shot', tri: 'quick', cir: 'power' } },
      power: { style: 'shot', dur: 1.25, hit: [.72, .78], win: 1, cancel: .9, dmg: 2.4, pierce: true, move: [[.75, .95, -.6]],
        motion: [BOW, 1.9, 4.02, 4.8], next: { r2: 'shot', tri: 'quick' } },
    },
  },
  // 手裏剣（モンダン）：R2 長押しで連射、△・○ でも投げる
  shuriken: {
    aim: true,
    start: { r2: 'throw', tri: 'throw', cir: 'throw' },
    moves: {
      throw: { style: 'shot', dur: .5, hit: [.2, .26], win: .3, cancel: .26, dmg: 1, repeat: 'r2', next: { r2: 'throw', tri: 'throw', cir: 'throw' } },
    },
  },
};

export function weaponMoves(type) {
  return sets[type] || sets.sword;
}

// 技のよび名：攻撃、もう一つの攻撃、同時押しの技（なければ空）
export const moveNames = type => ({
  greatsword: ['ため斬り（長押し）', 'なぎ払い', 'タックル'], tachi: ['縦斬り', '突き', '見切り斬り'],
  sword: ['斬り下ろし', '突進斬り', '盾で打つ'], dual: ['二連斬り', '突進連斬', '乱舞'],
  hammer: ['縦振り', '横殴り', ''], lance: ['中段突き', '上段突き', 'なぎ払い'],
  bow: ['すばやく射る', '竜の一矢', ''], shuriken: ['投げる', '投げる', ''],
})[type] || ['攻撃', '攻撃', ''];

// 画面下の操作説明。pad は、もんだんと同じ配置。name(番号) は使っているコントローラーでのボタンの名前
export function controlHelp(type, device, name) {
  const set = weaponMoves(type), shield = set.r2 === 'guard', [a, b, c] = moveNames(type);
  const r2 = { guard: 'ガード', demon: '鬼人化' }[set.r2] ||
    { tachi: '気刃斬り', hammer: '長押しで溜め', bow: '射撃（長押しで溜め）', shuriken: '長押しで連射' }[type] || '';
  const both = c && type === 'dual' ? '鬼人化中に乱舞' : c;
  if (device === 'pad') {
    const n = name;
    return `${n(5)} ${a}　${n(2)} ${b}　` + (shield ? `${n(7)} ${c}　${n(6)} ガード` : `${n(7)} ${r2}${c ? `　${n(5)}+${n(2)} ${both}` : ''}　${n(6)} ${set.aim ? '狙う' : 'フォーカス'}`) +
      `　${n(0)} 回避${set.hop ? '（抜刀中はステップ）' : ''}　${n(3)} 納刀　${n(4)} 回復（納刀中）　${n(10)} 走る　${n(11)} ボスに注目　${n(8)} 装備　${n(9)} メニュー`;
  }
  if (device === 'touch') return `左下のスティックで移動　画面をなぞってカメラ　攻撃は${a}${type === 'greatsword' ? '' : '（続けて押すとつながる）'}　回復は納刀してから`;
  return `左クリック ${a}　右クリック ${b}${c ? '　両方 ' + both : ''}　R ${r2}　スペース 回避　E 納刀　V 回復` +
    `　Shift ダッシュ　${set.aim ? 'C・Alt 狙う' : 'C・Alt フォーカス'}　B・Q ボスに注目　（クリックでマウス操作）`;
}
