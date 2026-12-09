import { fitNumberField } from '/fit-controls.js';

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
  const joint = $('weapon-joint'), time = $('weapon-time'), keys = $('weapon-keys'), play = $('weapon-play');
  let jobs = [], active, preview, previewPromise, frames = [], started = null, revision = 0;
  joint.replaceChildren(...Object.entries(JOINTS).map(([key, label]) => new Option(label, key)));

  function numberField(parent, id, label, minimum, maximum, value, step) {
    const input = document.createElement('input');
    Object.assign(input, { id, type: 'number', step: 'any', min: minimum, max: maximum, value });
    parent.append(fitNumberField(input, label, step));
    return input;
  }
  const grip = DEFAULT_GRIP.map((value, i) => {
    const type = i<3?'位置':i<6?'角度':'縮尺';
    return numberField(gripPanel, 'weapon-grip-'+i, type+' '+AXES[i%3],
      i<3?-2:i<6?-360:.05, i<3?2:i<6?360:5, value, i>=3&&i<6?1:.01);
  });
  const angles = AXES.map((axis, i) => numberField(anglePanel, 'weapon-angle-'+i, '回転 '+axis, -180, 180, 0, 1));
  const values = inputs => inputs.map(input => input.valueAsNumber);
  const write = (inputs, values) => inputs.forEach((input, i) => { input.value = Number(values[i].toFixed(3)); });
  const valid = inputs => inputs.every(input => input.value !== '' && input.checkValidity());
  const moment = () => Math.min(10, Math.max(0, time.valueAsNumber || 0));

  function stop() {
    started = null;
    play.textContent = '再生';
    play.setAttribute('aria-pressed', 'false');
  }

  function readPose() {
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
    write(grip, job.weaponSettings?.grip || DEFAULT_GRIP);
    time.value = '0';
    readAngles();
    renderKeys();
    preview.motionPose(readPose);
    await preview.loadWeapon(job, values(grip));
    if (ticket !== revision) return;
    active = job;
    $('weapon-glb').href = '/jobs/' + job.id + '/armor.glb';
    $('weapon-glb').download = job.name + '.glb';
    $('weapon-adjust').hidden = false;
  }

  function refresh(rows) {
    jobs = rows.filter(job => job.status === 'done' && job.part === 'weapon').reverse();
    const id = select.value;
    select.replaceChildren(new Option('選択してください', ''), ...jobs.map(row => new Option(row.name, row.id)));
    if (jobs.some(job => job.id === id)) select.value = id;
    else if (id) handle(() => open(''))();
  }

  select.onchange = handle(() => open(select.value));
  gripPanel.addEventListener('input', () => { if (valid(grip)) preview?.grip(values(grip)); });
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
    started = performance.now();
    play.textContent = '停止';
    play.setAttribute('aria-pressed', 'true');
  };
  $('weapon-save').onclick = handle(async () => {
    if (!active || !valid(grip)) return;
    const row = await api('/api/jobs/' + active.id + '/weapon-settings', { grip: values(grip), frames });
    if (active?.id === row.id) active = row;
    notice('握り位置とポーズを保存しました。');
    await refreshJobs();
  });
  $('weapon-motion-export').onclick = handle(() => {
    if (active && valid(grip)) download(active.name + '-motion.json', { version: 1, grip: values(grip), frames });
  });
  document.querySelectorAll('[data-weapon-angle]').forEach(button => {
    button.onclick = () => preview?.angle(Number(button.dataset.weaponAngle));
  });
  document.querySelectorAll('[data-weapon-zoom]').forEach(button => {
    button.onclick = () => preview?.zoom(Number(button.dataset.weaponZoom));
  });

  form.onsubmit = handle(async event => {
    event.preventDefault();
    const name = form.elements.weapon.value.trim();
    const views = Object.fromEntries(['front', 'side', 'back']
      .map(view => [view, form.elements[view].files[0]]).filter(([, file]) => file));
    if (!name || !views.front || Boolean(views.side) !== Boolean(views.back)) {
      throw new Error('正面1枚、または正面・側面・背面をすべて指定してください。');
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const images = {};
      for (const [view, file] of Object.entries(views)) images[view] = (await api('/api/image', file)).id;
      await api('/api/weapons', { name, images });
      form.reset();
      location.hash = 'history';
      notice(name + 'を生成キューに追加しました。');
      await refreshJobs();
    } finally {
      button.disabled = false;
    }
  });
  return { refresh, open };
}
