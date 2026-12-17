// ===== ステージ3「沼地」の木・きのこ・水の色と絵（field-swamp.js が使う） =====
// 遠景は img/3d/stages/swamp/far.webp を置き換えるだけで替わる（水面にも映る）。石と崖の絵は草原と同じ物を使う。
import {cards, merge, mix, step, tubes} from './stage-kit.js?v=0.100.0';

export const DIR = './img/3d/stages/swamp/', SHARED = './img/3d/stages/meadow/';
// 画像と、読めない時の色
export const PICTURES = {grass:[DIR+'grass.webp', 0x5c6b23], dirt:[DIR+'dirt.webp', 0x4d443d], cliff:[SHARED+'cliff.webp', 0x77756a], stone:[SHARED+'stone.webp', 0x8b877a], bark:[DIR+'bark.webp', 0x4d463c]};
// 木の絵（trees.webp）の置き場所 [列, 上から何段目, 縦横比]
export const LEAVES = [0, 0, 1.153], REED = [1, 0, 1.011], MOSS = [0, 1, .836], MANGROVE = [1, 1, 1.055];

// 泥はぬれて、空の色をうすく返す
export const LOOK = {name:'swamp', grass:'vec3(.86,.8,1.5)', dirt:1.45, dirtSize:.34, wall:'vec3(1.3,1.35,1.)', rock:'vec3(1.25,1.3,1.)', moss:[.35, .68],
  land:`float wet=smoothstep(.62,.95,vSplat.x)*smoothstep(.55,1.25,sin(p.x*.52+p.y*.21)+sin(p.y*.47-p.x*.29+2.)+.8*sin(p.x*.23-p.y*.61+4.)+.45*sin(p.x*1.3+p.y*.9)*sin(p.y*1.1-p.x*.7)-(dot(dirt,vec3(.33))-.2)*2.2);
        vec3 see=normalize(cameraPosition-vSP);float shine=pow(1.-clamp(see.y,0.,1.),2.5);
        base=mix(base,base*.5+vec3(.36,.40,.27)*shine,wet*.9);
        base*=mix(vec3(.86,.9,.9),vec3(1.12,1.1,1.),smoothstep(-.7,.8,sin(p.x*.17+sin(p.y*.13)*1.5)+sin(p.y*.21)));`};

// ---------- 水 ----------
// にごった水。浅い所は底がすけ、うき草がただよう
export const BOG = `
        float f=.16+.72*pow(1.-clamp(-see.y,0.,1.),3.);
        vec3 col=mix(mix(vec3(.13,.12,.055),vec3(.045,.065,.04),smoothstep(0.,1.1,vD)),back,f);
        // うき草のかたまり
        vec2 q=p+vec2(time*.04,time*.03);
        float n=sin(q.x*.31+sin(q.y*.27)*1.8)*sin(q.y*.35+sin(q.x*.22)*1.6)+.3*sin(q.x*1.1+sin(q.y*.9)*1.3)*sin(q.y*1.3+sin(q.x*.7));vec3 leaf=texture2D(weed,q*.3).rgb;
        float float_=smoothstep(.42,.56,n+(dot(leaf,vec3(.33))-.15)*1.1);
        col=mix(col,leaf*vec3(1.25,1.45,1.2),float_*.92);
        float alpha=max(smoothstep(0.,.34,vD)*.95,float_*smoothstep(.02,.1,vD));`;

// ---------- 木と草 ----------
export function mangrove(T, random) { // ねじれた幹、水に立つ弓なりの根、たれた葉と苔
  const set = cards(T), lean = random()*1.6-.8, side = random()*1.6-.8, wood = [], TOP = 12;
  const spine = y => { const t = y/TOP; return [lean*(Math.sin(t*3.2)*.9+t), side*(Math.sin(t*2.6+1)*.8-.67+t)]; };
  const shade = y => { const damp = 1-step(0, 3.2, y); return [mix(1.1, .62, damp), mix(1.05, .74, damp), mix(.95, .5, damp)]; };
  wood.push({sides:9, wrap:2, tall:.16, shade, points:[1.7, 3, 5, 7.5, 10, 12].map((y, i) => { const [x, z] = spine(y); return [x, y, z, [.95, .78, .68, .58, .42, .16][i]]; })});
  const [bx, bz] = spine(2.3);
  for (let i = 0; i < 9; i++) {
    const a = i*.698+random()*.4, far = 2.2+random()*1.5, c = Math.cos(a), s = Math.sin(a), high = 2.1+random()*.9;
    wood.push({sides:5, wrap:1, tall:.2, shade, points:[[bx+c*.35, high+.35, bz+s*.35, .34],[bx+c*far*.5, high*.86, bz+s*far*.5, .27],[c*far*.86, high*.42, s*far*.86, .2],[c*far, -1.6, s*far, .15]]});
  }
  const heart = [lean, 9.5, side], light = (x, y, z) => .5+.55*step(7, 15, y)+.12*step(2, 7, Math.hypot(x, z));
  const clump = (x, y, z, size, turns) => { for (let i = 0; i < turns; i++) {
    const a = Math.atan2(z-side, x-lean)+(i ? (i%2 ? 1 : -1)*(.8+random()*.4) : random()*.4-.2), flip = random() < .5 ? -1 : 1, h = size/LEAVES[2], t = (random()-.5)*.3;
    set.add(LEAVES, [x+Math.cos(a)*t, y-h*.55, z+Math.sin(a)*t], [-Math.sin(a)*size*flip, 0, Math.cos(a)*size*flip], [Math.cos(a)*h*.12, h, Math.sin(a)*h*.12], heart, light);
  } };
  for (let i = 0; i < 6; i++) {
    const a = i*1.047+random()*.6, far = 3.8+random()*2.4, from = 6+i*.7, y = from+2+random()*1.6, c = Math.cos(a), s = Math.sin(a), [x, z] = spine(from);
    wood.push({sides:5, tall:.16, shade:() => .78, points:[[x, from, z, .36],[x+c*far*.45, from+.7+random()*.8, z+s*far*.45, .26],[x+c*far, y, z+s*far, .09]]});
    clump(x+c*far, y+.5, z+s*far, 4.8+random()*1.4, 3);
    const w = 2+random()*1.3, h = Math.min(3+random()*1.7, y-4.6), t = a+.4; // 枝からたれる苔
    set.add(MOSS, [x+c*far*.62, y-.7-h, z+s*far*.62], [-Math.sin(t)*w, 0, Math.cos(t)*w], [0, h, 0], [x, y+4, z], () => .95);
  }
  clump(lean*1.5, 13, side*1.5, 5.6, 4); clump(lean+1.6, 11.6, side-1.2, 5, 2); clump(lean-1.5, 11.8, side+1.3, 5, 2);
  return {leaf:set.done(), trunk:tubes(T, wood)};
}
export function deadTree(T, random) { // 枯れ木：葉のない、曲がった枝
  const list = [{root:true, sides:8, wrap:2, tall:.16, shade:() => [1.25, 1.2, 1.1], points:[[0,-1.6,0,.8],[0,.6,0,.6],[.4,3.2,.2,.44],[.1,5.6,.5,.32],[.8,8,.2,.2],[.6,10,.5,.03]]}];
  for (let i = 0; i < 6; i++) {
    const a = i*2.2+random(), y = 3.4+i*.85, f = 2.4-i*.2+random(), c = Math.cos(a), s = Math.sin(a);
    list.push({sides:5, tall:.16, shade:() => [1.2, 1.15, 1.05], points:[[.3,y,.3,.2],[.3+c*f*.5,y+.5,.3+s*f*.5,.14],[.3+c*f*.8,y+1.5,.3+s*f*.8,.08],[.3+c*f*1.25,y+1.8,.3+s*f*1.25,.015]]});
  }
  return tubes(T, list);
}
export function mushroomGroup(T) { // 大きなきのこ：3本ひと組。かさの点と裏がほのかに光る
  const parts = [], spots = [[0, .98], [.9, .72], [2.2, .78], [3.4, .7], [4.6, .8], [5.6, .68]];
  for (const [x, z, s, lean] of [[0, 0, 1, .06], [1.25, .5, .62, .2], [-.8, 1, .45, -.2]]) {
    const set = (g, high = 0) => g.translate(0, high*s, 0).rotateZ(-lean).translate(x, 0, z);
    parts.push([set(new T.CylinderGeometry(.16*s, .3*s, 2.3*s, 7, 2, true), .95), (px, y) => { const v = .55+.4*step(0, 2*s, y); return [v*.92, v*.9, v*.72]; }]);
    parts.push([set(new T.SphereGeometry(s, 13, 5, 0, 6.2832, 0, 1.62).scale(1, .72, 1), 1.95), (px, y) => { const v = .55+.6*step(1.8*s, 2.6*s, y); return [.5*v, .26*v, .62*v]; }]);
    parts.push([set(new T.CylinderGeometry(.98*s, .2*s, .2*s, 13, 1, true).scale(-1, 1, 1), 1.82), () => [.75, 1.15, .95]]);
    for (const [a, up] of spots) {
      const flat = Math.sqrt(1-up*up);
      parts.push([set(new T.SphereGeometry(.13*s, 5, 3).scale(1, .5, 1).rotateZ(-Math.acos(up)).rotateY(-a).translate(Math.cos(a)*flat*s, up*.72*s, Math.sin(a)*flat*s), 1.95), () => [1, 1.25, 1]]);
    }
  }
  return merge(T, parts);
}
