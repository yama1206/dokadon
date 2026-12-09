const $ = id => document.getElementById(id);
const parts = {
  head: '頭', body: '胴', upperArmL: '上腕 左', upperArmR: '上腕 右',
  armL: '前腕 左', armR: '前腕 右', waist: '腰', legL: '脚 左', legR: '脚 右',
};
const views = { front: '正面', side: '側面', back: '背面' };
const states = { queued: '待機中', running: '生成処理中', paused: '中断中', failed: '失敗', done: '完了' };
const defaults = [0, 0, 0, 0, 0, 0, 1, 1, 1];
const axes = ['位置 X', '位置 Y', '位置 Z', '回転 X°', '回転 Y°', '回転 Z°', '縮尺 X', '縮尺 Y', '縮尺 Z'];

function element(tag, text, value) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (value != null) node.value = value;
  return node;
}

async function api(path, body) {
  const file = body instanceof File;
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': file ? body.type : 'application/json' },
    body: file ? body : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function notice(message) {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}

function handle(fn) {
  return async event => {
    try { await fn(event); }
    catch (error) { notice(error.message); }
  };
}

function download(name, data) {
  const blob = data instanceof Blob ? data : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function navigate() {
  let id = location.hash.slice(1) || 'dashboard';
  if (!$(id)?.classList.contains('screen')) id = 'dashboard';
  document.querySelectorAll('.screen').forEach(section => { section.hidden = section.id !== id; });
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (id === 'history') renderHistory();
  if (id === 'weapon') weaponPanel.then(panel => panel.refresh(jobs)).catch(error => notice(error.message));
}
addEventListener('hashchange', navigate);

const assets = { sample: '暴角の三面図' };
let draft = {}, sample = {};
try {
  const saved = JSON.parse(localStorage.getItem('dokadonStudioArmor') || 'null');
  if (saved) {
    Object.assign(assets, saved.assets);
    draft = saved.draft;
    $('sheet-layout').value = saved.layout || 'single';
  }
} catch {}

function saveDraft() {
  localStorage.setItem('dokadonStudioArmor', JSON.stringify({ assets, draft, layout: $('sheet-layout').value }));
}

function urlFor(id) { return '/assets/' + id + '.png'; }

for (const [part, name] of Object.entries(parts)) {
  $('part').append(element('option', name, part));
  const label = element('label');
  label.className = 'check';
  const box = element('input');
  box.type = 'checkbox';
  box.value = part;
  box.checked = part === 'head';
  label.append(box, name);
  $('part-options').append(label);
}

function renderSources() {
  $('source').replaceChildren(element('option', '登録なし', ''), ...Object.entries(assets).map(([id, name]) => element('option', name, id)));
  $('asset-list').replaceChildren(...Object.entries(assets).map(([id, name]) => {
    const item = element('div', name);
    const image = element('img');
    image.src = urlFor(id);
    image.alt = name;
    image.loading = 'lazy';
    item.append(image);
    return item;
  }));
  renderCrop();
}

function selectBox(box) {
  const [x0, y0, x1, y1] = box;
  Object.assign($('crop-box').style, {
    left: x0 * 100 + '%', top: y0 * 100 + '%',
    width: (x1 - x0) * 100 + '%', height: (y1 - y0) * 100 + '%',
  });
}

function renderCrop() {
  const spec = draft[$('part').value]?.[$('view').value];
  $('crop-area').hidden = !spec;
  $('source').value = spec?.image || '';
  if (!spec) return;
  $('reference').src = urlFor(spec.image);
  selectBox(spec.box);
}

const heuristic = {
  head: [0.28, 0.0, .72, .26], body: [.28, .22, .72, .58],
  upperArmL: [.65, .23, .95, .44], upperArmR: [.05, .23, .35, .44],
  armL: [.69, .41, 1, .67], armR: [0, .41, .31, .67],
  waist: [.25, .50, .75, .71], legL: [.5, .64, .86, 1], legR: [.14, .64, .5, 1],
};

const flip = ([x0, y0, x1, y1]) => [1-x1, y0, 1-x0, y1];

function autoBox(part, view, id, layout = 'single') {
  if (id === 'sample') return [...sample[part][view].box];
  const box = heuristic[part];
  const [x0, y0, x1, y1] = view === 'back' ? flip(box) : view === 'side'
    ? [Math.max(0, box[0] > .68 ? .25 : Math.min(box[0], .33)), box[1], Math.max(box[2], .67), box[3]]
    : box;
  const index = Object.keys(views).indexOf(view);
  if (layout === 'horizontal') return [(x0 + index) / 3, y0, (x1 + index) / 3, y1];
  if (layout === 'vertical') return [x0, (y0 + index) / 3, x1, (y1 + index) / 3];
  return [x0, y0, x1, y1];
}

function assign(view, id, targets = Object.keys(parts), layout = $('sheet-layout').value) {
  for (const part of targets) {
    draft[part] ??= {};
    if (id) draft[part][view] = { image: id, box: autoBox(part, view, id, layout), layout };
    else delete draft[part][view];
  }
}

$('view').onchange = $('part').onchange = renderCrop;
$('source').onchange = () => {
  assign($('view').value, $('source').value, [$('part').value]);
  saveDraft();
  renderCrop();
};
$('sample').onclick = () => {
  draft = structuredClone(sample);
  $('armor-name').value = '暴角';
  saveDraft();
  renderCrop();
};
$('reset-crops').onclick = () => {
  for (const [part, refs] of Object.entries(draft)) {
    for (const [view, spec] of Object.entries(refs)) spec.box = autoBox(part, view, spec.image, spec.layout);
  }
  saveDraft();
  renderCrop();
};

function fileRole(file) {
  if (/front|正面/i.test(file.name)) return 'front';
  if (/side|側面/i.test(file.name)) return 'side';
  if (/back|rear|背面|後面/i.test(file.name)) return 'back';
  return '';
}

async function upload(files) {
  const ordered = [...files];
  const assigned = new Set(ordered.map(fileRole).filter(Boolean));
  const free = Object.keys(views).filter(view => !assigned.has(view));
  const layout = $('sheet-layout').value;
  for (const file of ordered) {
    const { id } = await api('/api/image', file);
    assets[id] = file.name;
    if (ordered.length === 1 && layout !== 'single') {
      for (const view of Object.keys(views)) assign(view, id);
    } else {
      const role = fileRole(file) || free.shift();
      if (role) assign(role, id, Object.keys(parts), 'single');
    }
    saveDraft();
  }
  renderSources();
  notice('画像を登録しました。方向と切り抜きの範囲を確認できます。');
}

$('uploads').onchange = handle(event => upload(event.target.files));
$('drop').ondragover = event => { event.preventDefault(); $('drop').classList.add('dragging'); };
$('drop').ondragleave = () => $('drop').classList.remove('dragging');
$('drop').ondrop = handle(event => {
  event.preventDefault();
  $('drop').classList.remove('dragging');
  return upload(event.dataTransfer.files);
});
let start, drawn;
function pointerPosition(event) {
  const rect = $('reference').getBoundingClientRect();
  return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height]
    .map(n => Math.max(0, Math.min(1, n)));
}
$('crop-area').onpointerdown = event => {
  $('crop-area').setPointerCapture(event.pointerId);
  start = pointerPosition(event);
  drawn = null;
};
$('crop-area').onpointermove = event => {
  if (!start) return;
  const [x, y] = pointerPosition(event);
  drawn = [Math.min(x, start[0]), Math.min(y, start[1]), Math.max(x, start[0]), Math.max(y, start[1])];
  selectBox(drawn);
};
$('crop-area').onpointerup = () => {
  if (drawn && drawn[2] - drawn[0] >= .005 && drawn[3] - drawn[1] >= .005) {
    draft[$('part').value][$('view').value].box = drawn;
    saveDraft();
  }
  start = drawn = null;
  renderCrop();
};
$('crop-area').onpointercancel = () => { start = drawn = null; renderCrop(); };

let jobs = [], selected, preview, previewPromise;
$('shape-mode').onchange = () => {
  const silhouette = $('shape-mode').value === 'silhouette';
  $('face-opening-option').hidden = !silhouette;
  $('low').parentElement.hidden = silhouette;
};
$('generate').onclick = handle(async () => {
  const rows = [...$('part-options').querySelectorAll(':checked')].map(box => ({ part: box.value, views: draft[box.value] || {} }));
  $('generate').disabled = true;
  try {
    await api('/api/jobs', { parts: rows, name: $('armor-name').value, low: $('low').checked,
      mode: $('shape-mode').value, faceOpening: $('face-opening').checked });
    notice(rows.length + '件を生成キューに追加しました。');
    await refreshJobs();
  } finally { $('generate').disabled = false; }
});

function metric(row) {
  const stats = row.samples || [];
  const peak = key => Math.max(0, ...stats.map(entry => entry[key] || 0));
  const fields = [];
  if (row.seconds != null) fields.push('生成 ' + row.seconds.toFixed(1) + '秒');
  if (row.triangles) fields.push(row.triangles.toLocaleString() + ' 三角形');
  if (stats.some(entry => 'gpuPercent' in entry)) {
    fields.push('GPU 最大 ' + peak('gpuPercent') + '%', 'VRAM 最大 ' + peak('vramMiB') + ' MiB');
  }
  if (stats.some(entry => 'ramMiB' in entry)) fields.push('RAM 最大 ' + peak('ramMiB') + ' MiB');
  return fields.join('　');
}

function actionButton(text, fn) {
  const button = element('button', text);
  button.type = 'button';
  button.onclick = handle(fn);
  return button;
}

function renderHistory() {
  const open = new Set([...$('jobs').querySelectorAll('details[open]')].map(node => node.dataset.job));
  $('jobs').replaceChildren(...[...jobs].reverse().map(job => {
    const card = element('article');
    card.className = 'job';
    card.append(element('strong', job.name + ' / ' + (job.part === 'weapon' ? '武器' : parts[job.part]) + ' — ' + states[job.status]));
    card.append(element('p', new Date(job.created * 1000).toLocaleString('ja-JP') + '　'
      + (job.mode === 'multiview' ? 'Hunyuan3D 三面図' : job.mode === 'silhouette' ? '三面図の輪郭' : 'Hunyuan3D 2.1') + '　' + metric(job)));
    if (job.error || job.connectionError) card.append(element('p', job.error || job.connectionError));
    const actions = element('div');
    actions.className = 'actions';
    const change = (label, action, options = {}) => actions.append(actionButton(label, async () => {
      await api('/api/jobs/' + job.id + '/' + action, options);
      await refreshJobs();
    }));
    if (job.status === 'queued' || (job.status === 'running' && job.prompt && !job.pauseRequested)) change('中断', 'pause');
    if (job.pauseRequested) card.append(element('p', '中断処理中'));
    if (job.status === 'paused') change('再開', 'resume');
    if (job.status === 'failed') {
      change('再試行', 'retry');
      if (!job.low && job.mode !== 'silhouette') change('低VRAMで再試行', 'retry', { low: true });
    }
    if (job.status === 'done') {
      if (job.part === 'weapon') actions.append(actionButton('握りと動きを調整', async () => {
        location.hash = 'weapon';
        const panel = await weaponPanel;
        panel.refresh(jobs);
        await panel.open(job.id);
      }));
      else actions.append(actionButton('装着して確認', async () => {
        location.hash = 'armor';
        $('finished').value = job.id;
        await showArmor(job.id);
      }));
      if (job.mode === 'silhouette') change('再生成', 'retry');
      else change('別シードで再生成', 'retry', { newSeed: true });
    }
    if (actions.childNodes.length) card.append(actions);
    for (const [view, label] of Object.entries(views)) {
      if (job.views && !job.views.includes(view)) continue;
      const link = element('a', label + ' PNG');
      link.href = '/jobs/' + job.id + '/' + view + '.png';
      link.download = view + '.png';
      card.append(link, '　');
    }
    if (job.attempts.length || job.samples?.length) {
      const details = element('details');
      details.dataset.job = job.id;
      details.open = open.has(job.id);
      details.append(element('summary', '試行と計測ログ'));
      for (const attempt of job.attempts) details.append(element('p', states[attempt.status] + '　' + metric(attempt) + '　' + (attempt.error || '')));
      details.append(actionButton('計測ログを保存', () => download(job.id + '.json', job)));
      card.append(details);
    }
    return card;
  }));
  if (!jobs.length) $('jobs').append(element('p', '生成履歴はありません。'));
}

async function refreshJobs() {
  jobs = await api('/api/jobs');
  if (!$('weapon').hidden) (await weaponPanel).refresh(jobs);
  const id = $('finished').value;
  $('finished').replaceChildren(element('option', '生成結果を選択', ''), ...jobs.filter(job => job.status === 'done' && job.part !== 'weapon')
    .reverse().map(job => element('option', job.name + ' / ' + parts[job.part], job.id)));
  if ([...$('finished').options].some(option => option.value === id)) $('finished').value = id;
  else if (selected) {
    selected = null;
    $('fit').hidden = true;
  }
  $('queue-summary').textContent = '待機・処理中 ' + jobs.filter(job => ['queued', 'running'].includes(job.status)).length + '件';
  if (!$('history').hidden) renderHistory();
}

const controls = axes.map((axis, index) => {
  const label = element('label', axis);
  const input = element('input', null, defaults[index]);
  input.type = 'number';
  input.required = true;
  input.step = index >= 3 && index < 6 ? '1' : '0.01';
  if (index < 3) { input.min = '-2'; input.max = '2'; }
  if (index >= 6) { input.min = '0.05'; input.max = '5'; }
  label.append(input);
  $('fit-values').append(label);
  return input;
});
const transform = () => controls.map(control => control.valueAsNumber);
function refreshFit() {
  const values = transform();
  if (values.every(Number.isFinite) && values.slice(6).every(n => n > 0)) {
    preview?.transform(values, $('covers-face').checked);
  }
}
function setFit(values, coversFace) {
  controls.forEach((control, index) => { control.value = values[index]; });
  $('covers-face').checked = coversFace;
  refreshFit();
}
$('fit').oninput = refreshFit;

async function showArmor(id) {
  const job = jobs.find(item => item.id === id && item.status === 'done');
  selected = job;
  $('equip-batch').disabled = !job;
  $('fit').hidden = true;
  if (!job) {
    $('viewport').hidden = true;
    $('preview-message').textContent = '生成結果を選択してください。';
    return;
  }
  $('preview-message').textContent = '素体と防具を読み込み中…';
  $('viewport').hidden = false;
  previewPromise ??= import('/preview.js').then(module => module.makePreview($('viewport')))
    .catch(error => { previewPromise = null; throw error; });
  try {
    preview = await previewPromise;
    if (selected !== job) return;
    await preview.load(job, $('keep-parts').checked);
    if (selected !== job) return;
    setFit(job.transform || defaults, !!job.coversFace);
    $('covers-face').parentElement.hidden = job.part !== 'head';
    $('glb-download').href = '/jobs/' + job.id + '/armor.glb';
    $('glb-download').download = job.part + '.glb';
    $('fitted-download').disabled = false;
    $('fit').hidden = false;
    $('preview-message').textContent = '装着済み。ドラッグで回転、ホイールで拡大・縮小。';
  } catch (error) {
    $('preview-message').textContent = '装着プレビューを開けませんでした。' + error.message;
    $('glb-download').href = '/jobs/' + job.id + '/armor.glb';
    $('glb-download').download = job.part + '.glb';
    $('fitted-download').disabled = true;
    setFit(job.transform || defaults, !!job.coversFace);
    $('fit').hidden = false;
  }
}
$('finished').onchange = handle(event => showArmor(event.target.value));
$('equip-batch').onclick = handle(async () => {
  if (!preview || !selected) return;
  const job = selected;
  const batch = jobs.filter(item => item.status === 'done' && item.batch === job.batch && item.id !== job.id);
  $('equip-batch').disabled = true;
  try {
    for (const item of batch) {
      if (selected !== job) return;
      await preview.load(item, true);
    }
    if (selected === job) {
      await preview.load(job, true);
      refreshFit();
      $('preview-message').textContent = '同じバッチの完了済み部位を装着しました。';
    }
  } finally { $('equip-batch').disabled = !selected; }
});
$('clear-preview').onclick = () => {
  preview?.clear();
  $('finished').value = '';
  showArmor('');
};
$('pose').onchange = event => preview?.pose(event.target.value);
document.querySelectorAll('[data-angle]').forEach(button => { button.onclick = () => preview?.angle(Number(button.dataset.angle)); });
$('fit-reset').onclick = () => setFit(defaults, false);
$('fit').onsubmit = handle(async event => {
  event.preventDefault();
  await api('/api/jobs/' + selected.id + '/fit', { transform: transform(), coversFace: $('covers-face').checked });
  notice('装着設定を保存しました。');
  await refreshJobs();
});
$('fit-download').onclick = () => download(selected.part + '.fit.json', {
  part: selected.part, fit: selected.fit, transform: transform(), coversFace: $('covers-face').checked,
});
$('fitted-download').onclick = handle(() => download(selected.part + '-fitted.glb', preview.exportFitted()));
$('fit-import').onchange = handle(async event => {
  const file = event.target.files[0];
  if (!file) return;
  const data = JSON.parse(await file.text());
  if (data.part !== selected.part || data.transform?.length !== defaults.length ||
      !data.transform.every(Number.isFinite) || data.transform.slice(6).some(n => n < .05 || n > 5)) {
    throw new Error('選択中の部位に対応した装着設定を選んでください');
  }
  setFit(data.transform, !!data.coversFace);
  event.target.value = '';
});

async function refreshStatus() {
  const status = await api('/api/status');
  const gpu = status.gpu;
  $('engine').textContent = status.online ? 'ComfyUI 接続済み' : 'ComfyUI 起動待ち';
  $('resources').textContent = [
    gpu.gpuPercent == null ? '' : 'GPU ' + gpu.gpuPercent + '%',
    gpu.vramMiB == null ? '' : 'VRAM ' + gpu.vramMiB + ' / ' + gpu.vramTotalMiB + ' MiB',
    gpu.ramMiB == null ? '' : 'RAM ' + gpu.ramMiB + ' MiB',
  ].filter(Boolean).join('　') || '使用量を取得できません';
}

const stageForm = $('stage-form');
const themes = ['草原', '森林', '沼地', '水辺', '洞窟', '火山', '雪山', '地下墓地'];
const enumColors = { tree: '#8cdc83', rock: '#ebbe80', obstacle: '#ef806c', enemy: '#f3a9a9', boss: '#e56cd0' };
let stageId = '', stageProps = [], stageTemplates = [], stageRows = [];
const stageMap = $('stage-map'), ctx = stageMap.getContext('2d');
const width = stageMap.width, height = stageMap.height;
const background = new Image();
let backgroundPath = '';

function stageData() {
  const data = Object.fromEntries(new FormData(stageForm));
  return { ...data, id: stageId, length: Number(data.length), relief: Number(data.relief), props: stageProps,
    pool: data.pool.trim().split(/\s+/).filter(Boolean), template: Number(data.template), background: Number(data.background) };
}

function refreshStageList() {
  $('stage-list').replaceChildren(element('option', '新規ステージ', ''), ...stageRows.map(row => element('option', row.name, row.id)));
  $('stage-list').value = stageId;
}

function loadStage(row) {
  stageId = row?.id || '';
  stageProps = structuredClone(row?.props || []);
  const fields = row || { name: '', theme: '草原', desc: '', unlock: '', length: 1800, relief: 18,
    weather: '晴れ', time: '昼', background: 1, pool: [], boss: '', condition: '', reward: '', template: 1 };
  for (const [name, value] of Object.entries(fields)) {
    const input = stageForm.elements.namedItem(name);
    if (!input) continue;
    input.value = name === 'pool' ? value.join(' ') : value;
  }
  refreshStageList();
  renderStage();
}

function pointY(x, relief) {
  return height * .76 + Math.sin(x * Math.PI * 5) * relief * .52 + Math.sin(x * Math.PI * 11) * relief * .13;
}

function renderStage() {
  const data = stageData();
  $('spawn-options').replaceChildren(...data.pool.map(id => element('option', id, id)));
  const template = stageTemplates[data.template - 1];
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, template?.sky[0] || '#688599');
  sky.addColorStop(1, template?.sky[1] || '#c7e2e8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const path = data.background ? '/img/bg/stage' + data.background + '_far.png' : '';
  if (path !== backgroundPath) {
    backgroundPath = path;
    background.src = path || 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
  }
  if (path && background.complete && background.naturalWidth > 1) ctx.drawImage(background, 0, 0, width, height);
  ctx.fillStyle = data.time === '夜' ? '#10173788' : data.time === '夕方' ? '#a2442d30' : '#0000';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = template?.ground || '#44533d';
  ctx.beginPath();
  ctx.moveTo(0, pointY(0, data.relief));
  for (let x = 0; x <= width; x += 8) ctx.lineTo(x, pointY(x / width, data.relief));
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();
  if (data.weather !== '晴れ') {
    ctx.fillStyle = data.weather === '霧' ? '#dde9ef55' : '#dce9ef90';
    if (data.weather === '霧') ctx.fillRect(0, height * .25, width, height * .48);
    else for (let i = 0; i < 95; i++) {
      const x = i * 103 % width, y = i * 37 % height;
      ctx.fillRect(x, y, data.weather === '雪' ? 3 : 1, data.weather === '雪' ? 3 : 10);
    }
  }
  $('props-list').replaceChildren(...stageProps.map((prop, i) => {
    const x = prop.x * width;
    ctx.fillStyle = enumColors[prop.kind] || '#fff';
    ctx.beginPath();
    ctx.arc(x, pointY(prop.x, data.relief) - 12, 7, 0, 7);
    ctx.fill();
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(i + 1, x + 10, pointY(prop.x, data.relief) - 14);
    const name = { tree: '樹木', rock: '岩', obstacle: '障害物', enemy: '雑魚', boss: 'ボス' }[prop.kind];
    const item = element('li', [name, prop.enemy, Math.round(prop.x * data.length)].filter(value => value != null).join('　'));
    item.append(actionButton('削除', () => { stageProps.splice(i, 1); renderStage(); }));
    return item;
  }));
}

async function initStage() {
  stageTemplates = (await import('/stage-templates.js')).STAGES;
  stageTemplates.forEach((row, index) => {
    stageForm.elements.template.append(element('option', row.name, index + 1));
    if (index < 4) stageForm.elements.background.append(element('option', row.name, index + 1));
  });
  stageForm.elements.background.append(element('option', '背景画像なし', 0));
  stageRows = await api('/api/stages');
  loadStage();
}
background.onload = renderStage;
$('stage-list').onchange = event => loadStage(stageRows.find(row => row.id === event.target.value));
$('stage-copy').onclick = () => {
  const data = stageData();
  loadStage({ ...data, id: '', name: data.name ? data.name + '（複製）' : '新しいステージ' });
};
stageForm.elements.template.onchange = () => {
  const i = Number(stageForm.elements.template.value) - 1;
  const template = stageTemplates[i];
  stageForm.elements.theme.value = themes[i];
  stageForm.elements.background.value = i < 4 ? i + 1 : 0;
  stageForm.elements.pool.value = [...new Set(template.pool)].join(' ');
  stageForm.elements.boss.value = template.boss;
  stageForm.elements.reward.value = template.mats.slice(0, 3).join('、');
  renderStage();
};
stageForm.oninput = renderStage;
stageMap.onclick = event => {
  if (stageProps.length >= 100) return notice('配置物は100個まで追加できます。');
  const box = stageMap.getBoundingClientRect();
  const kind = $('prop-kind').value;
  const data = stageData();
  const enemy = kind === 'boss' ? data.boss.trim() : kind === 'enemy' ? $('spawn-id').value.trim() || data.pool[0] : undefined;
  if ((kind === 'enemy' || kind === 'boss') && !enemy) return notice('配置する敵のIDを指定してください。');
  if (kind === 'boss') stageProps = stageProps.filter(prop => prop.kind !== 'boss');
  stageProps.push({ kind, enemy, x: Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) });
  renderStage();
};
$('props-clear').onclick = () => { stageProps = []; renderStage(); };
$('props-auto').onclick = () => {
  const data = stageData();
  const template = stageTemplates[data.template - 1];
  const kind = ['tree', 'pine'].includes(template?.prop) ? 'tree' : 'rock';
  const count = Math.max(2, Math.min(12, Math.round(data.length / 380)));
  const scenery = Array.from({ length: count }, (_, i) => ({ kind, x: (i + 1) / (count + 1) }));
  stageProps = [...stageProps.filter(prop => prop.kind === 'enemy' || prop.kind === 'boss'), ...scenery].slice(0, 100);
  renderStage();
};
$('stage-export').onclick = () => {
  if (stageForm.reportValidity()) download('dokadon-stage.json', { schemaVersion: 1, ...stageData() });
};
stageForm.onsubmit = handle(async event => {
  event.preventDefault();
  const row = await api('/api/stages', stageData());
  stageRows = await api('/api/stages');
  loadStage(row);
  notice('ステージ案を保存しました。');
});

const weaponPanel = import('/weapon.js').then(module => module.setupWeapon({ $, api, handle, notice, refreshJobs, download }));
navigate();
handle(async () => {
  sample = await api('/api/sample');
  $('sample').disabled = false;
  renderSources();
})();
handle(initStage)();
handle(refreshJobs)();
handle(refreshStatus)();
setInterval(() => { refreshJobs().catch(() => {}); }, 4000);
setInterval(() => { refreshStatus().catch(() => { $('engine').textContent = 'Studioへの接続を確認中'; }); }, 8000);
