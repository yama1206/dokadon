// ===== 鍛冶処の見た目：選んだ武器はそのまま、防具は今の装備に重ねて着せて回す =====
import * as T from 'three';
import {armorRecipe, armorSlots} from './progression.js?v=0.129.0';
import {readAppearance} from './lib/jsm/kajutou/appearance.js?v=0.122.0';
import {catalog, newCharacter} from './lib/jsm/kajutou/wardrobe.js?v=0.123.0';
import {loadWeaponModel} from './lib/jsm/kajutou/weapon-models.js?v=0.119.10';

export function forgeView(canvas, note) {
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, .05, 40), stand = new T.Group(); scene.add(stand);
  scene.add(new T.HemisphereLight(0xfff6ed, 0xa89880, 2.1)); const key = new T.DirectionalLight(0xffe9cc, 1.9); key.position.set(2, 4, 5); scene.add(key);
  let serial = 0, hunter = null, size = null, mats = [], spin = 0, drag = null, frame = 0, before = 0, closed = false;
  const drop = r => { r.o.removeFromParent(); r.clothes.dispose(); r.skel.dispose(); };
  function clear() { if (hunter) { drop(hunter); hunter = null; } stand.clear(); for (const m of mats) m.dispose(); mats = []; size = null; }
  function weapon(model, type) {
    const mat = new T.MeshStandardMaterial({map:model.map, roughness:.75, metalness:0}), group = new T.Group(); mats.push(mat);
    const add = (name, x = 0, y = 0) => { const m = new T.Mesh(model.parts[name], mat); m.rotation.y = Math.PI/2; m.position.set(x, y, 0); group.add(m); return m; };
    if (type === 'bow') { for (const name of ['blade', 'string']) if (model.parts[name]) add(name).rotation.set(0, Math.PI/2, Math.PI/2, 'ZXY'); }
    else add('blade');
    if (type === 'dual') add('blade', 0, -.34);
    if (model.parts.saya) add('saya', 0, -.3);
    if (model.parts.shield) add('shield', .3, -.45).rotation.set(0, Math.PI/2, Math.PI/2, 'ZXY');
    const box = new T.Box3().setFromObject(group), tilt = new T.Group(); group.position.sub(box.getCenter(new T.Vector3()));
    tilt.rotation.z = type === 'bow' ? .2 : .5; tilt.add(group); stand.add(tilt); size = box.getSize(new T.Vector3());
  }
  async function show(item, state) {
    const mine = ++serial; note.textContent = '読み込み中…';
    try {
      if (item.slot === 'weapon') {
        const model = await loadWeaponModel(item); if (mine !== serial || closed) return;
        clear(); note.textContent = model ? '' : 'この武器の見た目は、まだありません'; if (model) weapon(model, item.type); spin = 0;
      } else {
        const sets = await catalog(), look = readAppearance(); if (mine !== serial || closed) return;
        const wear = Object.fromEntries(Object.keys(armorSlots).map(slot => [slot, (slot === item.slot ? item : armorRecipe(state.armor[slot], slot))?.modelSet || 'none']));
        const r = newCharacter(sets, look.sex);
        try { await r.clothes.dress(wear, {appearance:look}); } catch (error) { drop(r); throw error; }
        if (mine !== serial || closed) { drop(r); return; }
        for (const j of Object.values(r.J)) j.rotation.set(0, 0, 0);
        for (const [name, angles] of Object.entries(r.clothes.idlePose)) r.J[name]?.rotation.fromArray(angles);
        clear(); hunter = r; stand.add(r.o); note.textContent = ''; spin = .35;
      }
    } catch (error) { if (mine === serial && !closed) { console.warn(error); clear(); note.textContent = '見た目を読み込めませんでした'; } }
  }
  function draw(now) {
    if (closed) return; frame = requestAnimationFrame(draw);
    const w = canvas.clientWidth, h = canvas.clientHeight, dt = Math.min(.05, (now-before)/1000); if (!w || !h || now-before < 30) return; before = now;
    if (!drag) spin += dt*.6;
    if (canvas.width !== Math.floor(w*renderer.getPixelRatio()) || canvas.height !== Math.floor(h*renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix(); }
    stand.rotation.y = spin; const fit = Math.tan(camera.fov*Math.PI/360);
    if (hunter) { const d = Math.max(1, .42/fit/camera.aspect/1.9)*1.02/fit; camera.position.set(0, 1.0, d); camera.lookAt(0, .93, 0); }
    else if (size) { const long = Math.hypot(size.x, size.y)*.5; camera.position.set(0, 0, Math.max(long*.62/fit, long*1.02/fit/camera.aspect)+.35); camera.lookAt(0, 0, 0); }
    renderer.render(scene, camera);
  }
  canvas.addEventListener('pointerdown', e => { drag = {id:e.pointerId, x:e.clientX}; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (drag?.id === e.pointerId) { spin += (e.clientX-drag.x)*.012; drag.x = e.clientX; } });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });
  frame = requestAnimationFrame(draw);
  return {show, dispose() { closed = true; serial++; cancelAnimationFrame(frame); clear(); renderer.dispose(); renderer.forceContextLoss(); }};
}
