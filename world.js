// ===== ステージとモンスターの表（data/world.json と技のひな形 data/move-kits.json）を読む =====
// ステージやモンスターを足す・並べ替える時は、JSON だけを直す（足し方は docs/hunter-3d/ADD_CONTENT.md）。
const read = async file => {
  const response = await fetch(new URL(`./data/${file}?v=0.151.0`, import.meta.url));
  if (!response.ok) throw new Error('ステージの表を読み込めませんでした: '+file);
  return response.json();
};
export const [WORLD, KITS] = await Promise.all([read('world.json'), read('move-kits.json')]);
// 狩場の番号 n は並び順。ほかの表や地図は key（名前）で結ぶので、並べ替えても壊れない
export const STAGES = WORLD.stages.map((stage, i) => ({n:i+1, ...stage}));
// 大きさの分け方：中型は表の medium に書いた物。残りは、1体だけを狩る相手が大型、群れで出る相手が小型
export const sizeOf = id => WORLD.medium.includes(id) ? 'medium' : STAGES.some(stage => stage.bosses.includes(id)) ? 'large' : 'small';
export const SIZES = {large:'大型獣', medium:'中型獣', small:'小型獣'};
