import { fitNumberField } from '/fit-controls.js';
import { WEAPON_TYPES } from '/lib/jsm/dokadon/weapon-types.js';
const $ = id => document.getElementById(id);
for (const screen of [$('preview'), $('weapon')]) {
  screen.addEventListener('contextmenu', event => {
    if (!event.target.closest('input, textarea, [contenteditable="true"]')) event.preventDefault();
  });
}
const parts = {
  head: '頭', body: '胴', upperArmL: '上腕 左', upperArmR: '上腕 右',
  armL: '前腕 左', armR: '前腕 右', waist: '腰', legL: '脚 左', legR: '脚 右',
};
const jobPart = job => job.part === 'boss' ? 'ボス' : job.part === 'weapon' ? (job.weaponType || '武器') : parts[job.part];
const views = { front: '正面', side: '側面', back: '背面' };
const states = { queued: '待機中', running: '生成処理中', paused: '中断中', failed: '失敗', done: '完了', deleting: '削除中' };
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

const stopStudio = $('stop-studio');
stopStudio.hidden = !['127.0.0.1', 'localhost'].includes(location.hostname);
stopStudio.onclick = handle(async () => {
  stopStudio.disabled = true;
  try {
    await api('/api/shutdown', {});
    notice('Studioを終了しました。開き直すにはデスクトップのショートカットを使ってください。');
  } catch (error) {
    stopStudio.disabled = false;
    throw error;
  }
});

let studioInstance;
let restartingStudio = false;

async function checkStudioInstance() {
  if (restartingStudio || document.hidden) return;
  const status = await api('/api/alive').catch(() => null);
  if (!status?.instance || restartingStudio) return;
  if (studioInstance && status.instance !== studioInstance) {
    location.reload();
    return;
  }
  studioInstance = status.instance;
}
checkStudioInstance();
setInterval(checkStudioInstance, 4000);
document.addEventListener('visibilitychange', checkStudioInstance);

const restartStudio = $('restart-studio');
restartStudio.onclick = handle(async () => {
  restartingStudio = true;
  restartStudio.disabled = true;
  stopStudio.disabled = true;
  try {
    const {instance, availableVersion} = await api('/api/restart', {});
    notice('PC側のStudioを再起動中です。');
    for (let attempt = 0; attempt < 25; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      const status = await api('/api/alive').catch(() => null);
      if (status?.instance && status.instance !== instance) {
        if (availableVersion && status.version !== availableVersion && status.version !== status.availableVersion) {
          throw new Error('再起動後も更新版に接続できませんでした。');
        }
        location.reload();
        return;
      }
    }
    throw new Error('Studioの再起動を確認できませんでした。接続を確認して再読み込みしてください。');
  } finally {
    restartingStudio = false;
    restartStudio.disabled = false;
    stopStudio.disabled = false;
  }
});

function download(name, data) {
  const blob = data instanceof Blob ? data : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let bossEditor, updateBossJobs, paintEditor;
$('boss-paint').addEventListener('toggle', () => {
  if (!$('boss-paint').open) return;
  paintEditor ||= import('/boss-paint.js').then(({mountBossPaint}) => mountBossPaint({api})).catch(error => {
    paintEditor = null;
    $('boss-paint-status').textContent = error.message;
  });
});
let hunter2dPanel = null;
function navigate() {
  let id = location.hash.slice(1) || 'dashboard';
  if (!$(id)?.classList.contains('screen')) id = 'dashboard';
  document.querySelectorAll('.screen').forEach(section => { section.hidden = section.id !== id; });
  $('push-controls').hidden = id !== 'settings';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (id === 'history') renderHistory();
  if (id === 'monster') {
    renderBossResults();
    loadBossRegistrations().catch(error=>notice(error.message));
    bossEditor ||= import('/boss-editor.js').then(({ mountBossEditor }) => {
      updateBossJobs = mountBossEditor({ api, notice, refreshJobs });
      updateBossJobs(jobs);
    }).catch(error => {
      bossEditor = null;
      notice(error.message);
    });
  }
  if (id === 'hunter2d') {
    hunter2dPanel ||= import('/hunter2d.js').then(({ mountHunter2d }) => mountHunter2d($('hunter2d'), { notice }))
      .catch(error => { hunter2dPanel = null; notice(error.message); });
  }
  if (id === 'weapon') weaponPanel.then(panel => panel.refresh(jobs)).catch(error => notice(error.message));
}
addEventListener('hashchange', navigate);

const assets = { sample: '暴角の三面図' };
const detectedCrops = {};
const sheetDrafts = {};
let draft = {}, sample = {};
let activeSheet = '';
try {
  const saved = JSON.parse(localStorage.getItem('dokadonStudioArmor') || 'null');
  if (saved) {
    Object.assign(assets, saved.assets);
    Object.assign(detectedCrops, saved.detectedCrops);
    Object.assign(sheetDrafts, saved.sheetDrafts);
    draft = saved.draft;
    activeSheet = saved.activeSheet || '';
    $('sheet-layout').value = saved.layout || 'single';
    $('unlit').checked = !!saved.unlit;
    $('shape-mode').value = saved.shapeMode || 'multiview';
  }
} catch {}

function saveDraft() {
  localStorage.setItem('dokadonStudioArmor', JSON.stringify({
    assets, draft, detectedCrops, sheetDrafts, activeSheet, layout: $('sheet-layout').value,
    unlit: $('unlit').checked, shapeMode: $('shape-mode').value,
  }));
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
  $('sheet-picker').replaceChildren(element('option', '選択してください', ''),
    ...Object.keys(detectedCrops).map(id => element('option', assets[id], id)));
  $('sheet-picker').value = activeSheet;
  $('sheet-picker-label').hidden = !Object.keys(detectedCrops).length;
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
  if (detectedCrops[id]?.[part]?.[view]) return [...detectedCrops[id][part][view]];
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
  rememberSheet();
  activeSheet = '';
  $('sheet-picker').value = '';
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

function rememberSheet() {
  if (activeSheet) sheetDrafts[activeSheet] = { refs: draft, name: $('armor-name').value };
}

function openSheet(id) {
  rememberSheet();
  activeSheet = id;
  const saved = sheetDrafts[id];
  draft = saved?.refs || {};
  $('armor-name').value = saved?.name ?? assets[id].replace(/\.[^.]+$/, '');
  $('sheet-layout').value = 'parts';
  if (!saved) for (const view of Object.keys(views)) assign(view, id);
  $('shape-mode').value = 'multiview';
  updateShapeOptions();
  $('part-options').querySelectorAll('input').forEach(box => { box.checked = true; });
  saveDraft();
  renderSources();
}

$('sheet-picker').onchange = event => {
  if (event.target.value) openSheet(event.target.value);
};

async function upload(files) {
  const ordered = [...files];
  const assigned = new Set(ordered.map(fileRole).filter(Boolean));
  const free = Object.keys(views).filter(view => !assigned.has(view));
  const layout = $('sheet-layout').value;
  if (layout === 'parts') {
    const imported = [];
    const errors = [];
    for (const file of ordered) {
      try {
        const { id, crops } = await api('/api/image?layout=parts', file);
        if (!crops) throw new Error('部位の自動切り抜きを使うにはStudioを再起動してください。');
        assets[id] = file.name;
        detectedCrops[id] = crops;
        imported.push(id);
        saveDraft();
      } catch (error) {
        errors.push(file.name + '：' + error.message);
      }
    }
    if (imported.length) openSheet(imported[0]);
    notice([imported.length ? imported.length + '枚を登録しました。各画像に9メッシュ分の切り抜きと背景透過を設定しました。' : '', ...errors].filter(Boolean).join(' '));
    return;
  }
  if (ordered.length === 1) {
    const [file] = ordered;
    const { id, crops } = await api('/api/image?layout=auto', file);
    assets[id] = file.name;
    if (crops) {
      detectedCrops[id] = crops;
      openSheet(id);
      notice('部位別の三面図を検出し、9部位の切り抜きを設定しました。');
      return;
    }
    rememberSheet();
    activeSheet = '';
    if (layout !== 'single') {
      for (const view of Object.keys(views)) assign(view, id);
    } else {
      const role = fileRole(file) || free.shift();
      if (role) assign(role, id, Object.keys(parts), 'single');
    }
    saveDraft();
  } else {
    rememberSheet();
    activeSheet = '';
    for (const file of ordered) {
      const { id } = await api('/api/image', file);
      assets[id] = file.name;
      const role = fileRole(file) || free.shift();
      if (role) assign(role, id, Object.keys(parts), 'single');
      saveDraft();
    }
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
function updateShapeOptions() {
  const silhouette = $('shape-mode').value === 'silhouette';
  $('face-opening-option').hidden = !silhouette;
  $('low').parentElement.hidden = silhouette;
}
updateShapeOptions();
$('shape-mode').onchange = () => { updateShapeOptions(); saveDraft(); };
$('unlit').onchange = saveDraft;
$('quick-armor').onsubmit = handle(async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const boss = form.elements.boss.value.trim();
  const file = form.elements.sheet.files[0];
  if (!boss || !file) throw new Error('ボス名と部位別の三面図を入れてください。');
  const button = $('quick-generate');
  if (button.disabled) return;
  button.disabled = true;
  notice('三面図から9部位を切り分けています。');
  try {
    const { id, crops } = await api('/api/image?layout=parts', file);
    const rows = Object.keys(parts).map(part => ({
      part,
      views: Object.fromEntries(Object.keys(views).map(view => [view, { image: id, box: crops[part][view] }])),
    }));
    const name = boss + 'の防具';
    await api('/api/jobs', { parts: rows, name, mode: 'multiview' });
    assets[id] = file.name;
    detectedCrops[id] = crops;
    openSheet(id);
    $('armor-name').value = name;
    saveDraft();
    form.reset();
    location.hash = 'history';
    notice(name + 'の9部位を生成キューに追加しました。');
    await refreshJobs();
  } finally {
    button.disabled = false;
  }
});
$('generate').onclick = handle(async () => {
  const rows = [...$('part-options').querySelectorAll(':checked')].map(box => ({ part: box.value, views: draft[box.value] || {} }));
  $('generate').disabled = true;
  try {
    await api('/api/jobs', { parts: rows, name: $('armor-name').value, low: $('low').checked,
      mode: $('shape-mode').value, faceOpening: $('face-opening').checked, unlit: $('unlit').checked });
    notice(rows.length + '件を生成キューに追加しました。');
    await refreshJobs();
  } finally { $('generate').disabled = false; }
});

function metric(row) {
  const stats = row.samples || [];
  const peak = key => Math.max(0, ...stats.map(entry => entry[key] || 0));
  const fields = [];
  if (row.status === 'running' && row.started) {
    fields.push('経過 ' + Math.max(0, Math.floor(Date.now()/1000 - row.started)) + '秒');
    const current = stats.at(-1);
    if (current?.vramMiB != null) fields.push('VRAM 現在 ' + current.vramMiB + ' MiB');
  } else if (row.seconds != null) fields.push('生成 ' + row.seconds.toFixed(1) + '秒');
  if (row.cached) fields.push('生成済みモデルを再利用');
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

const historySelection = new Set();
let deletingHistory = false;
const canDeleteHistory = job => job.status !== 'running' && !job.inDraft && !job.inBoss;

function updateHistorySelection() {
  const eligible = jobs.filter(canDeleteHistory);
  const all = $('history-select-all');
  const count = historySelection.size;
  all.disabled = deletingHistory || !eligible.length;
  all.checked = count > 0 && count === eligible.length;
  all.indeterminate = count > 0 && !all.checked;
  $('history-delete').disabled = deletingHistory || count === 0;
  $('history-selected-count').textContent = count + '件選択';
}

$('history-select-all').onchange = event => {
  historySelection.clear();
  if (event.target.checked) jobs.filter(canDeleteHistory).forEach(job => historySelection.add(job.id));
  renderHistory();
};
$('history-delete').onclick = handle(async () => {
  const selectedJobs = jobs.filter(job => historySelection.has(job.id) && canDeleteHistory(job));
  if (deletingHistory || !selectedJobs.length || !window.confirm(selectedJobs.length +
      '件の生成履歴・GLB・切り抜き画像をPCから削除します。元の画像と共有キャッシュは残ります。')) return;
  deletingHistory = true;
  renderHistory();
  try {
    const result = await api('/api/jobs/delete', { ids: selectedJobs.map(job => job.id), confirmed: true });
    result.deleted.forEach(id => historySelection.delete(id));
    const failures = result.failed.map(({ id, error }) => {
      const job = selectedJobs.find(row => row.id === id);
      return job.name + ' / ' + jobPart(job) + ' — ' + error;
    });
    notice([result.deleted.length + '件削除しました。', ...failures].join(' '));
  } finally {
    deletingHistory = false;
    renderHistory();
    await refreshJobs();
  }
});

function renderHistory() {
  const batches = new Map();
  for (const job of jobs) {
    if (job.status !== 'done') continue;
    if (!batches.has(job.batch)) batches.set(job.batch, []);
    batches.get(job.batch).push(job);
  }
  $('history-batches').replaceChildren(...[...batches.values()].reverse()
    .filter(batch => Object.keys(parts).every(part => batch.some(job => job.part === part)))
    .map(batch => {
      const job = batch[0];
      const card = element('article');
      card.className = 'job';
      const actions = element('div');
      actions.className = 'actions';
      actions.append(actionButton('一式を装着して確認', async () => {
        await openArmorPreview(job.id);
        await $('equip-batch').onclick();
      }), actionButton('ゲームへ登録', async () => (await contentPanel).registerBatch(job.batch,job.name)));
      card.append(element('strong',job.name),actions);
      return card;
    }));

  const eligible = new Set(jobs.filter(canDeleteHistory).map(job => job.id));
  for (const id of historySelection) if (!eligible.has(id)) historySelection.delete(id);
  updateHistorySelection();
  const open = new Set([...$('jobs').querySelectorAll('details[open]')].map(node => node.dataset.job));
  $('jobs').replaceChildren(...[...jobs].reverse().map(job => {
    const card = element('article');
    card.className = 'job';
    const label = element('label');
    label.className = 'check job-select';
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = historySelection.has(job.id);
    checkbox.disabled = deletingHistory || !eligible.has(job.id);
    checkbox.onchange = () => {
      if (checkbox.checked) historySelection.add(job.id);
      else historySelection.delete(job.id);
      updateHistorySelection();
    };
    label.append(checkbox, element('strong', job.name + ' / ' + jobPart(job) + ' — ' + states[job.status]));
    card.append(label);
    card.append(element('p', new Date(job.created * 1000).toLocaleString('ja-JP') + '　'
      + (({ silhouette: '三面図の輪郭', multiview: 'Hunyuan3D 2.0 マルチビュー' }[job.mode] || 'Hunyuan3D 2.1')) + '　' + metric(job)));
    if (job.error || job.connectionError) card.append(element('p', job.error || job.connectionError));
    const actions = element('div');
    actions.className = 'actions';
    const change = (label, action, options = {}) => actions.append(actionButton(label, async () => {
      await api('/api/jobs/' + job.id + '/' + action, options);
      await refreshJobs();
    }));
    if (job.status === 'queued' || (job.status === 'running' && job.prompt && !job.pauseRequested)) change('中断', 'pause');
    if (job.inDraft) card.append(element('p', '防具の下書きで使用中'));
    if (job.inBoss) card.append(element('p', 'ボス工房で使用中'));
    if (job.pauseRequested) card.append(element('p', '中断処理中'));
    if (job.status === 'paused' && (job.part !== 'boss' || job.views?.includes('top'))) change('再開', 'resume');
    if (job.status === 'failed' && (job.part !== 'boss' || job.views?.includes('top'))) {
      change('再試行', 'retry');
      if (!job.low && job.mode !== 'silhouette') change('低VRAMで再試行', 'retry', { low: true });
    }
    if (job.status === 'done') {
      if (job.part === 'boss') {
        if (!job.bossComponent && !job.inBoss) actions.append(...bossLinks(job));
      }
      else if (job.part === 'weapon') actions.append(actionButton('握りと動きを調整', async () => {
        location.hash = 'weapon';
        const panel = await weaponPanel;
        panel.refresh(jobs);
        await panel.open(job.id);
      }));
      else actions.append(actionButton('装着して確認', () => openArmorPreview(job.id)));
      if (!job.inBoss && (job.part !== 'boss' || job.views?.includes('top'))) {
        if (job.mode === 'silhouette') change('再生成', 'retry');
        else change('別シードで再生成', 'retry', { newSeed: true });
      }
    }
    if (eligible.has(job.id)) {
      actions.append(actionButton(job.status === 'deleting' ? '削除を再試行' : '削除', async () => {
        if (!window.confirm(job.name + ' / ' + jobPart(job) +
          '\n生成履歴・GLB・切り抜き画像をPCから削除します。元の画像と共有キャッシュは残ります。')) return;
        try {
          await api('/api/jobs/' + job.id + '/delete', { confirmed: true });
          notice('生成履歴とPC上の生成ファイルを削除しました。');
        } finally { await refreshJobs(); }
      }));
    }
    if (actions.childNodes.length) card.append(actions);
    for (const [view, label] of Object.entries({...views, top:'真上'})) {
      if (view === 'top' && !job.views?.includes(view)) continue;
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

function bossLinks(job) {
  const links = [['動きを確認', '&bossPreview=1'], ['3Dで試遊', '']].map(([label, query]) => {
    const link = element('a', label);
    link.className = 'button';
    link.href = '/trial/hunt3d.html?boss=' + encodeURIComponent(job.id) + query;
    return link;
  });
  links.push(actionButton('ゲームに登録', () => openBossRegistration(job)));
  return links;
}

const bossRegistration = { options: [], job: null, busy: false };
const bossRegisterDialog = $('boss-register-dialog');
const bossRegisterEnemy = $('boss-register-enemy');
const bossRegisterReplace = $('boss-register-replace');

async function loadBossRegistrations() {
  bossRegistration.options = await api('/api/boss-registration');
  const registered = bossRegistration.options.filter(row=>row.registered);
  $('registered-boss-panel').hidden = !registered.length;
  $('registered-boss-links').replaceChildren(...registered.map(row=>{
    const link = element('a',row.name);
    link.className='button';
    link.href='/trial/hunt3d.html?enemy='+encodeURIComponent(row.id);
    return link;
  }));
}

function registrationControls() {
  const target = bossRegistration.options.find(row=>row.id===bossRegisterEnemy.value);
  $('boss-register-replace-label').hidden = !target?.registered;
  $('boss-register-submit').disabled = bossRegistration.busy || !bossRegistration.job ||
    !target || (target.registered && !bossRegisterReplace.checked);
  bossRegisterEnemy.disabled = bossRegistration.busy;
  bossRegisterReplace.disabled = bossRegistration.busy;
  $('boss-register-close').disabled = bossRegistration.busy;
}

async function openBossRegistration(job) {
  await loadBossRegistrations();
  bossRegistration.job=job;
  $('boss-register-model').textContent='モデル ' + job.name;
  $('boss-register-message').textContent='';
  $('boss-register-play').hidden=true;
  bossRegisterReplace.checked=false;
  bossRegisterEnemy.replaceChildren(new Option('ボスを選択',''),...bossRegistration.options.map(row=>
    new Option(row.name+(row.registered?'（登録済み）':''),row.id)));
  registrationControls();
  if (!bossRegisterDialog.open) bossRegisterDialog.showModal();
}

bossRegisterEnemy.onchange=()=>{bossRegisterReplace.checked=false; registrationControls();};
bossRegisterReplace.onchange=registrationControls;
$('boss-register-close').onclick=()=>bossRegisterDialog.close();
bossRegisterDialog.oncancel=event=>{if(bossRegistration.busy) event.preventDefault();};
$('boss-register-form').onsubmit=handle(async event=>{
  event.preventDefault();
  const target=bossRegistration.options.find(row=>row.id===bossRegisterEnemy.value);
  if (!target || !bossRegistration.job || bossRegistration.busy) return;
  const message=$('boss-register-message');
  bossRegistration.busy=true;
  registrationControls();
  try {
    const result=await api('/api/boss-registration',{
      enemy:target.id,revision:target.revision,job:bossRegistration.job.id,replace:bossRegisterReplace.checked,
    });
    const link=$('boss-register-play');
    link.href='/trial/hunt3d.html?enemy='+encodeURIComponent(result.id);
    link.hidden=false;
    message.textContent=result.name+'を登録しました。';
    bossRegistration.job=null;
    await loadBossRegistrations();
  } catch (error) {
    message.textContent=error.message;
  } finally {
    bossRegistration.busy=false;
    registrationControls();
  }
});



const retextureModel = $('boss-retexture-model');
const retextureBoundary = $('boss-retexture-boundary');
let retextureBusy = false;
function retexturePreview() {
  const model = jobs.find(job=>job.id===retextureModel.value);
  $('boss-retexture-guide').hidden = !model;
  $('boss-retexture-submit').disabled = $('boss-retexture-auto').disabled = retextureBusy || !model;
  retextureModel.disabled = retextureBusy;
  if (!model) return;
  const image = $('boss-retexture-side');
  const url = '/jobs/'+model.id+'/side.webp?attempt='+model.attempt;
  if (image.getAttribute('src')!==url) image.src=url;
  $('boss-retexture-line').style.left=retextureBoundary.value+'%';
}
function listRetextureModels(preferred = retextureModel.value) {
  const rows = jobs.filter(job=>job.part==='boss' && !job.bossComponent && job.status==='done' && job.views?.includes('top')).reverse();
  const ids = rows.map(job=>job.id).join(' ');
  if (retextureModel.dataset.ids!==ids) {
    retextureModel.dataset.ids=ids;
    retextureModel.replaceChildren(new Option('全身ボスを選択',''),...rows.map(job=>new Option(job.name,job.id)));
    retextureModel.value=rows.some(job=>job.id===preferred)?preferred:'';
  }
  retexturePreview();
}
retextureModel.onchange=()=>{
  const model = jobs.find(job=>job.id===retextureModel.value);
  retextureBoundary.value=Math.round((model?.detectedHeadBoundary ?? .32)*100);
  retexturePreview();
};
retextureBoundary.oninput=retexturePreview;
async function retexture(headBoundary) {
  if (!retextureModel.value || retextureBusy) return;
  retextureBusy=true;
  const output=$('boss-retexture-status');
  output.textContent='色を貼り直しています。';
  retexturePreview();
  try {
    const job=await api('/api/jobs/'+retextureModel.value+'/retexture',{headBoundary});
    await refreshJobs();
    retextureModel.value=job.id;
    retextureModel.onchange();
    output.replaceChildren('貼り直したモデルを保存しました。 ',...bossLinks(job));
  } catch (error) {
    output.textContent=error.message;
  } finally {
    retextureBusy=false;
    retexturePreview();
  }
}
$('boss-retexture').onsubmit=event=>{event.preventDefault(); retexture(+retextureBoundary.value/100);};
$('boss-retexture-auto').onclick=()=>retexture(null);

function renderBossResults() {
  listRetextureModels();
  const cards = jobs.filter(job => job.part === 'boss' && !job.bossComponent && !job.inBoss).reverse().map(job => {
    const row = element('div');
    row.className = 'actions';
    const summary = [states[job.status], metric(job)].filter(Boolean).join(' · ');
    row.append(element('strong', job.name), element('span', summary));
    if (job.status === 'done') row.append(...bossLinks(job));
    else {
      const link = element('a', '生成履歴を見る');
      link.href = '#history';
      row.append(link);
    }
    if (job.status === 'failed' && job.error) row.append(element('p', job.error));
    return row;
  });
  $('boss-results').replaceChildren(...(cards.length ? cards : [element('p', '全身モデルの履歴はありません。')]));
}

$('boss-generator').onsubmit = handle(async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = form.elements.boss.value.trim();
  const files = ['front','side','back','top'].map(view => form.elements[view].files[0]);
  const status = $('boss-full-status');
  if (!name || files.some(file => !file)) {
    status.textContent = 'ボス名と正面・真横・背面・真上の画像を指定してください。';
    return;
  }
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  status.textContent = name + 'の画像を読み込み、生成を依頼しています。';
  try {
    const images = [];
    for (const file of files) images.push((await api('/api/image', file)).id);
    const job = await api('/api/bosses', { name, images });
    form.reset();
    jobs = [...jobs.filter(item => item.id !== job.id), job];
    renderBossResults();
    status.textContent = name + 'の依頼を受け付けました。生成状況と試遊へのリンクは下の一覧に表示されます。';
  } catch (error) {
    status.textContent = error.message;
    return;
  } finally {
    button.disabled = false;
  }
  await refreshJobs();
});

async function refreshJobs() {
  const updated = await api('/api/jobs');
  const available = new Set(updated.filter(job => job.status !== 'deleting').map(job => job.id));
  for (const job of jobs) {
    if (!available.has(job.id)) preview?.removeJob(job.id, selected?.id === job.id);
  }
  jobs = updated;
  refreshPreviewWeapons();
  const id = $('finished').value;
  $('finished').replaceChildren(element('option', '生成結果を選択', ''), ...jobs.filter(job => job.status === 'done' && Object.hasOwn(parts, job.part))
    .reverse().map(job => element('option', job.name + ' / ' + parts[job.part], job.id)));
  if ([...$('finished').options].some(option => option.value === id)) $('finished').value = id;
  else if (selected && !registeredPreview) await showArmor('');
  const running = jobs.filter(job => job.status === 'running');
  const queued = jobs.filter(job => job.status === 'queued').length;
  $('queue-summary').textContent = `生成中 ${running.length}件・待機 ${queued}件`;
  $('history-progress').textContent = [$('queue-summary').textContent, ...running.map(job =>
    [job.name, jobPart(job), metric(job)].filter(Boolean).join('　'))].join('　');
  if (!$('history').hidden) renderHistory();
  updateBossJobs?.(jobs);
  if (!$('monster').hidden) renderBossResults();
  if (!$('weapon').hidden) (await weaponPanel).refresh(jobs);
}

const controls = axes.map((axis, index) => {
  const input = element('input', null, defaults[index]);
  input.id = 'fit-axis-' + index;
  input.type = 'number';
  input.required = true;
  const increment = index >= 3 && index < 6 ? 1 : 0.01;
  input.step = 'any';
  if (index < 3) { input.min = '-2'; input.max = '2'; }
  if (index >= 6) { input.min = '0.05'; input.max = '5'; }
  $('fit-values').append(fitNumberField(input, axis, increment));
  return input;
});
const transform = () => controls.map(control => control.valueAsNumber);
function refreshFit() {
  const values = transform();
  $('fit-warning').hidden = selected?.part !== 'head' || !(values[1] > .08);
  if (values.every(Number.isFinite) && values.slice(6).every(n => n > 0)) {
    preview?.transform(values, $('covers-face').checked);
  }
}
function setFit(values, coversFace) {
  controls.forEach((control, index) => { control.value = values[index]; });
  $('covers-face').checked = coversFace;
  refreshFit();
}
let priorFit, lastFit;
function rememberFit() {
  priorFit = lastFit;
  lastFit = { values: transform(), coversFace: $('covers-face').checked };
}
$('fit').oninput = refreshFit;
$('fit').onchange = rememberFit;

function openArmorPreview(id) {
  $('published-fit').open = false;
  if (registeredPreview) preview?.clear();
  registeredPreview = null;
  $('registered-preview-controls').hidden = true;
  $('generated-preview-controls').hidden = false;
  location.hash = 'preview';
  $('finished').value = id;
  return showArmor(id);
}

let savingOffline = false, registeredPreview = null;
const registeredParts = { ...parts, shoulderL: '肩左', shoulderR: '肩右' };

async function openRegisteredPreview(id) {
  $('published-fit').open = false;
  const row = await api('/api/registered-armor/' + encodeURIComponent(id));
  const keep = registeredPreview?.id === id ? $('registered-preview-part').value : '';
  registeredPreview = row;
  const items = Object.keys(row.parts);
  $('registered-preview-name').textContent = row.name;
  const select = $('registered-preview-part');
  select.replaceChildren(...items.map(part => element('option', registeredParts[part], part)));
  select.value = items.includes(keep) ? keep : items[0];
  $('registered-preview-controls').hidden = false;
  $('generated-preview-controls').hidden = true;
  $('finished').value = '';
  location.hash = 'preview';
  await showRegisteredPart(select.value, true);
}

async function showRegisteredPart(part, loadAll = false) {
  const row = registeredPreview;
  const jobFor = key => {
    const spec = row.parts[key];
    const nativeStem = spec.nativeSet && '/img/3d/hunter/' + spec.nativeSet + '_' + key;
    return { ...spec, id: row.id + ':' + key, part: key, nativeStem,
      modelUrl: nativeStem ? nativeStem + '.glb' : '/trial/' + spec.model };
  };
  const job = jobFor(part);
  if (loadAll) preview?.clear();
  await showArmor('', job, loadAll ? Object.keys(row.parts).filter(key => key !== part).map(jobFor) : []);
}

$('registered-preview-part').onchange = handle(event => showRegisteredPart(event.target.value));
$('show-generated-preview').onclick = handle(() => openArmorPreview(''));

function ensureArmorPreview() {
  previewPromise ??= import('/preview.js').then(module => module.makePreview($('viewport')))
    .catch(error => { previewPromise = null; throw error; });
  return previewPromise;
}

const previewWeaponSelect = $('preview-weapon'), previewLeftSelect = $('preview-weapon-left');
let previewWeaponRequest, previewWeaponList = '';

function refreshPreviewWeapons() {
  const weapons = jobs.filter(job => job.status === 'done' && job.part === 'weapon').reverse();
  const fingerprint = JSON.stringify(weapons.map(({ id, name, weaponType }) => [id, name, weaponType]));
  if (fingerprint !== previewWeaponList) {
    previewWeaponList = fingerprint;
    for (const [select, choices, empty] of [
      [previewWeaponSelect, weapons, '武器なし'],
      [previewLeftSelect, weapons.filter(job => !job.weaponType || job.weaponType === '双剣'), '右手と同じモデル'],
    ]) {
      const selectedId = select.value;
      select.replaceChildren(new Option(empty, ''), ...choices.map(job =>
        new Option(job.weaponType ? job.name + ' / ' + job.weaponType : job.name, job.id)));
      if (choices.some(job => job.id === selectedId)) select.value = selectedId;
    }
  }
  showPreviewWeapon().catch(error => notice(error.message));
}

async function showPreviewWeapon() {
  const findWeapon = id => jobs.find(job => job.id === id && job.status === 'done' && job.part === 'weapon');
  const job = findWeapon(previewWeaponSelect.value);
  const type = Object.keys(WEAPON_TYPES).find(key => WEAPON_TYPES[key].name === job?.weaponType) || 'greatsword';
  const hasShield = ['sword', 'spear'].includes(type);
  $('preview-weapon-left-field').hidden = !job || type !== 'dual';
  $('preview-weapon-shield-field').hidden = !job || !hasShield;
  const status = $('preview-weapon-status');
  if (!job) {
    if (previewWeaponRequest) preview?.clearWeapon();
    previewWeaponRequest = null;
    $('preview-weapon-ready').disabled = true;
    if ($('pose').value === 'ready') {
      $('pose').value = 'idle';
      preview?.pose('idle');
    }
    status.textContent = '';
    if (!selected && !$('published-fit').open && !preview?.hasArmor()) showEmptyPreview();
    return;
  }
  const left = type === 'dual' && previewLeftSelect.value !== job.id ? findWeapon(previewLeftSelect.value) : undefined;
  const shield = hasShield && $('preview-weapon-shield').checked;
  const settings = item => [item?.id, item?.attempt, item?.weaponSettings?.grip, item?.weaponSettings?.gripAnchor];
  const key = JSON.stringify([type, shield, settings(job), settings(left)]);
  if (previewWeaponRequest?.key === key) return;
  const request = { key };
  previewWeaponRequest = request;
  status.textContent = '武器を読み込み中…';
  $('viewport').hidden = false;
  try {
    preview = await ensureArmorPreview();
    if (previewWeaponRequest !== request) return;
    await preview.loadWeapon(job, job.weaponSettings?.grip || defaults, job.weaponSettings?.gripAnchor,
      { type, left, shield });
    if (previewWeaponRequest !== request) return;
    $('roam').disabled = false;
    $('preview-weapon-ready').disabled = false;
    status.textContent = '装着中 / ' + job.name;
    if (!selected && !preview.hasArmor()) {
      $('preview-message').textContent = '防具を選ぶと、武器と一緒に表示します。';
    }
  } catch (error) {
    if (previewWeaponRequest !== request) return;
    status.textContent = error.message;
  }
}
previewWeaponSelect.onchange = previewLeftSelect.onchange = $('preview-weapon-shield').onchange =
  handle(showPreviewWeapon);

function showEmptyPreview() {
  $('viewport').hidden = true;
  setRoam(false);
  $('roam').disabled = true;
  $('preview-message').textContent = '防具や武器を選ぶと素体に装着します。';
}

function beginPublishedPreview() {
  selected = null;
  $('finished').value = '';
  $('fit').hidden = true;
  $('equip-batch').disabled = true;
  $('save-offline').disabled = true;
  $('viewport').hidden = false;
  $('preview-message').textContent = '収録防具を読み込み中…';
}

import('/published-fit.js').then(({ setupPublishedFit }) => setupPublishedFit({
  begin: beginPublishedPreview,
  getPreview: async () => {
    preview = await ensureArmorPreview();
    return preview;
  },
  ready: () => {
    $('roam').disabled = false;
    $('preview-message').textContent = 'ドラッグで回転、ピンチや拡大・縮小ボタンで距離を調整。';
  },
})).catch(error => notice(error.message));

async function showArmor(id, loadedJob = null, companions = []) {
  const job = loadedJob || jobs.find(item => item.id === id && item.status === 'done');
  selected = job;
  $('equip-batch').disabled = !job;
  $('save-offline').disabled = !job || savingOffline;
  $('fit').hidden = true;
  if (!job) {
    if (previewWeaponSelect.value) {
      $('viewport').hidden = false;
      $('preview-message').textContent = '防具を選ぶと、武器と一緒に表示します。';
    } else showEmptyPreview();
    return;
  }
  $('preview-message').textContent = '素体と防具を読み込み中…';
  $('viewport').hidden = false;
  try {
    preview = await ensureArmorPreview();
    if (selected !== job) return;
    for (const companion of companions) {
      if (selected !== job) return;
      await preview.load(companion, true);
    }
    await preview.load(job, loadedJob ? true : $('keep-parts').checked);
    $('roam').disabled = false;
    if (selected !== job) return;
    setFit(job.transform || defaults, !!job.coversFace);
    lastFit = { values: transform(), coversFace: $('covers-face').checked };
    priorFit = null;
    $('covers-face').parentElement.hidden = job.part !== 'head';
    const opposite = job.part.slice(0, -1) + (job.part.endsWith('L') ? 'R' : 'L');
    $('fit-mirror').hidden = !/[LR]$/.test(job.part) || Boolean(loadedJob && !registeredPreview.parts[opposite]);
    $('register-model').hidden = Boolean(loadedJob);
    $('fit').querySelector('[type=submit]').textContent = loadedJob ? '調整を仮反映' : '調整を保存';
    $('glb-download').href = job.modelUrl || '/jobs/' + job.id + '/armor.glb';
    $('glb-download').download = job.part + '.glb';
    $('fitted-download').disabled = Boolean(job.nativeStem);
    $('fit').hidden = false;
    $('preview-message').textContent = '左ドラッグで回転、右ドラッグで平行移動、ホイールで拡大・縮小。';
  } catch (error) {
    $('preview-message').textContent = '装着プレビューを開けませんでした。' + error.message;
    $('glb-download').href = job.modelUrl || '/jobs/' + job.id + '/armor.glb';
    $('glb-download').download = job.part + '.glb';
    $('fitted-download').disabled = true;
    setFit(job.transform || defaults, !!job.coversFace);
    $('fit').hidden = Boolean(loadedJob);
  }
}
$('finished').onchange = handle(event => {
  $('published-fit').open = false;
  return showArmor(event.target.value);
});
$('save-offline').onclick = handle(async () => {
  if (!selected || registeredPreview || savingOffline) return;
  const job = selected;
  const batch = jobs.filter(row => row.status === 'done' && row.batch === job.batch);
  savingOffline = true;
  $('save-offline').disabled = true;
  notice('この端末に防具を保存中です。');
  try {
    const { saveBatch } = await import('/offline-store.js');
    await saveBatch(job.batch, job.name, batch);
    notice(batch.length + '部位をこの端末に保存しました。「端末に保存した防具」から開けます。');
  } finally {
    savingOffline = false;
    $('save-offline').disabled = !selected;
  }
});
$('equip-batch').onclick = handle(async () => {
  if (!preview || !selected) return;
  const job = selected;
  const batch = jobs.filter(item => item.status === 'done' && item.batch === job.batch &&
    item.id !== job.id && Object.hasOwn(parts, item.part));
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
function setRoam(enabled) {
  preview?.roam(enabled);
  $('roam').setAttribute('aria-pressed', String(enabled));
  $('roam-controls').hidden = !enabled;
  $('pose').disabled = enabled;
}
$('roam').onclick = () => setRoam($('roam').getAttribute('aria-pressed') !== 'true');
$('roam-controls').querySelectorAll('[data-direction]').forEach(button => {
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    preview?.direction(button.dataset.direction, true);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(event, () => preview?.direction(button.dataset.direction, false));
  }
});
$('pose').onchange = event => preview?.pose(event.target.value);
document.querySelectorAll('[data-zoom]').forEach(button => {
  button.onclick = () => preview?.zoom(Number(button.dataset.zoom));
});
document.querySelectorAll('[data-angle]').forEach(button => { button.onclick = () => preview?.angle(Number(button.dataset.angle)); });
$('fit-reset').onclick = () => { setFit(defaults, false); rememberFit(); };
$('fit-undo').onclick = () => {
  if (!priorFit) return;
  setFit(priorFit.values, priorFit.coversFace);
  rememberFit();
};
async function saveRegisteredPreview(mirror = false) {
  const row = registeredPreview;
  const part = selected.part;
  registeredPreview = await api('/api/content/registered-fit', {
    id: row.id, part, transform: transform(), coversFace: $('covers-face').checked, mirror,
  });
  if (mirror) await showRegisteredPart(part, true);
  notice('装着設定をゲームに仮反映しました。データ編集で確認・正式登録できます。');
}
$('fit-mirror').onclick = handle(async () => {
  if (registeredPreview) return saveRegisteredPreview(true);
  await api('/api/jobs/' + selected.id + '/fit', { transform: transform(), mirror: true });
  await refreshJobs();
  await $('equip-batch').onclick();
  notice('左右の装着設定を対称に保存しました。');
});
let contentPanel;
$('register-model').onclick = handle(async () => (await contentPanel).register(selected.id));
$('fit').onsubmit = handle(async event => {
  event.preventDefault();
  if (registeredPreview) return saveRegisteredPreview();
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

const weaponPanel = import('/weapon.js').then(module => module.setupWeapon({
  $, api, handle, notice, refreshJobs, download,
}));
weaponPanel.catch(error => { if (location.hash === '#weapon') notice(error.message); });
navigate();
contentPanel = import('/content.js').then(module => module.setupContent({
  $, api, handle, notice, element, parts, openRegisteredPreview,
  showArmor: async id => { await refreshJobs(); await openArmorPreview(id); },
}));
contentPanel.catch(error => { if (['#assets', '#data'].includes(location.hash)) notice(error.message); });
if (activeSheet) $('armor-name').value = sheetDrafts[activeSheet]?.name ?? assets[activeSheet]?.replace(/\.[^.]+$/, '') ?? '';
$('armor-name').onchange = () => { rememberSheet(); saveDraft(); };
$('push-on').onclick = handle(async () => {
  if (!window.isSecureContext || !('PushManager' in window) || !('serviceWorker' in navigator)) {
    throw new Error('通知には対応ブラウザーとHTTPSが必要です。iPhone・iPadではホーム画面に追加して開いてください。');
  }
  if (await Notification.requestPermission() !== 'granted') throw new Error('端末で通知が許可されていません。');
  const { key } = await api('/api/push-key');
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  const subscription = await registration.pushManager.getSubscription()
    || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  await api('/api/push-subscription', { ...subscription.toJSON(), enabled: true });
  notice('この端末への生成完了通知を有効にしました。');
});
$('push-off').onclick = handle(async () => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await api('/api/push-subscription', { endpoint: subscription.endpoint, enabled: false });
    await subscription.unsubscribe();
  }
  notice('この端末への生成完了通知を解除しました。');
});
const pollJobs = () => refreshJobs().catch(() => {
  updateBossJobs?.(null);
  $('history-progress').textContent = 'Studioに再接続中です。';
});
addEventListener('online', pollJobs);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollJobs(); });
handle(async () => {
  sample = await api('/api/sample');
  $('sample').disabled = false;
  renderSources();
})();
handle(initStage)();
handle(refreshJobs)();
handle(refreshStatus)();
setInterval(pollJobs, 4000);
setInterval(() => { refreshStatus().catch(() => { $('engine').textContent = 'Studioへの接続を確認中'; }); }, 8000);
