// ===== 骨と動きをファイルに持つ雑魚（ステージ5から先） =====
// img/3d/mobs/<look>/ の mob.json（骨と動き）と <look>.glb（1枚の皮と絵）。形式は大型獣の boss.json と同じ。
// 絵から作り直した時は、この2つのファイルを入れ替えるだけでよい（docs/hunter-3d/REPLACE_MODELS.md）。
// 動き：idle walk wind(構え) strike(攻撃) dash(突進) hit(ひるみ) die(倒れる)、あれば hide(気づくまでの姿)
// 見た目だけで、当たりや強さには関わらない（それは mobs.js）。
import {angleAt} from './boss-rig.js?v=0.130.0';

export function createMobRigs({T, clamp}) {
  const models = new Map(), known = new Set(), rad = Math.PI/180, next = new T.Quaternion(), euler = new T.Euler();

  async function read(look) {
    const at = `./img/3d/mobs/${look}/`, response = await fetch(at+'mob.json?v=0.151.0');
    if (!response.ok) throw new Error('mob.json: '+response.status);
    const project = await response.json(), {GLTFLoader} = await import('./lib/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(at+project.skin+'?v=0.151.0');
    let source; gltf.scene.traverse(o => { if (o.isMesh) source ||= o; });
    const {geometry, material} = source;
    // 絵の色が影で沈みすぎないよう、少しだけ自分の色で明るくする（ボスと同じ）
    material.emissive.setScalar(project.glow ?? .34); material.emissiveMap = material.map; material.map.anisotropy = 4;
    if (project.alpha) { material.transparent = true; material.opacity = project.alpha; }
    const where = {}; for (const p of project.parts) where[p.id] = p.position.map((v, i) => v+(where[p.parent]?.[i] || 0));
    const inverses = project.parts.map(p => new T.Matrix4().makeTranslation(...where[p.id].map(v => -v)));
    return {project, geometry, material, inverses};
  }
  // ほかの作りの雑魚には mob.json が無いので、use（mobs.js の表）で分ける
  const load = looks => Promise.all(looks.filter(look => !known.has(look)).map(async look => {
    known.add(look);
    try { models.set(look, await read(look)); } catch (error) { console.error('雑魚の3Dモデルを読み込めませんでした', look, error); }
  }));

  function build(look) {
    const {project, geometry, material, inverses} = models.get(look), o = new T.Group(), body = new T.Group(), J = {};
    o.add(body);
    for (const p of project.parts) { const bone = J[p.id] = new T.Bone(); bone.position.set(...p.position); (J[p.parent] || body).add(bone); }
    const skeleton = new T.Skeleton(project.parts.map(p => J[p.id]), inverses), skin = new T.SkinnedMesh(geometry, material);
    skin.receiveShadow = true; skin.frustumCulled = false; o.add(skin); skin.bind(skeleton, new T.Matrix4());
    return {o, body, J, look, clips:project.clips, stride:project.stride || 1.2, sink:project.sink || 0, kind:'rig', dispose:() => skeleton.dispose()};
  }

  function pose(m, clip, t, blend) {
    for (const [id, bone] of Object.entries(m.J)) {
      const v = angleAt(clip.tracks[id], t) || [0, 0, 0];
      bone.quaternion.slerp(next.setFromEuler(euler.set(v[0]*rad, v[1]*rad, v[2]*rad, 'YXZ')), blend);
    }
    m.rig.lift = clip.lift ? angleAt(clip.lift, t) : 0;
    if (clip.squash) m.rig.body.scale.set(...angleAt(clip.squash, t)); // スライムなどの伸び縮み [横, 縦, 前後]
  }
  function animate(m, dt) {
    const {clips, stride, body} = m.rig, {state, t, d} = m;
    m.ph += dt*(m.moving ? m.speedNow/stride : 0);
    const loop = (clip, time) => pose(m, clip, ((time%clip.duration)+clip.duration)%clip.duration, Math.min(1, dt*12));
    if (state === 'wind') pose(m, clips.wind, clamp(t/d.wind, 0, 1)*clips.wind.duration, Math.min(1, dt*18));
    else if (state === 'strike') pose(m, clips.strike, Math.min(t, clips.strike.duration), Math.min(1, dt*34));
    else if (state === 'dash') loop(clips.dash, d.fly ? m.idle : m.ph*clips.dash.duration);
    else if (state === 'hit') pose(m, clips.hit, Math.min(t, clips.hit.duration), Math.min(1, dt*30));
    else if (clips.hide && !m.aggro) loop(clips.hide, m.idle);
    else if (d.fly ? m.alt > .15 : m.moving) loop(clips.walk, d.fly ? m.idle : m.ph*clips.walk.duration);
    else loop(clips.idle, m.idle);
    body.position.y = m.alt+(m.rig.lift || 0)+(d.fly ? Math.sin(m.idle*2.1)*.05*Math.min(1, m.alt) : 0);
  }
  function die(m, dt) {
    const {clips, body, sink} = m.rig;
    pose(m, clips.die, Math.min(m.t, clips.die.duration), Math.min(1, dt*20));
    body.position.y = m.alt+(m.rig.lift || 0)-sink*clamp(m.t/.6, 0, 1); // 脚がたたまれた分だけ、体を地面へ下ろす
  }
  return {load, ready:look => models.has(look), build, animate, die};
}
