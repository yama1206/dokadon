import * as THREE from 'three';
import { GLTFLoader } from '/lib/jsm/loaders/GLTFLoader.js';
import { loadBossRig, disposeBossRig } from '/boss-rig.js';
import { forms, motions, newPart, skeleton, defaultClips, id, whole } from '/boss-templates.js';

export function mountBossEditor({ api, notice, refreshJobs }) {
  const $ = key => document.getElementById(key);
  const panel = $('boss-editor');
  const directions = { front: '正面', side: '真横（頭を左）', back: '背面', top: '真上（頭を上）' };
  const viewKeys = Object.keys(directions);
  const fields = { position: '位置 XYZ', rotation: '回転 XYZ（度）', size: '大きさ XYZ',
    pivot: '関節中心 XYZ', axis: '回転軸 XYZ', limits: '可動範囲 最小・最大（度）', offset: '関節からのモデル位置 XYZ' };
  const blank = form => ({ id: id(), revision: 0, name: '暴角牛', enemy: 'meadow_bull',
    ground: 0, form, template: false, images: {}, parts: skeleton(form), clips: {} });
  let project = blank('quadruped'), selection = project.parts[0].id, view = 'front', motion = 'idle';
  let rig, renderer, scene, camera, hunter, clock = 0, playing = false, previewVersion = 0, dirty = false;
  let knownJobs = [], activeRequest = false, generationRequest = '', jobsOffline = false, enqueueError;
  project.clips = defaultClips(project);

  function node(tag, text, attributes = {}) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    Object.assign(element, attributes);
    return element;
  }
  function options(select, entries, selected) {
    select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
    select.value = selected;
  }
  function input(label, value, change, type = 'text') {
    const element = node('input', undefined, { type, value });
    if (type === 'number') element.step = 'any';
    if (type === 'checkbox') element.checked = value;
    element.oninput = () => {
      const next = type === 'checkbox' ? element.checked : type === 'number' ? element.valueAsNumber : element.value;
      if (type === 'number' && !Number.isFinite(next)) return;
      change(next);
      changed();
    };
    const field = node('label', label);
    field.append(element);
    return field;
  }
  function button(label, fn) {
    const element = node('button', label, { type: 'button' });
    element.onclick = () => perform(fn);
    return element;
  }
  function selectField(label, entries, selected, change) {
    const field = node('label', label), select = node('select');
    options(select, entries, selected);
    select.onchange = () => { change(select.value); changed(); };
    field.append(select);
    return field;
  }
  function numericGroup(label, values, change) {
    const group = node('fieldset'), items = node('div', undefined, { className: 'boss-vector' });
    group.append(node('legend', label), items);
    values.forEach((value, index) => items.append(input((values.length === 2 ? ['最小','最大'] : ['X','Y','Z'])[index],
      value, next => change(index, next), 'number')));
    return group;
  }
  function changed() {
    dirty = true;
    $('boss-save-state').textContent = '未保存';
  }
  function selectedPart() { return project.parts.find(part => part.id === selection); }
  async function perform(fn) {
    if (activeRequest) return;
    activeRequest = true;
    panel.inert = true;
    $('boss-operation').textContent = '';
    try {
      await fn();
    } catch (error) {
      $('boss-operation').textContent = error.message;
      notice(error.message);
    } finally {
      panel.inert = false;
      activeRequest = false;
    }
  }
  async function save() {
    const revision = await api('/api/boss-projects/save', project);
    project.revision = revision.revision;
    dirty = false;
    $('boss-save-state').textContent = '保存済み';
    await listProjects();
  }
  async function listProjects() {
    const rows = await api('/api/boss-projects');
    const select = $('boss-projects'), previous = select.value;
    select._projects = rows;
    options(select, [['', '保存済みのボス・テンプレート'],
      ...rows.map(row => [row.id, row.name + (row.template ? '（テンプレート）' : '')])],
      rows.some(row => row.id === previous) ? previous : '');
  }
  function templateCopy(source) {
    const copy = structuredClone(source);
    return { ...copy, id: id(), revision: 0, name: source.name, template: false, images: {},
      parts: copy.parts.map(part => ({ ...part, crops: {}, images: {}, job: '', pending: '' })) };
  }
  function render() {
    const availableMotions = [...Object.entries(motions),
      ...[['takeoff','離陸'], ['land','着地']].filter(([key]) => project.clips[key])];
    if (!availableMotions.some(([key]) => key === motion)) motion = 'idle';
    options($('boss-motion'), availableMotions, motion);
    $('boss-name').value = project.name;
    $('boss-enemy').value = project.enemy;
    $('boss-form').value = project.form;
    $('boss-ground').value = project.ground;
    $('boss-save-state').textContent = dirty ? '未保存' : project.revision ? '保存済み' : '新規';
    for (const key of viewKeys) {
      const image = $('boss-source-' + key);
      image.hidden = !project.images[key];
      if (project.images[key]) image.src = '/assets/' + project.images[key] + '.png';
    }
    options($('boss-parts'), [['', 'パーツを選択'], ...project.parts.map(part => [part.id, part.name])], selection);
    const part = selectedPart();
    const editor = $('boss-part-settings');
    editor.hidden = !part;
    if (part) {
      const parentOptions = [['', 'なし'], ...project.parts.filter(candidate => {
        for (let ancestor = candidate; ancestor; ancestor = project.parts.find(item => item.id === ancestor.parent)) {
          if (ancestor.id === part.id) return false;
        }
        return true;
      }).map(candidate => [candidate.id, candidate.name])];
      $('boss-transform').replaceChildren(
        input('パーツ名', part.name, value => { part.name = value; renderJob(); }),
        selectField('親関節', parentOptions, part.parent, value => { part.parent = value; }),
        ...Object.entries(fields).map(([key, label]) => numericGroup(label, part[key], (i, value) => { part[key][i] = value; })),
        input('左右反転', part.mirror, value => { part.mirror = value; }, 'checkbox'),
        input('被弾判定の半径（0で無効）', part.radius, value => { part.radius = value; }, 'number'),
      );
    }
    renderCrop();
    renderJob();
    renderTimeline();
  }

  const marked = new Set();
  function partInputs(part) {
    return viewKeys.map(key => {
      const image = part.images?.[key] || project.images[key];
      const box = part.crops[key];
      const valid = box?.every(value => value >= 0 && value <= 1) &&
        box[2]-box[0] >= .005 && box[3]-box[1] >= .005;
      return { key, state: !image ? '画像なし' : valid ? '準備済み' : '範囲を指定' };
    });
  }
  function canQueue(part) {
    return !part.pending && partInputs(part).every(input => input.state === '準備済み');
  }
  function renderBatch() {
    const holder = $('boss-batch-parts');
    const rows = project.parts.map(part => [part.id, part.name, canQueue(part)]);
    const signature = JSON.stringify(rows);
    if (holder.dataset.rows !== signature) {
      holder.dataset.rows = signature;
      holder.replaceChildren(...rows.map(([key,name,ready]) => {
        const label = node('label', name, {className:'check'});
        const check = node('input', undefined, {type:'checkbox',checked:ready && marked.has(key),disabled:!ready});
        check.onchange = () => {
          if (check.checked) marked.add(key);
          else marked.delete(key);
          renderBatch();
        };
        label.prepend(check);
        return label;
      }));
    }
    $('boss-batch-generate').disabled = !rows.some(([key,,ready]) => ready && marked.has(key));
  }
  const jobLabels = { queued:'待機中', running:'生成中', done:'結果あり', paused:'中断中', failed:'失敗' };
  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }
  function renderJob() {
    const part = selectedPart();
    const jobFor = item => knownJobs.find(job => job.id === item.pending);
    for (const option of $('boss-parts').options) {
      const item = project.parts.find(candidate => candidate.id === option.value);
      if (!item) continue;
      const job = jobFor(item);
      const label = item.pending ? jobLabels[job?.status] || '受付済み' : item.job ? '反映済み' : '未生成';
      setText(option, item.name + '（' + label + '）');
    }
    renderBatch();
    if (!part) return;
    const pending = jobFor(part);
    const isRequest = generationRequest === part.id;
    const inputs = partInputs(part);
    const signature = inputs.map(input => input.state).join('|');
    const list = $('boss-input-status');
    if (list.dataset.state !== signature) {
      list.dataset.state = signature;
      list.replaceChildren(...inputs.map(({key,state}) => {
        const item = node('li');
        const jump = node('button', directions[key] + ' · ' + state, { type:'button' });
        jump.disabled = state === '画像なし';
        jump.onclick = () => {
          view = key;
          $('boss-view').value = key;
          renderCrop();
          $('boss-crop').scrollIntoView({ block:'nearest' });
        };
        item.append(jump);
        return item;
      }));
    }
    const ready = inputs.every(input => input.state === '準備済み');
    const generate = $('boss-generate-part');
    generate.disabled = isRequest || Boolean(part.pending) || !ready;
    generate.textContent = isRequest ? '受付中…' : part.job ? part.name + 'を再生成' : part.name + 'を生成';
    const adopt = $('boss-adopt');
    adopt.hidden = pending?.status !== 'done';
    $('boss-clear-model').hidden = !part.job || Boolean(part.pending);
    $('boss-discard').hidden = !['done','failed','paused'].includes(pending?.status);
    const retry = $('boss-job-retry');
    retry.hidden = !['failed','paused'].includes(pending?.status) || !pending?.views?.includes('top');
    retry.textContent = pending?.status === 'paused' ? '生成を再開' : '再試行';
    $('boss-job-progress').hidden = !isRequest && pending?.status !== 'running';
    const error = $('boss-job-error');
    const failure = pending?.status === 'failed' ? (pending.error || '生成処理が失敗しました。') :
      enqueueError?.project === project.id && enqueueError?.part === part.id ? enqueueError.message : '';
    error.hidden = !failure;
    setText(error, failure);
    const waiting = knownJobs.filter(job => job.status === 'queued').findIndex(job => job.id === pending?.id);
    const elapsed = pending?.started ? '（' + Math.max(0, Math.floor(Date.now()/1000-pending.started)) + '秒経過）' : '';
    const statuses = {
      queued: '共通キューで待機中（待機列 ' + (waiting+1) + '番目）',
      running: pending?.prompt ? 'Hunyuan3Dで生成中' + elapsed + '。完了するとここに結果が表示されます。' : '生成の準備中（画像の切り抜き・処理を開始）',
      done: '生成完了。「結果を3Dに反映」で組み立てに追加できます。',
      failed: '生成に失敗しました。再試行できます。',
      paused: '生成が中断されています。',
    };
    const status = isRequest ? '画像と切り抜き範囲を保存し、生成を依頼しています。'
      : part.pending && jobsOffline ? '受付済み。Studioとの接続が戻ると生成状況を更新します。'
      : pending ? statuses[pending.status] || pending.status
      : part.pending ? '受付済み。生成状況を確認しています。'
      : !ready ? '正面・真横・背面・真上の画像と切り抜き範囲を指定してください。'
      : part.job ? '3Dに反映済み。再生成しても採用するまでは今のモデルを使用します。'
      : '生成できます。';
    setText($('boss-job-state'), part.name + ' — ' + status);
  }

  function drawRect(box) {
    const overlay = $('boss-crop-box');
    const [a,b,c,d] = box;
    Object.assign(overlay.style, { left: a*100+'%', top: b*100+'%', width:(c-a)*100+'%', height:(d-b)*100+'%' });
  }
  function renderCrop() {
    const part = selectedPart(), image = $('boss-crop-image');
    const source = part?.images?.[view] || project.images[view];
    $('boss-part-image-reset').disabled = !part?.images?.[view];
    $('boss-crop').hidden = !part || !source;
    if (!part || !source) return;
    image.src = '/assets/' + source + '.png';
    drawRect(part.crops[view] || whole);
    $('boss-crop-numbers').replaceChildren(...['左','上','右','下'].map((label,i) =>
      input(label, (part.crops[view] || whole)[i], value => {
        const box = [...(part.crops[view] || whole)];
        box[i] = value;
        part.crops[view] = box;
        drawRect(box);
        renderJob();
      }, 'number')));
  }

  let start = null;
  const cropSurface = $('boss-crop-surface');
  function pointer(event) {
    const bounds = cropSurface.getBoundingClientRect();
    return [(event.clientX-bounds.left)/bounds.width, (event.clientY-bounds.top)/bounds.height]
      .map(value => Math.max(0, Math.min(value, 1)));
  }
  cropSurface.onpointerdown = event => {
    if (start) return;
    cropSurface.setPointerCapture(event.pointerId);
    start = { id: event.pointerId, point: pointer(event) };
  };
  function dragBox(event) {
    const [x,y] = pointer(event), [a,b] = start.point;
    return [Math.min(a,x), Math.min(b,y), Math.max(a,x), Math.max(b,y)];
  }
  cropSurface.onpointermove = event => { if (start?.id === event.pointerId) drawRect(dragBox(event)); };
  cropSurface.onpointerup = event => {
    if (start?.id !== event.pointerId) return;
    const box = dragBox(event);
    start = null;
    if (box[2]-box[0] >= .005 && box[3]-box[1] >= .005) {
      selectedPart().crops[view] = box;
      changed();
    }
    renderCrop();
    renderJob();
  };
  cropSurface.onlostpointercapture = () => { if (start) { start = null; renderCrop(); } };

  function renderTimeline() {
    const clip = project.clips[motion] ||= { duration: 1, tracks: {}, events: [] };
    const timeline = $('boss-time');
    timeline.max = clip.duration;
    timeline.value = Math.min(clock, clip.duration);
    const part = selectedPart();
    const keys = clip.tracks[selection] || [];
    const lift = clip.lift || [];
    const marks = [...new Set([...keys, ...lift].map(([time]) => time))].sort((a,b) => a-b);
    $('boss-time-marks').replaceChildren(...marks.map(time => new Option(String(time),String(time))));
    const keyEditor = $('boss-keys');
    keyEditor.replaceChildren(input('長さ（秒）', clip.duration, value => {
      clip.duration = value;
      timeline.max = value;
    }, 'number'));
    if (part) {
      keyEditor.append(...keys.map(([time, angle], i) => {
        const row = node('div', undefined, { className:'boss-vector' });
        row.append(input('秒', time, value => { keys[i][0] = value; }, 'number'),
          input('角度', angle, value => { keys[i][1] = value; }, 'number'),
          button('削除', () => { keys.splice(i,1); changed(); renderTimeline(); }));
        return row;
      }), button('現在時刻にキーを追加', () => {
        const t = +timeline.value;
        if (!keys.some(key => key[0] === t)) keys.push([t,0]);
        clip.tracks[selection] = keys.sort((a,b) => a[0]-b[0]);
        changed();
        renderTimeline();
      }));
    }
    if (project.form === 'hopper' || project.clips.takeoff || lift.length) {
      const heights = node('fieldset');
      heights.append(node('legend', '跳躍の高さ'), ...lift.map(([time, height], i) => {
        const row = node('div', undefined, { className:'boss-vector' });
        row.append(input('秒', time, value => { lift[i][0] = value; }, 'number'),
          input('高さ', height, value => { lift[i][1] = value; }, 'number'),
          button('削除', () => { lift.splice(i,1); changed(); renderTimeline(); }));
        return row;
      }), button('現在時刻に高さを追加', () => {
        const time = +timeline.value;
        if (!lift.some(key => key[0] === time)) lift.push([time,0]);
        clip.lift = lift.sort((a,b) => a[0]-b[0]);
        changed();
        renderTimeline();
      }));
      keyEditor.append(heights);
    }
    const events = $('boss-events');
    events.replaceChildren(...clip.events.map((event, i) => {
      const row = node('fieldset'), controls = node('div', undefined, { className: 'boss-vector' });
      row.append(node('legend', 'イベント ' + (i+1)), controls);
      controls.append(selectField('種類', [['hit','攻撃判定'],['dust','砂煙'],['wave','衝撃波'],['roar','咆哮']],
        event.kind, value => { event.kind = value; }),
        selectField('関節', project.parts.map(p => [p.id,p.name]), event.part, value => { event.part = value; }),
        ...Object.entries({time:'開始（秒）',length:'持続（秒）',radius:'半径',damage:'ダメージ'}).map(([key,label]) =>
          input(label,event[key],value => { event[key] = value; },'number')),
        numericGroup('関節からの位置 XYZ', event.offset, (axis,value) => { event.offset[axis] = value; }),
        button('削除', () => { clip.events.splice(i,1); changed(); renderTimeline(); }));
      return row;
    }));
    $('boss-add-event').disabled = !part;
    $('boss-delete-part').disabled = !part;
    $('boss-mirror').disabled = !part;
  }

  function initPreview() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas: $('boss-canvas'), antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x151b22);
    scene.add(new THREE.GridHelper(20, 40, 0x728495, 0x384653));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x686a72, 2));
    const light = new THREE.DirectionalLight(0xffeed8, 2);
    light.position.set(4,8,5);
    scene.add(light);
    camera = new THREE.PerspectiveCamera(42, 1, .05, 100);
    let azimuth = .7, altitude = .36, distance = 8;
    const pointers = new Map(), canvas = renderer.domElement;
    const updateCamera = () => {
      camera.position.set(distance*Math.sin(azimuth)*Math.cos(altitude), 1.1+distance*Math.sin(altitude),
        distance*Math.cos(azimuth)*Math.cos(altitude));
      camera.lookAt(0,1.1,0);
    };
    const zoom = factor => { distance = THREE.MathUtils.clamp(distance*factor,1,40); updateCamera(); };
    const spread = () => {
      const [a,b] = pointers.values();
      return a && b ? Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)) : 0;
    };
    canvas.onpointerdown = event => {
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    };
    canvas.onlostpointercapture = event => pointers.delete(event.pointerId);
    canvas.onpointermove = event => {
      const before = pointers.get(event.pointerId);
      if (!before) return;
      const separation = spread();
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if (separation) zoom(separation/spread());
      else {
        azimuth -= (event.clientX-before.x)*.008;
        altitude = THREE.MathUtils.clamp(altitude+(event.clientY-before.y)*.008,-.35,1.45);
        updateCamera();
      }
    };
    canvas.addEventListener('wheel', event => { event.preventDefault(); zoom(Math.exp(event.deltaY*.001)); }, {passive:false});
    updateCamera();
    const eventMarker = new THREE.Mesh(new THREE.SphereGeometry(1,18,12),
      new THREE.MeshBasicMaterial({ color:0xff7666, wireframe:true }));
    const hurtMarker = new THREE.Mesh(eventMarker.geometry, new THREE.MeshBasicMaterial({ color:0x77e7a1, wireframe:true }));
    scene.add(eventMarker,hurtMarker);
    let previous = performance.now();
    renderer.setAnimationLoop(now => {
      const dt = Math.min(.05, (now-previous)/1000);
      previous = now;
      if (panel.closest('[hidden]') || document.hidden) return;
      const canvas = renderer.domElement;
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      if (renderer.getSize(new THREE.Vector2()).x !== width || camera.aspect !== width/height) {
        renderer.setSize(width,height,false);
        camera.aspect = width/height;
        camera.updateProjectionMatrix();
      }
      const clip = project.clips[motion];
      if (playing && clip?.duration > 0) clock = (clock+dt)%clip.duration;
      if (playing) $('boss-time').value = clock;
      $('boss-clock').textContent = clock.toFixed(2) + ' 秒';
      rig?.apply(clip,clock);
      const down = ['fall','defeat'].includes(motion);
      rig?.plantFeet(down || ['walk','run','turn'].includes(motion),down);
      const event = clip?.events.find(item => item.time <= clock && clock <= item.time + item.length);
      const point = event && rig?.point(event.part,event.offset);
      eventMarker.visible = Boolean(point);
      if (point) {
        eventMarker.position.copy(point);
        eventMarker.scale.setScalar(Math.max(.01,event.radius));
        eventMarker.material.color.set(event.kind === 'hit' ? 0xff7666 : 0x81cafa);
      }
      const part = selectedPart();
      const hurtPoint = part?.radius > 0 && $('boss-hurt-preview').checked &&
        rig?.point(part.id,part.offset.map((value,i) => value-part.pivot[i]));
      hurtMarker.visible = Boolean(hurtPoint);
      if (hurtPoint) {
        hurtMarker.position.copy(hurtPoint);
        hurtMarker.scale.setScalar(part.radius);
      }
      renderer.render(scene,camera);
    });
  }
  async function preview() {
    initPreview();
    const version = ++previewVersion;
    const copy = structuredClone(project);
    const next = await loadBossRig(copy, part => part.job ? '/jobs/' + part.job + '/armor.glb' : null, true);
    if (version !== previewVersion) { disposeBossRig(next); return; }
    if (rig) disposeBossRig(rig);
    rig = next;
    scene.add(rig.root);
    $('boss-gap-state').textContent = '';
  }
  function topRegions() {
    const rest = new Map();
    function locate(part) {
      if (!rest.has(part.id)) {
        const parent = project.parts.find(item => item.id===part.parent);
        const origin = parent ? locate(parent) : [0,0,0];
        rest.set(part.id,part.position.map((value,i)=>value+origin[i]));
      }
      return rest.get(part.id);
    }
    const bounds = project.parts.map(part => {
      const origin = locate(part);
      const x = origin[0]+part.offset[0], z = -origin[2]-part.offset[2];
      const [width,,depth] = part.size;
      return [part.id, [x-width*.55,z-depth*.55,x+width*.55,z+depth*.55]];
    });
    if (!bounds.length) return {};
    const minX = Math.min(...bounds.map(([,box])=>box[0]));
    const minY = Math.min(...bounds.map(([,box])=>box[1]));
    const spanX = Math.max(...bounds.map(([,box])=>box[2]))-minX;
    const spanY = Math.max(...bounds.map(([,box])=>box[3]))-minY;
    return Object.fromEntries(bounds.map(([key,box])=>[
      key,box.map((value,i)=> i%2 ? (value-minY)/spanY : (value-minX)/spanX),
    ]));
  }

  async function suggest(keys = viewKeys) {
    for (const key of keys) {
      if (!project.images[key]) continue;
      const top = key === 'top' ? topRegions() : {};
      const regions = Object.fromEntries(project.parts.filter(part => !part.images?.[key]).map(part => [part.id, top[part.id] || part.region?.[key] || whole]));
      const boxes = await api('/api/boss-projects/suggest', { image: project.images[key], regions });
      for (const part of project.parts) if (boxes[part.id]) part.crops[key] = boxes[part.id];
    }
    changed();
    renderCrop();
    renderJob();
  }

  async function uploadSheet(file) {
    if (!file) return;
    const {images} = await api('/api/image?layout=boss',file);
    project.images = images;
    for (const part of project.parts) {
      for (const key of viewKeys) if (!part.images?.[key]) delete part.crops[key];
    }
    changed();
    render();
    await suggest();
    $('boss-upload-sheet').value = '';
  }
  $('boss-upload-sheet').onchange = event => perform(() => uploadSheet(event.target.files[0]));
  const drop = $('boss-drop');
  drop.ondragover = event => { event.preventDefault(); drop.classList.add('dragging'); };
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = event => {
    event.preventDefault();
    drop.classList.remove('dragging');
    perform(() => uploadSheet(event.dataTransfer.files[0]));
  };
  for (const key of viewKeys) {
    $('boss-upload-' + key).onchange = event => perform(async () => {
      const file = event.target.files[0];
      if (!file) return;
      const { id: image } = await api('/api/image', file);
      project.images[key] = image;
      for (const part of project.parts) if (!part.images?.[key]) delete part.crops[key];
      changed();
      render();
      await suggest([key]);
      event.target.value = '';
    });
  }
  $('boss-part-image').onchange = event => perform(async () => {
    const file = event.target.files[0], part = selectedPart(), key = view;
    if (!file || !part) return;
    const {id: image} = await api('/api/image',file);
    (part.images ||= {})[key] = image;
    part.crops[key] = [...whole];
    event.target.value = '';
    changed();
    renderCrop();
    renderJob();
  });
  $('boss-part-image-reset').onclick = () => perform(async () => {
    const part = selectedPart();
    delete part.images[view];
    delete part.crops[view];
    if (project.images[view]) {
      const box = await api('/api/boss-projects/suggest', {image:project.images[view],regions:{[part.id]:(view === 'top' ? topRegions()[part.id] : part.region?.[view]) || whole}});
      if (box[part.id]) part.crops[view] = box[part.id];
    }
    changed();
    renderCrop();
    renderJob();
  });
  options($('boss-view'), Object.entries(directions), view);
  options($('boss-form'), Object.entries(forms), project.form);
  $('boss-view').onchange = event => { view = event.target.value; renderCrop(); };
  $('boss-motion').onchange = event => { motion = event.target.value; clock = 0; renderTimeline(); };
  $('boss-time').oninput = event => {
    playing = false;
    $('boss-play').textContent = '再生';
    clock = +event.target.value;
  };
  $('boss-play').onclick = () => { playing = !playing; $('boss-play').textContent = playing ? '一時停止' : '再生'; };
  $('boss-go-generate').onclick = event => {
    event.preventDefault();
    $('boss-part-generation').focus();
    $('boss-part-generation').scrollIntoView({block:'start'});
  };
  $('boss-parts').onchange = event => { selection = event.target.value; render(); };
  $('boss-name').oninput = event => { project.name = event.target.value; changed(); };
  $('boss-enemy').onchange = event => { project.enemy = event.target.value; changed(); };
  $('boss-ground').oninput = event => { project.ground = +event.target.value; changed(); };
  $('boss-new').onclick = () => perform(() => {
    if (dirty && !confirm('未保存の変更を破棄して新規作成しますか？')) return;
    project = blank($('boss-form').value);
    project.clips = defaultClips(project);
    selection = project.parts[0]?.id || '';
    dirty = false;
    render();
    return preview();
  });
  $('boss-open').onclick = () => perform(async () => {
    const id = $('boss-projects').value;
    if (!id) return;
    await listProjects();
    const selected = $('boss-projects')._projects.find(row => row.id === id);
    if (!selected || dirty && !confirm('未保存の変更を破棄して開きますか？')) return;
    project = selected.template ? templateCopy(selected) : structuredClone(selected);
    selection = project.parts[0]?.id || '';
    dirty = selected.template;
    clock = 0;
    render();
    return preview();
  });
  $('boss-save').onclick = () => perform(save);
  $('boss-save-template').onclick = () => perform(async () => {
    const template = templateCopy(project);
    template.template = true;
    await api('/api/boss-projects/save', template);
    await listProjects();
    $('boss-projects').value = template.id;
    notice('骨格と動作をテンプレートに保存しました。');
  });
  $('boss-add-part').onclick = () => {
    const part = newPart(undefined, selection, selection ? [0,0,0] : undefined);
    project.parts.push(part);
    selection = part.id;
    changed();
    render();
  };
  $('boss-delete-part').onclick = () => {
    const part = selectedPart();
    if (!part) return;
    project.parts = project.parts.filter(item => item.id !== part.id);
    for (const item of project.parts) if (item.parent === part.id) item.parent = part.parent;
    for (const clip of Object.values(project.clips)) {
      delete clip.tracks[part.id];
      clip.events = clip.events.filter(event => event.part !== part.id);
    }
    selection = project.parts[0]?.id || '';
    changed();
    render();
    perform(preview);
  };
  $('boss-mirror').onclick = () => {
    const part = selectedPart();
    if (!part) return;
    const copy = structuredClone(part);
    Object.assign(copy, { id:id(), name:part.name+'（反対側）', mirror:!part.mirror, pending:'' });
    for (const key of ['position','offset','pivot']) copy[key][0] *= -1;
    for (const key of ['rotation','axis']) {
      copy[key][1] *= -1;
      copy[key][2] *= -1;
    }
    const flipBox = ([x,y,z,w]) => [1-z,y,1-x,w];
    for (const key of ['front','back','top']) {
      if (copy.crops[key] && !copy.images?.[key]) copy.crops[key] = flipBox(copy.crops[key]);
      if (copy.region?.[key]) copy.region[key] = flipBox(copy.region[key]);
    }
    project.parts.push(copy);
    for (const clip of Object.values(project.clips)) {
      if (clip.tracks[part.id]) clip.tracks[copy.id] = structuredClone(clip.tracks[part.id]);
    }
    selection = copy.id;
    changed();
    render();
    perform(preview);
  };
  $('boss-suggest').onclick = () => perform(suggest);
  $('boss-whole').onclick = () => {
    selectedPart().crops[view] = [...whole];
    changed();
    renderCrop();
    renderJob();
  };
  async function enqueue(part) {
    project = await api('/api/boss-projects/generate', {id:project.id, revision:project.revision, part});
  }
  $('boss-generate-part').onclick = () => perform(async () => {
    generationRequest = selection;
    enqueueError = null;
    renderJob();
    try {
      await save();
      await enqueue(selection);
    } catch (error) {
      enqueueError = {project:project.id, part:selection, message:error.message};
      throw error;
    } finally {
      generationRequest = '';
      renderJob();
    }
    await refreshJobs();
  });
  $('boss-batch-generate').onclick = () => perform(async () => {
    const parts = project.parts.filter(part => marked.has(part.id) && canQueue(part));
    const status = $('boss-batch-state');
    let count = 0;
    status.textContent = '選択した部位を受け付けています。';
    try {
      await save();
      for (const part of parts) {
        await enqueue(part.id);
        marked.delete(part.id);
        count++;
        renderJob();
        status.textContent = count + ' / ' + parts.length + ' 部位を受け付けました。';
      }
    } catch (error) {
      status.textContent = count + ' / ' + parts.length + ' 部位を受け付けました。' + error.message;
      throw error;
    } finally {
      if (count) await refreshJobs();
    }
  });
  $('boss-job-retry').onclick = () => perform(async () => {
    const job = knownJobs.find(item => item.id === selectedPart()?.pending);
    if (!job) return;
    const updated = await api('/api/jobs/' + job.id + '/' + (job.status === 'paused' ? 'resume' : 'retry'), {});
    knownJobs = knownJobs.map(item => item.id === updated.id ? updated : item);
    renderJob();
    await refreshJobs();
  });
  $('boss-adopt').onclick = () => perform(async () => {
    const part = selectedPart();
    part.job = part.pending;
    part.pending = '';
    changed();
    await save();
    renderJob();
    await preview();
  });
  $('boss-clear-model').onclick = () => {
    selectedPart().job = '';
    changed();
    renderJob();
    perform(preview);
  };
  $('boss-discard').onclick = () => {
    selectedPart().pending = '';
    changed();
    renderJob();
  };
  $('boss-preview-refresh').onclick = () => perform(preview);
  $('boss-contact').onclick = () => perform(async () => {
    await preview();
    rig.apply(null,0);
    rig.plantFeet(false);
    const count = rig.drawGaps();
    $('boss-gap-state').textContent = count ? '隙間候補 ' + count + ' 件（赤線）' : '境界箱が離れた接合部はありません。';
  });
  $('boss-ground-fix').onclick = () => perform(async () => {
    await preview();
    rig.apply(null,0);
    rig.plantFeet(false);
    const box = rig.bounds();
    if (!box.isEmpty()) {
      project.ground -= box.min.y;
      $('boss-ground').value = project.ground;
      changed();
      await preview();
    }
  });
  $('boss-hunter').onchange = event => perform(async () => {
    initPreview();
    if (event.target.checked && !hunter) {
      hunter = (await new GLTFLoader().loadAsync('/img/3d/hunter/base.glb')).scene;
      const bounds = new THREE.Box3().setFromObject(hunter,true);
      const size = bounds.getSize(new THREE.Vector3());
      const base = bounds.getCenter(new THREE.Vector3());
      base.y = bounds.min.y;
      const scale = 1.8/size.y;
      hunter.scale.setScalar(scale);
      hunter.position.copy(base.multiplyScalar(-scale)).add(new THREE.Vector3(-2.7,0,0));
      scene.add(hunter);
    }
    if (hunter) hunter.visible = event.target.checked;
  });
  $('boss-default-clips').onclick = () => {
    if (!confirm('現在の動作とイベントをテンプレートの基本動作に置き換えますか？')) return;
    project.clips = defaultClips(project);
    changed();
    renderTimeline();
  };
  $('boss-add-event').onclick = () => {
    project.clips[motion].events.push({ part:selection, time:+$('boss-time').value, length:.2,
      kind:'hit', radius:1, damage:30, offset:[0,0,0] });
    changed();
    renderTimeline();
  };
  $('boss-trial').onclick = () => perform(async () => {
    await save();
    await api('/api/boss-projects/trial', {id:project.id, revision:project.revision});
    const link = $('boss-game-link');
    link.href = '/trial/hunt3d.html?bossProject=' + project.id;
    link.hidden = false;
    link.textContent = '下書きを3Dで試遊';
  });
  $('boss-publish').onclick = () => perform(async () => {
    if (!confirm('既存の敵ID「' + project.enemy + '」に今回の3Dモデルと動作を登録しますか？')) return;
    await save();
    await api('/api/boss-projects/publish', { id:project.id, revision:project.revision });
    const link = $('boss-game-link');
    link.href = '/trial/hunt3d.html?enemy=' + encodeURIComponent(project.enemy);
    link.hidden = false;
    link.textContent = '登録したボスを3Dで試遊';
    notice('ゲーム用のモデルと動作を保存しました。');
  });
  const open = () => perform(listProjects);
  $('boss-list').onclick = open;
  render();
  const showPreview = () => {
    if (location.hash === '#monster' && !rig && !activeRequest) {
      preview().catch(error => notice(error.message));
    }
  };
  // Navigation owns screen visibility. Render once the screen is active.
  addEventListener('hashchange', showPreview);
  listProjects().catch(error => notice(error.message)).finally(showPreview);
  api('/api/armor-options').then(data => {
    options($('boss-enemy'), Object.entries(data.enemies).map(([key,name]) => [key, name+'（'+key+'）']), project.enemy);
  }).catch(error => notice(error.message));
  return jobs => { jobsOffline = !jobs; if (jobs) knownJobs = jobs; renderJob(); };
}

