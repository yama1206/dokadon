// ===== ステージ4「蒼流の水辺」の木・つた・水の色と絵（field-shore.js が使う） =====
// 遠景は img/3d/stages/shore/far.webp を置き換えるだけで替わる（水面にも映る）。石・崖・樹皮の絵は草原と同じ物を使う。
import {cards, mix, step, tubes} from './stage-kit.js?v=0.101.0';

export const DIR = './img/3d/stages/shore/', SHARED = './img/3d/stages/meadow/';
// 画像と、読めない時の色
export const PICTURES = {grass:[DIR+'grass.webp', 0x6fa544], dirt:[DIR+'dirt.webp', 0xd9c5a0], cliff:[SHARED+'cliff.webp', 0x77756a], stone:[SHARED+'stone.webp', 0x8b877a], bark:[SHARED+'bark.webp', 0x77634c]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
export const WILLOW = [0, 0, 1.107], IRIS = [1, 0, 1.089], IVY = [0, 1, 0.843], TREE = [1, 1, 1.058];

// 砂は明るく。水ぎわの砂はぬれて濃くなる
export const LOOK = {name:'shore', grass:'vec3(.92,.94,1.08)', dirt:.98, dirtSize:.3, wall:'vec3(1.9,1.9,1.75)', rock:'vec3(1.9,1.9,1.8)', moss:[.72, .92],
  land:`base*=mix(vec3(1.),vec3(.66,.68,.70),1.-smoothstep(-.2,-.03,vSP.y));
        base*=mix(vec3(.90,.94,.96),vec3(1.08,1.06,1.),smoothstep(-.7,.8,sin(p.x*.16+sin(p.y*.12)*1.5)+sin(p.y*.2)));`};

// すんだ湖の色：浅い所は砂がすける空色、深い所は青。岸の波、光のきらめき、滝つぼの泡
export const LAKE = `
  float f=.05+.75*pow(1.-clamp(-see.y,0.,1.),3.2);
  vec3 col=mix(vec3(.10,.50,.50),vec3(.008,.13,.25),smoothstep(.1,1.9,vD));
  float net=abs(sin(p.x*1.1+sin(p.y*.9+time*.6)*1.5)+sin(p.y*1.3+sin(p.x*.8-time*.5)*1.5));
  col+=vec3(.10,.20,.17)*(1.-smoothstep(0.,.35,net))*(1.-smoothstep(.3,1.5,vD))*calm;
  col=mix(col,back,f);
  float glint=sin(p.x*2.7+p.y*1.1+time*1.7)*sin(p.y*3.1-p.x*1.4-time*1.3)*sin(p.x*.7-p.y*.9+time*.4);
  col+=vec3(.9,.95,1.)*smoothstep(.72,.95,glint)*.55*(1.-smoothstep(30.,120.,dist));
  float wash=sin(vD*21.+time*1.1+sin(p.x*.6+p.y*.4)*1.6),foam=smoothstep(.55,.95,wash)*(1.-smoothstep(.05,.34,vD))*.75;
  for(int i=0;i<3;i++){float q=length(p-falls[i].xy),wide=falls[i].z;
    foam=max(foam,(1.-smoothstep(wide*.45,wide*1.15,q+1.6*sin(p.x*1.9+time*2.)*sin(p.y*1.7-time*1.6)))*.9);
    foam=max(foam,smoothstep(.75,1.,sin(q*1.5-time*3.))*(1.-smoothstep(wide*.8,wide*2.4,q))*.45);}
  col=mix(col,vec3(.90,.97,1.),foam);
  float alpha=max(mix(.28,.97,smoothstep(0.,1.5,vD))*smoothstep(0.,.05,vD),foam);`;

// ---------- 木 ----------
export function willow(T, random) { // 柳：太い幹と、たれ下がる長い枝
  const set = cards(T), lean = random()*1.6-.8, wood = [], bark = y => mix(1.05, .72, step(3, 8, y));
  wood.push({root:true, sides:9, wrap:2, shade:bark, points:[[0,-.5,0,.95],[0,.7,0,.74],[lean*.4,2.4,.1,.6],[lean,4.6,.2,.5],[lean*1.3,7,0,.3],[lean*1.3,9,0,.08]]});
  const heart = [lean, 6, 0], light = (x, y, z) => .55+.5*step(1.5, 9.5, y)+.12*step(1.5, 5, Math.hypot(x, z));
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    const a = Math.atan2(z, x-lean)+(i ? (i%2 ? 1 : -1)*(.8+random()*.4) : random()*.4-.2), flip = random() < .5 ? -1 : 1, h = size/WILLOW[2];
    set.add(WILLOW, [x, y-h*.62, z], [-Math.sin(a)*size*flip, 0, Math.cos(a)*size*flip], [-Math.cos(a)*h*.08, h, -Math.sin(a)*h*.08], heart, light);
  } };
  for (let i = 0; i < 6; i++) {
    const a = i*1.047+random()*.5, far = 2.5+random()*1.1, y = 6.8+random()*1.2, c = Math.cos(a), s = Math.sin(a);
    wood.push({sides:5, shade:() => .75, points:[[lean,4+i*.35,.2,.3],[lean+c*far*.5,5.8,s*far*.5,.2],[lean+c*far,y,s*far,.06]]});
    clump(lean+c*far, y+.3, s*far, 4.4+random()*1.1, 2);
  }
  clump(lean*1.3+.1, 9, .1, 5.4, 4);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
export function ivyCurtain(T) { // 崖にたれるつた（広場を向く2枚）
  const set = cards(T), w = 5, h = w/IVY[2];
  set.add(IVY, [0, -h, 0], [0, 0, w], [0, h, 0], [6, -h*.5, 0], (x, y) => .8+.3*step(-h, 0, y));
  set.add(IVY, [-.35, -h*.75, 1.6], [0, 0, w*.7], [.1, h*.7, 0], [6, -h*.5, 0], () => .95);
  return set.done();
}
