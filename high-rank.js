// ===== 上位（強い個体）：ふつうの依頼とは別のまとまり =====
// 数字は data/high-rank.json だけを直す。base が全員分、each に {"wolf":{"hp":[1.8,2000]}} のように書くと、その獣だけ変わる。
// 依頼のIDは hr_＋獣のID。討伐の記録（cleared）も部屋の受注もこのIDなので、ふつうの依頼とは混ざらない。
import {STAGES} from './world.js?v=0.170.0';
const response = await fetch(new URL('./data/high-rank.json?v=0.170.0', import.meta.url));
if (!response.ok) throw new Error('上位の表を読み込めませんでした');
const TABLE = await response.json();

export const HIGH_NAME = TABLE.name;
export const HIGH_QUESTS = Object.fromEntries(STAGES.flatMap(stage => stage.bosses.filter(boss => !TABLE.except.includes(boss)).map(boss =>
  ['hr_'+boss, {id:'hr_'+boss, stage:stage.n, boss, ...TABLE.base, ...TABLE.each[boss]}])));
export const highQuest = id => typeof id === 'string' && Object.hasOwn(HIGH_QUESTS, id) ? HIGH_QUESTS[id] : null;

// ----- 開放条件 -----
// 上位全体の条件。今はなし。「物語をここまで進めたら」などを足す時は、ここだけを直す
export const highRankOpen = state => true;
// 依頼ごとの条件：ふつうの依頼でその獣を一度狩っている
export const highQuestOpen = (quest, state) => highRankOpen(state) && state.cleared[quest.boss] > 0;

export const highHp = (quest, hp) => Math.round(hp*quest.hp[0]+quest.hp[1]);

// 攻撃を上位の強さにする。怒っている間は、地面を打つ技のあとに「余波」の輪が広がる（転がって抜けられる）
const WAIT = .3, SPREAD = .75, POUND = new Set(['stomp', 'leapSlam', 'capSlam', 'airDive']);
export function hardenPlan(quest, plan, rage) {
  if (!quest) return plan;
  const [times, more] = quest.damage;
  const damage = plan.damage > 0 ? Math.round(plan.damage*times+(plan.kind === 'poison' ? 0 : more)) : plan.damage, {areas, active} = plan;
  if (!rage || !(POUND.has(plan.attackId) || plan.fx === 'quake') || plan.kind !== 'down' || plan.interval || areas.length > 3 || areas.some(area => area.kind !== 'circle')) return {...plan, damage};
  const timed = areas.map(area => ({...area, from:area.from ?? 0, until:area.until ?? active}));
  // 同時に当たる技はその真ん中から、順に当たる技は最後の場所から広がる
  const last = Math.max(...timed.map(area => area.from)), from = timed.filter(area => area.from === last), start = Math.max(...timed.map(area => area.until))+WAIT;
  const mid = key => from.reduce((sum, area) => sum+area[key], 0)/from.length;
  return {...plan, damage, label:plan.label+'と余波', active:start+SPREAD, recovery:Math.max(.3, plan.recovery-(start+SPREAD-active)),
    areas:[...timed, {kind:'ring', after:true, x:mid('x'), z:mid('z'), inner:1.6, radius:9.5, width:.45, from:start, until:start+SPREAD, damage:Math.round(damage*.6)}]};
}

// 見た目：体の色が濃くなり、ふちが赤く光る。怒ると強く光る。戻り値を毎コマ呼ぶ
export function highLook(T, root) {
  const glow = {value:0}, seen = new Set();
  root.traverse(mesh => {
    for (const material of [mesh.material].flat()) {
      if (!material?.emissive || seen.has(material)) continue;
      seen.add(material); material.color.multiply(new T.Color(.62, .5, .54));
      const before = material.onBeforeCompile, key = material.customProgramCacheKey();
      material.onBeforeCompile = function (shader, renderer) {
        before.call(this, shader, renderer); shader.uniforms.highGlow = glow;
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float highGlow;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .13, .05)*highGlow*pow(1.-abs(dot(normalize(normal), normalize(vViewPosition))), 3.2);');
      };
      material.customProgramCacheKey = () => key+'high'; material.needsUpdate = true;
    }
  });
  let time = 0;
  return (dt, {rage, dead}) => {
    time += dt;
    const to = dead ? 0 : rage ? 1.15+.3*Math.sin(time*7) : .55+.1*Math.sin(time*2.2);
    glow.value += (to-glow.value)*Math.min(1, dt*4);
  };
}
