// ===== ステージ1「草原」の木と絵（field-meadow.js が使う） =====
// 遠景は img/3d/stages/meadow/far.webp を置き換えるだけで替わる（左右の端が合わない絵は読み込み時に混ぜる）。
import {cards, step, tubes} from './stage-kit.js?v=0.103.0';

export const DIR = './img/3d/stages/meadow/';
// 画像と、読めない時の色
export const PICTURES = {grass:[DIR+'grass.webp', 0x64963c], dirt:[DIR+'dirt.webp', 0x9c7a4c], cliff:[DIR+'cliff.webp', 0x77756a], stone:[DIR+'stone.webp', 0x8b877a], bark:[DIR+'bark.webp', 0x77634c]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
export const CROWN = [0, 0, 1.465], BUSH = [1, 0, 1.093], FIR = [0, 1, 0.92], OAK = [1, 1, 1.187];

export function broadTree(T, random) { // 広葉樹：枝ごとに葉の茂みを付ける
  const set = cards(T), wood = [{root:true, sides:9, points:[[0,0,0,.9],[0,.4,0,.56],[.06,1.4,0,.43],[.16,2.9,.05,.38],[.1,4.6,.1,.3],[0,6.6,.1,.12]]}];
  const heart = [0, 5.6, 0], light = (x, y, z) => .72+.5*step(3, 8.6, y)*step(0, 3.6, Math.hypot(x, (y-5.8)*.9, z))+.1;
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    // 外を向く板と、少しずらした板を組み合わせる
    const a = Math.atan2(z, x)+(i ? (i%2 ? 1 : -1)*(.75+random()*.4) : random()*.4-.2), tilt = (y-5.6)*.09+random()*.2-.1, flip = random() < .5 ? -1 : 1, h = size/CROWN[2];
    const out = [Math.cos(a), 0, Math.sin(a)], up = [-out[0]*Math.sin(tilt)*h, Math.cos(tilt)*h, -out[2]*Math.sin(tilt)*h];
    set.add(CROWN, [x-up[0]*.5+out[0]*.25, y-up[1]*.5, z-up[2]*.5+out[2]*.25], [-out[2]*size*flip, 0, out[0]*size*flip], up, heart, light);
  } };
  for (let i = 0; i < 6; i++) { // 下の大きな枝
    const a = i*1.047+random()*.4, far = 2.5+random()*.8, y = 4.5+random()*.9, c = Math.cos(a), s = Math.sin(a);
    wood.push({sides:5, points:[[.1,2.9+i*.22,.05,.26],[c*far*.5,3.9+i*.15,s*far*.5,.17],[c*far,y+.3,s*far,.05]]});
    clump(c*far, y, s*far, 3.5+random()*.9, 3);
  }
  for (let i = 0; i < 5; i++) { const a = i*1.257+.5+random()*.4, far = 1.5+random()*.5; clump(Math.cos(a)*far, 6.5+random()*.6, Math.sin(a)*far, 3.4+random()*.7, 3); }
  clump(.1, 7.6, .1, 3.4, 4); clump(0, 5.4, 0, 4.4, 3);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
export function firTree(T, random) { // 針葉樹：枝を段ごとに、外へ向けて広げる
  const set = cards(T), heart = [0, 3, 0], light = (x, y, z) => .7+.4*step(0, 1, Math.hypot(x, z)/Math.max(.6, (9.6-y)*.36))+.15*step(1, 9, y);
  for (let k = 0; k < 8; k++) {
    const y = 1.7+k*.96, reach = 2.5*(1-k/9), n = k < 5 ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i+k*.5)/n*Math.PI*2+random()*.25, c = Math.cos(a), s = Math.sin(a), w = reach*1.15, roll = (random()-.5)*.5;
      set.add(FIR, [0, y+.9, 0], [-s*w, roll*w, c*w], [c*reach, -reach*(.5+random()*.2), s*reach], heart, light);
    }
  }
  for (let i = 0; i < 3; i++) { const a = i/3*Math.PI; set.add(FIR, [0, .9, 0], [Math.cos(a)*5.8, 0, Math.sin(a)*5.8], [0, 9.4, 0], heart, light); }
  return {leaf:set.done(), trunk:tubes(T, [{root:true, sides:8, points:[[0,0,0,.6],[0,.4,0,.4],[0,2,0,.32],[0,9,0,.05]]}])};
}
