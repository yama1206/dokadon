// モンハン（ワイルズ）風のボタン割り当てと、武器ごとの技のつながり。
// ボタン：tri=△（左クリック）、cir=○（右クリック）、both=△+○、r2=R2（R キー）。
// 各技：dur 長さ(秒)、hit 当たりの時間 or hits 複数ヒット、dmg 威力(1=武器の基本)、
// win この時間から次の技を受け付け、cancel 回避で中断できる時間、next ボタン→次の技、
// blunt 武器の種類にかかわらず打撃になる、body 刃でなく体の前（reach の長さ）で当てる、
// hold ためるボタンと止める時間、motion 動きの名前（img/3d/hunter/motions）。武器が正面を通る時刻は動きのファイルに入っていて、
// 当たる時間の真ん中に合う。lead 当たりの真ん中までの短くても必要な秒（足りない時は、技の時間を全部同じ割合で伸ばす）。

const sets = {
  // 大剣：△ため斬り→強ため斬り→真ため斬り（ため斬りは真上から真下へ振り下ろす手付けの動き）、○なぎ払い、△+○ タックル、R2 ガード
  greatsword: {
    r2: 'guard',
    start: { tri: 'ch1', cir: 'wide', both: 'tackle' },
    moves: {
      ch1: { style: 'charge', motion: 'great-chop', dur: 1.35, hold: { btn: 'tri', at: .46 }, hit: [.49, .6], win: .62, cancel: .85,
        move: [[.42, .6, .8]], dmgs: [100, 145, 195, 260], next: { tri: 'ch2', cir: 'tackle', both: 'tackle' } },
      wide: { style: 'side', motion: 'great-side', lead: .452, blunt: true, dur: 1.25, hit: [.39, .56], win: .6, cancel: .75, move: [[.34, .56, .6]], dmgs: [95],
        next: { tri: 'ch1', cir: 'tackle', both: 'tackle' } },
      tackle: { style: 'tackle', motion: 'great-tackle', blunt: true, dur: .75, hit: [.2, .38], win: .42, cancel: .5, move: [[.04, .36, 1.7]], dmgs: [45],
        armor: true, body: true, reach: 1, next: { tri: 'ch2', cir: 'wide' } },
      ch2: { style: 'charge', motion: 'great-chop2', dur: 1.45, hold: { btn: 'tri', at: .5 }, hit: [.53, .7], win: .74, cancel: .95,
        move: [[.45, .65, .7]], dmgs: [110, 165, 220, 300], next: { tri: 'ch3', cir: 'tackle', both: 'tackle' } },
      ch3: { style: 'charge', motion: 'great-finish', dur: 1.7, hold: { btn: 'tri', at: .6 }, hits: [[.62, .72], [.8, .95]], win: 1.2, cancel: 1.1,
        move: [[.55, .9, .9]], dmgs: [130, 200, 270, 380], next: { tri: 'ch1', cir: 'wide' } },
    },
  },
  // 太刀：△縦斬り→突き→斬り上げ、○突き、△+○ 見切り斬り（後ろへ下がりながら）、R2 気刃斬り1→2→3
  tachi: {
    start: { tri: 'v', cir: 'th', both: 'fade', r2: 's1' },
    moves: {
      v: { style: 'over', motion: 'tachi-down', lead: .287, dur: .8, hit: [.3, .42], win: .45, cancel: .5, dmg: 1, next: { tri: 'th', cir: 'th', both: 'fade', r2: 's1' } },
      th: { style: 'thrust', motion: 'tachi-thrust', lead: .45, dur: .7, hit: [.22, .34], win: .36, cancel: .42, dmg: .8, move: [[.1, .3, .5]], next: { tri: 'rise', cir: 'rise', both: 'fade', r2: 's1' } },
      rise: { style: 'upper', motion: 'tachi-rise', lead: .357, dur: .8, hit: [.28, .42], win: .45, cancel: .5, dmg: .95, next: { tri: 'v', cir: 'th', both: 'fade', r2: 's1' } },
      fade: { style: 'fade', motion: 'tachi-back', lead: .45, dur: .9, hit: [.22, .42], win: .5, cancel: .55, dmg: 1, move: [[.05, .5, -2.4]], next: { tri: 'v', cir: 'th', r2: 's1' } },
      s1: { style: 'over', motion: 'tachi-kesa', lead: .287, dur: .8, hit: [.3, .42], win: .45, cancel: .5, dmg: 1.15, glow: true, next: { r2: 's2', tri: 'v', both: 'fade' } },
      s2: { style: 'side', motion: 'tachi-cross', lead: .45, dur: .85, hits: [[.28, .36], [.42, .5]], win: .52, cancel: .55, dmg: .75, glow: true, next: { r2: 's3', tri: 'v', both: 'fade' } },
      s3: { style: 'spin', motion: 'tachi-spin', lead: .357, dur: 1.2, hit: [.4, .62], win: .8, cancel: .75, dmg: 1.7, glow: true, move: [[.2, .5, .8]], next: { tri: 'v', cir: 'th', both: 'fade', r2: 's1' } },
    },
  },
  // 片手剣：△斬り下ろし→横斬り→剣盾コンボ、○突進斬り→斬り返し、△+○ シールドバッシュ、R2 ガード
  sword: {
    r2: 'guard',
    start: { tri: 'chop', cir: 'lat', both: 'bash' },
    moves: {
      chop: { style: 'over', motion: 'sword-chop', lead: .32, dur: .55, hit: [.2, .3], win: .3, cancel: .34, dmg: .9, next: { tri: 'hz', cir: 'lat', both: 'bash' } },
      hz: { style: 'side', motion: 'sword-side', lead: .32, dur: .55, hit: [.2, .3], win: .3, cancel: .34, dmg: .9, next: { tri: 'fin', cir: 'lat', both: 'bash' } },
      fin: { style: 'over', motion: 'sword-finish', lead: .32, dur: .75, hits: [[.24, .32], [.4, .48]], win: .5, cancel: .45, dmg: .8, next: { tri: 'chop', cir: 'lat', both: 'bash' } },
      lat: { style: 'side', motion: 'sword-rush', lead: .32, dur: .65, hit: [.25, .36], win: .38, cancel: .4, dmg: 1, move: [[.08, .32, 1.1]], next: { tri: 'chop', cir: 'ret', both: 'bash' } },
      ret: { style: 'side', motion: 'sword-return', lead: .32, dur: .6, hit: [.22, .33], win: .35, cancel: .38, dmg: 1, next: { tri: 'chop', cir: 'lat', both: 'bash' } },
      bash: { style: 'bash', motion: 'shield-bash', blunt: true, dur: .7, hit: [.25, .38], win: .42, cancel: .45, dmg: .7, stun: 40, move: [[.1, .3, .6]], next: { tri: 'fin', cir: 'lat' } },
    },
  },
  // 双剣：△二連斬り→斬り返し→回転斬り、○突進連斬、R2 鬼人化（もう一度で解除）、鬼人化中の△+○ 乱舞
  dual: {
    r2: 'demon',
    start: { tri: 'd1', cir: 'lunge', both: 'dance' },
    moves: {
      d1: { style: 'side', motion: 'dual-open', lead: .28, dur: .48, hits: [[.14, .2], [.24, .3]], win: .3, cancel: .3, dmg: .7, next: { tri: 'd2', cir: 'lunge', both: 'dance' } },
      d2: { style: 'side', motion: 'dual-close', lead: .28, dur: .48, hits: [[.14, .2], [.24, .3]], win: .3, cancel: .3, dmg: .7, next: { tri: 'd3', cir: 'lunge', both: 'dance' } },
      d3: { style: 'spin', motion: 'dual-spin', lead: .2, dur: .62, hits: [[.16, .24], [.28, .36], [.4, .48]], win: .45, cancel: .42, dmg: .65, next: { tri: 'd1', cir: 'lunge', both: 'dance' } },
      lunge: { style: 'thrust', motion: 'dual-rush', lead: .28, dur: .55, hits: [[.18, .25], [.3, .37]], win: .38, cancel: .38, dmg: .75, move: [[.05, .3, 1.8]], next: { tri: 'd2', cir: 'd3', both: 'dance' } },
      dance: { style: 'spin', motion: 'dual-dance', lead: .28, dur: 1.6, hits: [[.2, .28], [.4, .48], [.6, .68], [.8, .88], [1.02, 1.1], [1.24, 1.34]], win: 1.36, cancel: 1.36,
        dmg: .55, demonOnly: true, next: { tri: 'd1', cir: 'lunge' } },
      demon: { style: 'pose', motion: 'dual-demon', dur: .55, next: {} },
    },
  },
  // ハンマー：△縦振り1→2→かち上げ、○横殴り、R2 長押しで溜め→離して溜め攻撃
  hammer: {
    start: { tri: 'h1', cir: 'side', r2: 'charge' },
    moves: {
      h1: { style: 'over', motion: 'hammer-chop', lead: .6, dur: .8, hit: [.36, .48], win: .5, cancel: .55, dmg: 1, next: { tri: 'h2', cir: 'side', r2: 'charge' } },
      h2: { style: 'over', motion: 'hammer-chop2', lead: .6, dur: .8, hit: [.34, .46], win: .5, cancel: .55, dmg: 1, next: { tri: 'h3', cir: 'side', r2: 'charge' } },
      h3: { style: 'upper', motion: 'hammer-rise', lead: .461, dur: 1.1, hit: [.45, .6], win: .7, cancel: .72, dmg: 1.6, next: { tri: 'h1', cir: 'side', r2: 'charge' } },
      side: { style: 'side', motion: 'hammer-side', lead: .6, dur: .7, hit: [.28, .4], win: .44, cancel: .48, dmg: .9, next: { tri: 'h2', cir: 'h1', r2: 'charge' } },
      charge: { style: 'upper', motion: 'hammer-rise', lead: .461, dur: 1, hold: { btn: 'r2', at: .14, motion: 'hammer-charge' }, hit: [.42, .56], win: .6, cancel: .65,
        dmg: 1, next: { tri: 'h2', cir: 'side', r2: 'charge' } },
    },
  },
  // ランス（槍）：△中段突き×3、○上段突き×3、△+○ なぎ払い、R2 ガード、ガード中に△ カウンター突き、抜刀中の×はステップ
  lance: {
    r2: 'guard', hop: true,
    start: { tri: 'm1', cir: 'u1', both: 'sweep' },
    guardStart: { tri: 'counter' },
    moves: {
      m1: { style: 'thrust', motion: 'lance-mid', lead: .42, dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, move: [[.1, .3, .25]], next: { tri: 'm2', cir: 'u2', both: 'sweep' } },
      m2: { style: 'thrust', motion: 'lance-mid', lead: .42, dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, move: [[.1, .3, .25]], next: { tri: 'm3', cir: 'u3', both: 'sweep' } },
      m3: { style: 'thrust', motion: 'lance-deep', lead: .42, dur: .7, hit: [.26, .38], win: .42, cancel: .4, dmg: 1.15, move: [[.1, .34, .35]], next: { tri: 'm1', cir: 'u1', both: 'sweep' } },
      u1: { style: 'thrust', motion: 'lance-high', lead: .42, dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, high: true, next: { tri: 'm2', cir: 'u2', both: 'sweep' } },
      u2: { style: 'thrust', motion: 'lance-high', lead: .42, dur: .55, hit: [.22, .32], win: .34, cancel: .32, dmg: .9, high: true, next: { tri: 'm3', cir: 'u3', both: 'sweep' } },
      u3: { style: 'thrust', motion: 'lance-high', lead: .42, dur: .7, hit: [.26, .38], win: .42, cancel: .4, dmg: 1.15, high: true, next: { tri: 'm1', cir: 'u1', both: 'sweep' } },
      sweep: { style: 'side', motion: 'lance-sweep', lead: .42, blunt: true, dur: .8, hit: [.3, .45], win: .5, cancel: .5, dmg: .8, arc: 4, next: { tri: 'm1', cir: 'u1' } },
      counter: { style: 'thrust', motion: 'lance-deep', lead: .42, dur: 1, guardFrames: [0, .45], hit: [.55, .68], win: .72, cancel: .75, dmg: 1.4, move: [[.5, .65, .4]],
        next: { tri: 'm2', cir: 'u2' } },
    },
  },
  // 弓：△・○・R2 はどれも同じ射撃（押すとすぐ射る、長押しで引いたまま溜め、歩ける）、L2 で狙う、△+○ 竜の一矢（貫通）、回避で溜め段階が1つ上がる
  bow: {
    aim: true,
    start: { r2: 'shot', tri: 'shot', cir: 'shot', both: 'power' },
    moves: {
      shot: { style: 'shot', motion: 'bow-shoot', lead: .278, dur: .55, walk: true, hold: { btn: 'atk', at: .2 }, hit: [.26, .32], win: .32, cancel: .28,
        dmg: 1, next: { r2: 'shot', tri: 'shot', cir: 'shot', both: 'power' } },
      power: { style: 'shot', motion: 'bow-shoot', lead: .5, dur: 1.25, hit: [.72, .78], win: 1, cancel: .9, dmg: 2.4, pierce: true, move: [[.75, .95, -.6]],
        next: { r2: 'shot', tri: 'shot', cir: 'shot' } },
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
  bow: ['射る（長押しで溜め）', '射る（長押しで溜め）', '竜の一矢'],
})[type] || ['攻撃', '攻撃', ''];

// 画面下の操作説明。name(操作) は、今の割り当てでのボタンやキーの名前（controls.js）
export function controlHelp(type, device, name) {
  const set = weaponMoves(type), [a, b, c] = moveNames(type), n = name;
  if (device === 'touch') return `左下のスティックで移動　画面をなぞってカメラ　攻撃は${a}${['greatsword', 'bow'].includes(type) ? '' : '（続けて押すとつながる）'}　回復や罠は納刀してから　倒れた仲間のそばで「助ける」　攻撃が当たる直前によけると5秒間、攻撃力アップ${set.r2 === 'guard' ? '　金色の攻撃は、当たる直前にガードすると押し返せる' : ''}`;
  const r2 = { guard: 'ガード', demon: '鬼人化' }[set.r2] ||
    { tachi: '気刃斬り', hammer: '長押しで溜め' }[type] || '';
  return (a === b ? `${n('tri')}・${n('cir')} ${a}` : `${n('tri')} ${a}　${n('cir')} ${b}`) +
    (c ? `　${n('tri')}＋${n('cir')} ${type === 'dual' ? '鬼人化中に乱舞' : c}` : '') + (r2 ? `　${n('r2')} ${r2}${set.r2 === 'guard' ? '（当たる直前なら傷つかず、金色の攻撃は押し返す）' : ''}` : '') +
    `　${n('aim')} ${set.aim ? '狙う' : '集中'}　${n('roll')} 回避${set.hop ? '（抜刀中はステップ）' : ''}（当たる直前なら5秒間、攻撃力アップ）　${n('item')} 納刀・道具・仲間を助ける　${n('next')} 道具を替える　${n('dash')} 走る（納刀中）　${n('lock')} 大型獣を見る` +
    (device === 'pad' ? '' : '　（クリックでマウス操作）');
}
