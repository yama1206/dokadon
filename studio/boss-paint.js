import * as THREE from 'three';
import { GLTFLoader } from '/lib/jsm/loaders/GLTFLoader.js';

export function mountBossPaint({ api }) {
  const $ = id => document.getElementById(id);
  const canvas = $('boss-paint-canvas'), enemy = $('boss-paint-enemy'), part = $('boss-paint-part');
  const mode = $('boss-paint-mode'), status = $('boss-paint-status');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x23282e);
  scene.add(new THREE.HemisphereLight(0xffffff,0xb9b9bf,1.85));
  const light = new THREE.DirectionalLight(0xffffff,1.9);
  light.position.set(4,8,5);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(40,1,.01,100);
  const target = new THREE.Vector3(), ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let azimuth = .72, altitude = .22, distance = 4;
  let rows = [], mesh, model, originalUV, atlas, context, texture, width, height, columns;
  let faces = {}, palette = new Map(), history = [], stroke, busy = false, dirty = false;

  function aim() {
    camera.position.set(Math.sin(azimuth)*Math.cos(altitude),Math.sin(altitude),Math.cos(azimuth)*Math.cos(altitude))
      .multiplyScalar(distance).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  function controls() {
    $('boss-paint-save').disabled = busy || !model || !dirty;
    $('boss-paint-undo').disabled = busy || !history.length;
    enemy.disabled = part.disabled = busy;
  }
  async function task(action) {
    if (busy) return;
    busy = true;
    controls();
    try { await action(); }
    catch (error) { status.textContent = error.message; }
    finally { busy = false; controls(); }
  }
  function dispose() {
    if (!mesh) return;
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    texture?.dispose();
    mesh = null;
  }
  function uvFace(face,color) {
    const uv = mesh.geometry.attributes.uv;
    if (!color) {
      for (let i=0;i<3;i++) uv.setXY(face*3+i, originalUV[(face*3+i)*2], originalUV[(face*3+i)*2+1]);
    } else {
      if (!palette.has(color)) {
        if (palette.size>=256) return false;
        const index = palette.size;
        palette.set(color,index);
        context.fillStyle = color;
        context.fillRect(index%columns*4,height+Math.floor(index/columns)*4,4,4);
        texture.needsUpdate = true;
      }
      const index = palette.get(color);
      const x = (index%columns*4+2)/atlas.width, y = (height+Math.floor(index/columns)*4+2)/atlas.height;
      for (let i=0;i<3;i++) uv.setXY(face*3+i,x,y);
    }
    uv.needsUpdate = true;
    return true;
  }
  async function load(row) {
    status.textContent = 'モデルを読み込んでいます。';
    dispose();
    model = null;
    const gltf = await new GLTFLoader().loadAsync('/trial/img/3d/bosses/' + enemy.value + '/' + row.base);
    const meshes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(item => { if (item.isMesh) meshes.push(item); });
    if (meshes.length!==1 || !meshes[0].material.map || !meshes[0].geometry.attributes.uv) {
      throw new Error('このモデルは直接塗装に対応していません。');
    }
    const source = meshes[0], map = source.material.map;
    const geometry = source.geometry.index ? source.geometry.toNonIndexed() : source.geometry.clone();
    geometry.applyMatrix4(source.matrixWorld);
    width = map.image.width;
    height = map.image.height;
    atlas = document.createElement('canvas');
    atlas.width = Math.max(width,512);
    atlas.height = height+32;
    columns = Math.floor(atlas.width/4);
    context = atlas.getContext('2d');
    context.drawImage(map.image,0,0);
    texture = new THREE.CanvasTexture(atlas);
    texture.flipY = false;
    texture.colorSpace = map.colorSpace;
    const uv = geometry.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*width/atlas.width,uv.getY(i)*height/atlas.height);
    originalUV = uv.array.slice();
    const material = source.material.clone();
    material.map = texture;
    mesh = new THREE.Mesh(geometry,material);
    scene.add(mesh);
    source.geometry.dispose();
    source.material.dispose();
    map.dispose();
    const bounds = new THREE.Box3().setFromObject(mesh);
    bounds.getCenter(target);
    distance = bounds.getSize(new THREE.Vector3()).length()*1.38;
    camera.far = Math.max(100,distance*20);
    camera.updateProjectionMatrix();
    aim();
    palette = new Map();
    faces = {...row.faces};
    for (const [face,color] of Object.entries(faces)) uvFace(+face,color);
    history = [];
    dirty = false;
    model = row;
    status.textContent = row.name + 'を編集中。視点を合わせてから、塗るか消すを選んでください。';
  }
  function fill(select,items,preferred) {
    select.replaceChildren(...items.map(item => new Option(item.name,item.id)));
    if (items.some(item => item.id===preferred)) select.value=preferred;
  }
  function canLeave() { return !dirty || confirm('保存していない塗装を破棄しますか？'); }
  async function selectEnemy() {
    const data = await api('/api/boss-paint/'+enemy.value);
    rows = data.models;
    fill(part,rows);
    await load(rows[0]);
  }
  enemy.onchange = () => {
    if (!canLeave()) { enemy.value = enemy.dataset.loaded; return; }
    enemy.dataset.loaded=enemy.value;
    task(selectEnemy);
  };
  part.onchange = () => {
    if (!canLeave()) { part.value=model.id; return; }
    task(() => load(rows.find(row=>row.id===part.value)));
  };
  $('boss-paint-undo').onclick = () => {
    for (const [index,color] of history.pop()) {
      uvFace(index,color);
      if (color) faces[index]=color;
      else delete faces[index];
    }
    dirty=true;
    controls();
  };
  $('boss-paint-save').onclick = () => task(async () => {
    status.textContent = '塗装を保存しています。';
    const result = await api('/api/boss-paint',{enemy:enemy.value,part:model.id,current:model.current,faces});
    model = result.models.find(row=>row.id===model.id);
    rows = result.models;
    dirty = false;
    const link = $('boss-paint-trial');
    link.href = '/trial/hunt3d.html?enemy='+encodeURIComponent(enemy.value);
    link.hidden = false;
    status.textContent = '塗装を保存し、3D試作に反映しました。';
  });
  function paintAt(x,y) {
    const rect = canvas.getBoundingClientRect();
    const radius = +$('boss-paint-size').value/2;
    const color = mode.value==='erase' ? null : $('boss-paint-color').value;
    const tool = [-1,-.5,0,.5,1];
    for (const dy of tool) for (const dx of tool) {
      if (dx*dx+dy*dy>1) continue;
      pointer.set((x+dx*radius-rect.left)/rect.width*2-1,1-(y+dy*radius-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);
      const hit = ray.intersectObject(mesh,false)[0];
      if (!hit) continue;
      const index = hit.faceIndex, previous = faces[index] || null;
      if (previous===color || !uvFace(index,color)) continue;
      if (!stroke.faces.has(index)) stroke.faces.set(index,previous);
      if (color) faces[index]=color;
      else delete faces[index];
    }
  }
  canvas.onpointerdown = event => {
    if (!mesh || busy || stroke) return;
    if (mode.value==='sample') {
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);
      const hit = ray.intersectObject(mesh,false)[0];
      if (hit?.uv) {
        const x = THREE.MathUtils.clamp(Math.floor(hit.uv.x*atlas.width),0,atlas.width-1);
        const y = THREE.MathUtils.clamp(Math.floor(hit.uv.y*atlas.height),0,atlas.height-1);
        const pixel = context.getImageData(x,y,1,1).data;
        $('boss-paint-color').value = '#' + Array.from(pixel.slice(0,3),channel=>channel.toString(16).padStart(2,'0')).join('');
        mode.value='paint';
        status.textContent = '色を拾いました。';
      }
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    stroke = {id:event.pointerId,x:event.clientX,y:event.clientY,faces:new Map(),
      rotate:mode.value==='orbit'||event.button===2};
    if (!stroke.rotate) paintAt(stroke.x,stroke.y);
  };
  canvas.onpointermove = event => {
    if (stroke?.id!==event.pointerId) return;
    const dx=event.clientX-stroke.x, dy=event.clientY-stroke.y;
    if (stroke.rotate) {
      azimuth-=dx*.009;
      altitude=THREE.MathUtils.clamp(altitude+dy*.009,-1.45,1.45);
      aim();
    } else {
      const count=Math.max(1,Math.ceil(Math.hypot(dx,dy)/8));
      for(let i=1;i<=count;i++) paintAt(stroke.x+dx*i/count,stroke.y+dy*i/count);
    }
    stroke.x=event.clientX;
    stroke.y=event.clientY;
  };
  canvas.onlostpointercapture = event => {
    if (stroke?.id!==event.pointerId) return;
    if (stroke.faces.size) {
      history.push(stroke.faces);
      dirty=true;
      status.textContent='未保存の塗装があります。';
      controls();
    }
    stroke=null;
  };
  canvas.oncontextmenu = event => event.preventDefault();
  function zoom(factor) { distance*=factor; aim(); }
  canvas.addEventListener('wheel',event=>{event.preventDefault(); zoom(Math.exp(event.deltaY*.001));},{passive:false});
  $('boss-paint-in').onclick = () => zoom(.8);
  $('boss-paint-out').onclick = () => zoom(1.25);
  renderer.setAnimationLoop(() => {
    if (canvas.closest('[hidden]') || !$('boss-paint').open || document.hidden) return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w||!h) return;
    if (camera.aspect!==w/h || renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio())) {
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene,camera);
  });
  return task(async () => {
    const entries = await api('/api/boss-paint');
    fill(enemy,entries.map(row=>({...row,id:row.enemy})),'rhino');
    if (!enemy.value) { status.textContent='登録済みのボスがありません。'; return; }
    enemy.dataset.loaded=enemy.value;
    await selectEnemy();
  });
}
