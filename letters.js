// ===== 手紙（モンハンのお守り） =====
// もんだんと同じ：防御力はなく、防具スキルのポイントが1〜2種、1通ごとにランダムで付く。位（0〜4）が高いほど、強いスキルが多く付く。
// 出やすさとポイントの数字は、もんだんの DATA.letters・rarities・letterDrops・LETTER_BANDS のまま。
// もんだんと違う所：装飾品がまだないので穴は付かない。こちらで効かないスキル（採取強化・道具使用強化）は付かない。
// 1通は「位-スキル-ポイント-スキル-ポイント」の文字で表す（例 2-atk_up-5-evade-3）。セーブには {この文字: 持っている数} で入る。引き継ぎで通る文字だけを使う。

// pts：1つ目のポイント／pts2：2つ目のポイント／two：2つ目が付く確率／pool：付きやすさ／w：位の出やすさ
export const LETTERS = [
  {name:'走り書きの手紙', rank:'コモン', color:'#c8c8c8', w:50, pts:[2,4], pts2:[1,2], two:.35, pool:{evade:2, hp_up:3, status_res:6, item_speed:2, heal_up:2, rescue:1}},
  {name:'旅人の手紙', rank:'アンコモン', color:'#5fd35f', w:28, pts:[3,5], pts2:[1,3], two:.5, pool:{evade:3, hp_up:3, def_up:2, dodge_dist:2, regen:2, minion_hunter:2, item_speed:2, heal_up:2, status_res:2, rescue:2}},
  {name:'騎士の手紙', rank:'レア', color:'#6ab4ff', w:14, pts:[4,6], pts2:[2,4], two:.65, pool:{atk_up:3, def_up:3, dodge_dist:3, dmg_cut:2, flinch_free:2, crit_up:2, hp_up:2, minion_hunter:2, elem_up:2, regen:1, evade:1}},
  {name:'賢者の手紙', rank:'エピック', color:'#cf8bff', w:6, pts:[5,8], pts2:[3,5], two:.85, pool:{crit_up:3, crit_dmg:2, weakness:2, atk_up:3, elem_up:3, dodge_dist:2, dmg_cut:2, boss_hunter:2, rare_up:1, evade:1}},
  {name:'王家の手紙', rank:'レジェンダリー', color:'#ffb030', w:2, pts:[7,10], pts2:[4,7], two:1, pool:{crit_dmg:3, weakness:3, boss_hunter:3, atk_up:3, elem_up:2, dodge_dist:2, rare_up:2, evade:2, dmg_cut:1, rescue:1}},
];
// 持てる数。これを超えたら、いちばん安い物から売る
export const LETTER_MAX = 200;
// 狩場ごとの位の上限：1〜2＝旅人、3〜4＝騎士、5〜6＝賢者、7から先＝王家
export const letterCap = stage => Math.min(4, Math.floor((Math.max(1, stage)-1)/2)+1);
// 手紙くじ（もんだんの手紙ガチャ）。start の狩場が開いたら引ける。10通は9通ぶんの値段
export const LETTER_BANDS = [{start:1, end:3, price:200, min:0, boost:1}, {start:4, end:6, price:400, min:2, boost:1}, {start:7, end:12, price:600, min:2, boost:1.6}];
export const bandPrice = (band, n) => band.price*(n === 10 ? 9 : n);
const LOOT_BOOST = 1.6**.6; // 相手が落とす手紙の、位の上がりやすさ

export function readLetter(code) {
  const m = /^([0-4])-([a-z_]+)-(\d{1,2})(?:-([a-z_]+)-(\d{1,2}))?$/.exec(typeof code === 'string' ? code : ''); if (!m) return null;
  const tier = +m[1], skills = {[m[2]]:+m[3]}, kind = LETTERS[tier];
  if (m[4]) { if (m[4] === m[2]) return null; skills[m[4]] = +m[5]; }
  // 決まった範囲にない物（書きかえたセーブなど）は読まない
  if (Object.keys(skills).some(id => !Object.hasOwn(kind.pool, id)) || +m[3] < kind.pts[0] || +m[3] > kind.pts[1] || m[4] && (+m[5] < kind.pts2[0] || +m[5] > kind.pts2[1])) return null;
  const points = +m[3]+(+m[5] || 0);
  return {code, tier, name:kind.name, rank:kind.rank, color:kind.color, skills, points, price:Math.round((8+(15+points*3)*2)*(1+tier*.6))};
}
const between = ([min, max], random) => min+Math.floor(random()*(max-min+1));
function weighted(rows, random) { // rows：[値, 重み]
  let at = random()*rows.reduce((sum, [, w]) => sum+w, 0);
  for (const [value, w] of rows) if ((at -= w) < 0) return value;
  return rows.at(-1)[0];
}
export const rollTier = (boost, cap, min = 0, random = Math.random) => weighted(LETTERS.map((kind, i) => [i, kind.w*boost**i]).slice(min, cap+1), random);
export function writeLetter(tier, random = Math.random) {
  const kind = LETTERS[tier], pool = Object.entries(kind.pool), first = weighted(pool, random);
  let code = `${tier}-${first}-${between(kind.pts, random)}`;
  if (random() < kind.two) code += `-${weighted(pool.filter(([id]) => id !== first), random)}-${between(kind.pts2, random)}`;
  return code;
}
// 狩りでもらう手紙。hunt：大型獣などの狩猟の達成（依頼の1通と、相手の1通）／high：上位の狩猟（2通。位の上限が1つ上がり、良い手紙が出やすい。もんだんにはないので数字は試し）／quest：何体か倒す依頼の達成（1通）／medium：中型獣を1体倒した時（半々で1通）
export function huntLetters(kind, stage, rare = 0, random = Math.random) {
  const cap = letterCap(stage), write = boost => writeLetter(rollTier(boost, cap, 0, random), random);
  if (kind === 'medium') return random() < .5*(1+rare/100) ? [write(LOOT_BOOST)] : [];
  if (kind === 'high') return [1.5, LOOT_BOOST].map(boost => writeLetter(rollTier(boost*1.6, Math.min(4, cap+1), 0, random), random));
  return kind === 'hunt' ? [write(1.5), write(LOOT_BOOST)] : [write(1.25)];
}
export const drawBand = (band, random = Math.random) => writeLetter(rollTier(band.boost, letterCap(band.end), band.min, random), random);
