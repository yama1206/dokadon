// ===== ステージとモンスターの表（data/world.json と技のひな形 data/move-kits.json）を読む =====
// ステージやモンスターを足す・並べ替える時は、JSON だけを直す（足し方は docs/hunter-3d/ADD_CONTENT.md）。
const read = async file => {
  const response = await fetch(new URL(`./data/${file}?v=0.130.0`, import.meta.url));
  if (!response.ok) throw new Error('ステージの表を読み込めませんでした: '+file);
  return response.json();
};
export const [WORLD, KITS] = await Promise.all([read('world.json'), read('move-kits.json')]);
// 狩場の番号 n は並び順。ほかの表や地図は key（名前）で結ぶので、並べ替えても壊れない
export const STAGES = WORLD.stages.map((stage, i) => ({n:i+1, ...stage}));
