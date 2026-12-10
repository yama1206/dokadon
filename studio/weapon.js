import { fitNumberField } from '/fit-controls.js';
import { setupMotionEditor } from '/motion-editor.js';
import { setupWeaponCombo } from '/weapon-combo.js';
import { retimeWeaponMotion } from '/lib/jsm/dokadon/motion-timing.js';

const DEFAULT_GRIP = [0, 0, 0, 0, 0, 0, 1, 1, 1];
const AXES = ['X', 'Y', 'Z'];
const JOINTS = {
  uArmR: '右上腕', fArmR: '右前腕', handR: '右手首', uArmL: '左上腕', fArmL: '左前腕', handL: '左手首',
  hips: '骨盤', spine: '背骨', chest: '胸', neck: '首', head: '頭',
  thighR: '右太もも', shinR: '右ひざ', footR: '右足首', thighL: '左太もも', shinL: '左ひざ', footL: '左足首',
};

function sample(frames, seconds) {
  if (!frames.length) return {};
  const next = frames.findIndex(frame => frame.time >= seconds);
  if (next < 0) return frames.at(-1).joints;
  const previous = frames[next - 1] || { time: 0, joints: {} };
  const target = frames[next];
  const alpha = target.time === previous.time ? 1 : (seconds - previous.time) / (target.time - previous.time);
  return Object.fromEntries([...new Set([...Object.keys(previous.joints), ...Object.keys(target.joints)])].map(joint => [
    joint, AXES.map((_, i) => {
      const start = previous.joints[joint]?.[i] || 0;
      return start + ((target.joints[joint]?.[i] || 0) - start) * alpha;
    }),
  ]));
}

export function setupWeapon({ $, api, handle, notice, refreshJobs, download }) {
  const form = $('weapon-generator'), canvas = $('weapon-viewport'), select = $('weapon-model');
  const gripPanel = $('weapon-grip'), anglePanel = $('weapon-angles');
  const dimensionsPanel = $('weapon-dimensions'), glb = $('weapon-glb');
  const joint = $('weapon-joint'), time = $('weapon-time'), keys = $('weapon-keys'), play = $('weapon-play');
  const pickGrip = $('weapon-pick-grip'), resetGrip = $('weapon-reset-grip'), gripStatus = $('weapon-grip-status');
  const attack = $('weapon-attack');
  const blenderFile = $('weapon-blender-file'), blenderSample = $('weapon-blender-sample');
  const blenderStatus = $('weapon-blender-status'), blenderClear = $('weapon-blender-clear');
  const motionLibrary = $('weapon-motion-library'), libraryLoad = $('weapon-motion-library-load');
  const libraryStatus = $('weapon-motion-library-status');
  const gameType = $('weapon-game-type'), leftModel = $('weapon-left-model');
  const shield = $('weapon-shield');
  const trialLink = $('weapon-trial-link');
  let jobs = [], active, preview, previewPromise, frames = [], started = null, revision = 0;
  let gripAnchor = null, pickingGrip = false;
  let blenderMotion, blenderRevision = 0;
  const motionEditor = setupMotionEditor({
    $, notice,
    seek(motion, seconds) {
      if (!active) return;
      stopPose();
      setGripPicking(false);
      preview.seekWeaponMotion({ ...attackEquipment(), motion }, seconds).catch(error => notice(error.message));
    },
    changed() { trialLink.hidden = true; },
  });
  const comboEditor = setupWeaponCombo({
    $, handle, notice,
    changed() { trialLink.hidden = true; },
    async assign() {
      if (!active || !blenderMotion) throw new Error('先に割り当てるモーションを読み込んでください。');
      const selected = blenderMotion, segments = motionEditor.segments();
      return { asset: await importMotionAsset(selected), name: selected.name.slice(0, 80), segments };
    },
    async play(slot, assigned) {
      if (!active) return;
      const job = active;
      const equipment = attackEquipment();
      stop();
      setGripPicking(false);
      let motion;
      if (assigned) {
        const response = await fetch('/trial/' + assigned.asset);
        if (!response.ok) throw new Error('割り当てたモーションを読み込めませんでした。');
        motion = retimeWeaponMotion(await preview.readBlenderMotion(await response.arrayBuffer()), assigned.segments);
      }
      const current = attackEquipment();
      if (job === active && current.type === equipment.type && current.left?.id === equipment.left?.id &&
          current.shield === equipment.shield) {
        await preview.playWeaponAttack({ ...equipment, slot, motion }, () => {});
      }
    },
  });
  joint.replaceChildren(...Object.entries(JOINTS).map(([key, label]) => new Option(label, key)));

  function numberField(parent, id, label, minimum, maximum, value, step) {
    const input = document.createElement('input');
    Object.assign(input, { id, type: 'number', step: 'any', min: minimum, max: maximum, value });
    parent.append(fitNumberField(input, label, step));
    return input;
  }
  const grip = DEFAULT_GRIP.slice(0, 6).map((value, i) => {
    const type = i < 3 ? '位置' : '角度';
    return numberField(gripPanel, 'weapon-grip-'+i, type+' '+AXES[i%3],
      i < 3 ? -2 : -360, i < 3 ? 2 : 360, value, i < 3 ? .01 : 1);
  });
  const length = numberField(dimensionsPanel, 'weapon-length', '長さ（%）', 5, 500, 100, .1);
  const thickness = numberField(dimensionsPanel, 'weapon-thickness', '厚さ（%）', 5, 500, 100, .1);
  const width = numberField(dimensionsPanel, 'weapon-width', '幅（%）', 5, 500, 100, .1);
  const dimensions = [width, length, thickness];
  const angles = AXES.map((axis, i) => numberField(anglePanel, 'weapon-angle-'+i, '回転 '+axis, -180, 180, 0, 1));
  const values = inputs => inputs.map(input => input.valueAsNumber);
  const write = (inputs, values) => inputs.forEach((input, i) => { input.value = Number(values[i].toFixed(6)); });
  const valid = inputs => inputs.every(input => input.value !== '' && input.checkValidity());
  const validGrip = () => valid(grip) && valid(dimensions);
  const gripValues = () => [...values(grip), ...values(dimensions).map(percent => percent / 100)];
  const moment = () => Math.min(10, Math.max(0, time.valueAsNumber || 0));

  function updateDimensions() {
    if (!active) return;
    if (!valid(dimensions)) {
      glb.removeAttribute('href');
      return;
    }
    const scale = gripValues().slice(6);
    glb.href = '/jobs/' + active.id + '/weapon.glb?scale=' + scale.join(',');
    if (validGrip()) preview.grip(gripValues());
  }

  function stop() {
    preview?.stopWeaponAttack();
    stopPose();
  }

  function stopPose() {
    started = null;
    play.textContent = '再生';
    play.setAttribute('aria-pressed', 'false');
  }

  function setGripPicking(enabled) {
    pickingGrip = enabled;
    if (enabled) stop();
    pickGrip.setAttribute('aria-pressed', String(enabled));
    canvas.toggleAttribute('data-picking-grip', enabled);
    resetGrip.disabled = !gripAnchor;
    gripStatus.textContent = enabled ? '3Dプレビューで、手を置きたい柄の中心をクリックしてください。' :
      gripAnchor ? '指定した柄の中心を手に合わせています。' : '既定の握り位置を使用しています。';
    preview?.pickWeaponGrip(enabled ? point => {
      if (!point) {
        gripStatus.textContent = '武器に当たりませんでした。柄の中心をクリックしてください。';
        return;
      }
      gripAnchor = point;
      preview.weaponAnchor(gripAnchor);
      setGripPicking(false);
    } : null);
  }

  function readPose() {
    if (pickingGrip) return {};
    if (started != null) return sample(frames, ((performance.now()-started)/1000) % frames.at(-1).time);
    const state = { ...sample(frames, moment()) };
    if (valid(angles)) state[joint.value] = values(angles);
    return state;
  }

  function readAngles() {
    write(angles, sample(frames, moment())[joint.value] || [0, 0, 0]);
  }

  function renderKeys() {
    keys.replaceChildren(...frames.map(frame => new Option(
      frame.time + '秒 / ' + Object.keys(frame.joints).map(name => JOINTS[name]).join('、'), frame.time)));
    keys.value = String(moment());
    play.disabled = !frames.length || frames.at(-1).time <= 0;
    $('weapon-key-remove').disabled = !keys.value;
  }

  async function open(id) {
    const job = jobs.find(row => row.id === id);
    const ticket = ++revision;
    stop();
    setGripPicking(false);
    clearImportedMotion();
    comboEditor.open(job?.weaponSettings?.combo);
    active = null;
    select.value = job?.id || '';
    $('weapon-adjust').hidden = true;
    $('weapon-camera').hidden = !job;
    canvas.hidden = !job;
    if (!job) { preview?.clearWeapon(); return; }
    previewPromise ??= import('/preview.js').then(module => module.makePreview(canvas))
      .catch(error => { previewPromise = null; throw error; });
    preview = await previewPromise;
    if (ticket !== revision) return;
    frames = structuredClone(job.weaponSettings?.frames || []);
    const savedGrip = job.weaponSettings?.grip || DEFAULT_GRIP;
    gripAnchor = job.weaponSettings?.gripAnchor || null;
    write(grip, savedGrip.slice(0, 6));
    write(dimensions, savedGrip.slice(6).map(scale => scale * 100));
    time.value = '0';
    readAngles();
    renderKeys();
    preview.motionPose(readPose);
    await preview.loadWeapon(job, gripValues(), gripAnchor);
    if (ticket !== revision) return;
    preview.angle(Math.PI / 3);
    active = job;
    setGripPicking(false);
    glb.download = job.name + '.glb';
    updateDimensions();
    const option = [...gameType.options].find(item => item.textContent === job.weaponType);
    gameType.value = option?.value || 'greatsword';
    gameType.disabled = Boolean(option);
    leftModel.value = '';
    shield.checked = false;
    updateGameTarget();
    $('weapon-game').hidden = false;
    $('weapon-adjust').hidden = false;
    refreshMotionLibrary().catch(error => { libraryStatus.textContent = error.message; });
    if (job.weaponSettings?.motion) {
      const { asset, name, segments } = job.weaponSettings.motion;
      await openBlenderMotion(async () => {
        const response = await fetch('/trial/' + asset);
        if (!response.ok) throw new Error('保存したモーションを読み込めませんでした。');
        return { file: await response.blob(), asset, label: '編集モーション', name, segments };
      });
    }
  }

  function updateGameTarget() {
    preview?.stopWeaponAttack();
    $('weapon-left-settings').hidden = gameType.value !== 'dual';
    $('weapon-shield-setting').hidden = !['sword', 'spear'].includes(gameType.value);
    trialLink.hidden = true;
    $('weapon-blender').hidden = !active;
    comboEditor.show(Boolean(active), Boolean(blenderMotion));
    $('weapon-blender-trial-setting').hidden = !blenderMotion;
    resetAttackButton();
  }

  function resetAttackButton() {
    const label = blenderMotion?.label || preview?.attackLabel(gameType.value);
    attack.textContent = label ? label + 'を再生' : '攻撃を再生';
    attack.setAttribute('aria-pressed', 'false');
  }

  async function openBlenderMotion(load) {
    const revision = ++blenderRevision;
    try {
      const { file, asset, label, name, segments } = await load();
      const motion = await preview.readBlenderMotion(await file.arrayBuffer());
      if (revision !== blenderRevision) return;
      blenderMotion = { file, asset, motion, label, name: name || motion.name };
      motionEditor.open(motion, segments);
      blenderClear.disabled = false;
      updateGameTarget();
    } finally {
      if (revision === blenderRevision) {
        blenderStatus.textContent = blenderMotion
          ? blenderMotion.name + '（' + blenderMotion.motion.duration.toFixed(2) + '秒）' : '';
      }
    }
  }

  blenderFile.onchange = handle(async () => {
    const file = blenderFile.files[0];
    blenderFile.value = '';
    if (!file) return;
    if (/\.fbx$/i.test(file.name)) {
      if (file.size > 64_000_000) throw new Error('MixamoのFBXは64MB以下にしてください。');
      blenderStatus.textContent = 'Mixamoモーションを変換中です…';
      await openBlenderMotion(async () => {
        const { asset } = await api('/api/weapon-motion/mixamo', file);
        return fetchMotionAsset(asset, file.name, 'Mixamoモーション');
      });
    } else {
      if (file.size > 250_000) throw new Error('モーションGLBは250KB以下にしてください。');
      await openBlenderMotion(() => ({ file, label: 'Blenderモーション' }));
    }
  });
  async function fetchMotionAsset(asset, name, label) {
    const response = await fetch('/trial/' + asset);
    if (!response.ok) throw new Error('モーションを読み込めませんでした。');
    return { file: await response.blob(), asset, name, label };
  }

  let libraryLoading = false, libraryRevision = 0;
  async function refreshMotionLibrary() {
    const ticket = ++libraryRevision;
    const { exists, files } = await api('/api/motion-library');
    if (ticket !== libraryRevision) return;
    const keep = motionLibrary.value;
    const options = files.map(row => {
      const reason = row.size === 0 ? '空のファイル' : row.size > row.limit ? 'サイズ上限超過' : '';
      const name = row.path.replaceAll('/', ' / ');
      const option = new Option(reason ? name + '（' + reason + '）' : name, row.path);
      option.disabled = Boolean(reason);
      return option;
    });
    motionLibrary.replaceChildren(new Option('ファイルを選択', ''), ...options);
    if (options.some(option => option.value === keep && !option.disabled)) motionLibrary.value = keep;
    libraryLoad.disabled = libraryLoading || !motionLibrary.value;
    const unavailable = options.filter(option => option.disabled).length;
    libraryStatus.textContent = exists
      ? files.length + '件のモーション' + (unavailable ? '（読み込み不可 ' + unavailable + '件）' : '')
      : 'PCのデスクトップにフォルダーが見つかりません。';
  }
  motionLibrary.onchange = () => { libraryLoad.disabled = libraryLoading || !motionLibrary.value; };
  $('weapon-motion-library-refresh').onclick = handle(refreshMotionLibrary);
  libraryLoad.onclick = handle(async () => {
    const path = motionLibrary.value;
    if (!active || !path || libraryLoading) return;
    libraryLoading = libraryLoad.disabled = true;
    blenderStatus.textContent = 'モーションを読み込み中です…';
    try {
      await openBlenderMotion(async () => {
        const { asset } = await api('/api/motion-library/load', { path });
        return fetchMotionAsset(asset, path.split('/').at(-1), /\.fbx$/i.test(path) ? 'Mixamoモーション' : 'モーション');
      });
    } finally {
      libraryLoading = false;
      libraryLoad.disabled = !motionLibrary.value;
    }
  });
  blenderSample.onclick = handle(async () => {
    await openBlenderMotion(async () => {
      const response = await fetch('/blender/hunter-attack.motion.glb');
      if (!response.ok) throw new Error('大剣サンプルを読み込めませんでした。');
      const file = new File([await response.blob()], 'hunter-attack.motion.glb', { type: 'model/gltf-binary' });
      return { file, label: 'サンプルモーション' };
    });
  });
  function clearImportedMotion() {
    blenderRevision++;
    blenderMotion = null;
    blenderStatus.textContent = '';
    blenderClear.disabled = true;
    motionEditor.open(null);
  }
  blenderClear.onclick = () => {
    clearImportedMotion();
    updateGameTarget();
  };
  $('weapon-blender-trial').onchange = () => { trialLink.hidden = true; };

  function refresh(rows) {
    jobs = rows.filter(job => job.status === 'done' && job.part === 'weapon').reverse();
    const id = select.value;
    select.replaceChildren(new Option('選択してください', ''), ...jobs.map(row =>
      new Option(row.weaponType ? row.name + ' / ' + row.weaponType : row.name, row.id)));
    const left = leftModel.value;
    leftModel.replaceChildren(new Option('右手と同じモデル', ''), ...jobs
      .filter(job => job.weaponType === '双剣' || !job.weaponType)
      .map(job => new Option(job.name, job.id)));
    if ([...leftModel.options].some(option => option.value === left)) leftModel.value = left;
    if (jobs.some(job => job.id === id)) select.value = id;
    else if (id) handle(() => open(''))();
  }

  select.onchange = handle(() => open(select.value));
  gameType.onchange = leftModel.onchange = shield.onchange = updateGameTarget;
  const selectedLeftJob = () => leftModel.value === active?.id ? '' : leftModel.value;
  function attackEquipment() {
    const type = gameType.value;
    const left = type === 'dual' ? jobs.find(job => job.id === selectedLeftJob()) : null;
    return { type, left, shield: ['sword', 'spear'].includes(type) && shield.checked };
  }
  attack.onclick = handle(async () => {
    if (!active) return;
    const wasPlaying = attack.getAttribute('aria-pressed') === 'true';
    stop();
    if (wasPlaying) return;
    setGripPicking(false);
    attack.textContent = '攻撃を停止';
    attack.setAttribute('aria-pressed', 'true');
    await preview.playWeaponAttack({
      ...attackEquipment(), motion: blenderMotion ? retimeWeaponMotion(blenderMotion.motion, motionEditor.segments()) : null,
    }, resetAttackButton);
  });
  pickGrip.onclick = () => { if (active) setGripPicking(!pickingGrip); };
  resetGrip.onclick = () => {
    if (!active) return;
    gripAnchor = null;
    preview.weaponAnchor(null);
    setGripPicking(false);
  };
  gripPanel.addEventListener('input', () => { if (active && validGrip()) preview.grip(gripValues()); });
  dimensionsPanel.addEventListener('input', updateDimensions);
  $('weapon-dimensions-reset').onclick = () => {
    write(dimensions, [100, 100, 100]);
    updateDimensions();
  };
  anglePanel.addEventListener('input', stop);
  joint.onchange = () => { stop(); readAngles(); };
  time.oninput = () => { stop(); readAngles(); renderKeys(); };
  keys.onchange = () => { if (keys.value) { stop(); time.value = keys.value; readAngles(); renderKeys(); } };
  $('weapon-key-add').onclick = handle(() => {
    if (!valid(angles) || !time.checkValidity() || !time.value) return;
    stop();
    const seconds = moment();
    const frame = { time: seconds, joints: readPose() };
    const index = frames.findIndex(item => item.time === seconds);
    if (index >= 0) frames[index] = frame;
    else {
      if (frames.length >= 60) throw new Error('ポーズは60件まで登録できます。');
      frames.push(frame);
      frames.sort((a, b) => a.time - b.time);
    }
    renderKeys();
  });
  $('weapon-key-remove').onclick = () => {
    if (!keys.value) return;
    stop();
    frames = frames.filter(frame => frame.time !== Number(keys.value));
    readAngles();
    renderKeys();
  };
  play.onclick = () => {
    if (started != null) { stop(); return; }
    preview.stopWeaponAttack();
    setGripPicking(false);
    started = performance.now();
    play.textContent = '停止';
    play.setAttribute('aria-pressed', 'true');
  };
  $('weapon-save').onclick = handle(async () => {
    if (!active) return;
    if (!validGrip()) throw new Error('武器の寸法と握り位置を確認してください。');
    const job = active;
    const payload = { grip: gripValues(), gripAnchor, frames, motion: null, combo: comboEditor.value() };
    if (blenderMotion) {
      const selected = blenderMotion, segments = motionEditor.segments();
      payload.motion = { asset: await importMotionAsset(selected), name: selected.name.slice(0, 80), segments };
    }
    const row = await api('/api/jobs/' + job.id + '/weapon-settings', payload);
    if (active?.id === row.id) active = row;
    notice('寸法、握り位置、ポーズを保存しました。');
    await refreshJobs();
  });

  async function importMotionAsset(selected) {
    selected.asset ||= (await api('/api/weapon-motion', selected.file)).asset;
    return selected.asset;
  }
  $('weapon-motion-export').onclick = handle(() => {
    if (active && validGrip()) download(active.name + '-motion.json', { version: 1, grip: gripValues(), gripAnchor, frames });
  });
  $('weapon-trial').onclick = handle(async () => {
    if (!active) return;
    if (!validGrip()) throw new Error('武器の寸法と握り位置を確認してください。');
    const job = active;
    const target = gameType.value;
    const leftJob = target === 'dual' ? selectedLeftJob() : '';
    const equipShield = ['sword', 'spear'].includes(target) && shield.checked;
    const selectedMotion = $('weapon-blender-trial').checked ? blenderMotion : null;
    const motionSegments = selectedMotion ? motionEditor.segments() : null;
    const combo = comboEditor.value();
    const grip = gripValues(), anchor = gripAnchor;
    const button = $('weapon-trial');
    button.disabled = true;
    try {
      const motion = selectedMotion ? await importMotionAsset(selectedMotion) : null;
      await api('/api/content/trial-weapon', {
        job: job.id, target, leftJob, shield: equipShield, grip, gripAnchor: anchor, motion, motionSegments, combo,
      });
      if (active === job && target === gameType.value &&
          (target !== 'dual' || leftJob === selectedLeftJob()) &&
          (!['sword', 'spear'].includes(target) || equipShield === shield.checked)) {
        trialLink.href = '/trial/hunt3d.html?' + new URLSearchParams({ weapon: target });
        trialLink.hidden = false;
      }
      notice('選んだ武器種の見た目を3D戦闘に仮反映しました。');
    } finally {
      button.disabled = false;
    }
  });
  document.querySelectorAll('[data-weapon-angle]').forEach(button => {
    button.onclick = () => preview?.angle(Number(button.dataset.weaponAngle));
  });
  document.querySelectorAll('[data-weapon-zoom]').forEach(button => {
    button.onclick = () => preview?.zoom(Number(button.dataset.weaponZoom));
  });

  const viewMode = form.elements.viewMode;
  const extraViews = $('weapon-extra-views');
  function syncViewMode() {
    const useMultiview = viewMode.value === 'multiview';
    extraViews.hidden = !useMultiview;
    extraViews.disabled = !useMultiview;
  }
  viewMode.addEventListener('change', syncViewMode);
  syncViewMode();

  form.onsubmit = handle(async event => {
    event.preventDefault();
    const name = form.elements.weapon.value.trim();
    const weaponType = form.elements.weaponType.value;
    if (!name) throw new Error('武器名を入力してください。');
    if (!weaponType) throw new Error('武器種を選択してください。');
    const viewNames = viewMode.value === 'multiview' ? ['front', 'side', 'back'] : ['front'];
    const views = viewNames.map(view => [view, form.elements[view].files[0]]);
    if (views.some(([, file]) => !file)) throw new Error('生成方法に必要な画像を指定してください。');
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const images = {};
      for (const [view, file] of views) images[view] = (await api('/api/image', file)).id;
      await api('/api/weapons', { name, weaponType, images });
      form.reset();
      syncViewMode();
      location.hash = 'history';
      notice(name + 'を生成キューに追加しました。');
      await refreshJobs();
    } finally {
      button.disabled = false;
    }
  });
  return { refresh, open };
}
