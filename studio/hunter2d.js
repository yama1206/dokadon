// DOKADON Studio: 2.5D hunter armor workshop (#hunter2d).
// Independent from the 3D tabs; talks to /api/hunter2d (hunter2d_routes.py).
import { mountPartsEditor, drawPose, loadImage, W, H } from '/hunter2d-parts.js';

const KIND = { original: '原画', between: '中間' };
const STATUS = { approved: '承認済み', pending: '確認待ち', rejected: '却下', missing: '未作成' };
const METHOD = { source: '原画', manual: '手描き差し替え', rife: 'RIFE', flow: 'オプティカルフロー', mirror: '左右反転', crossfade: 'クロスフェード' };

export function mountHunter2d(root, { notice }) {
  root.innerHTML = `
  <div class="section-heading"><h1>2.5D防具制作</h1><span class="hint" data-k="summary"></span></div>
  <div class="panel h2d-head">
    <div class="formgrid">
      <label>制作プロジェクト<select data-k="project"><option value="">選択してください</option></select></label>
      <label>方向数<select data-k="count"><option>8</option><option>16</option><option>32</option></select></label>
      <label>回転の向き<select data-k="turn"><option value="right">右回り（90°で右側面）</option><option value="left">左回り（90°で左側面）</option></select></label>
    </div>
    <details data-k="create-box"><summary>新しいプロジェクト</summary>
      <form data-k="create" class="formgrid">
        <label>名前<input name="name" maxlength="80" value="ウサギ防具（forest_rabbit）"></label>
        <label>セットID<input name="set" pattern="[a-z0-9_]+" value="forest_rabbit" required></label>
        <label>方向数<select name="directions"><option>8</option><option>16</option><option>32</option></select></label>
        <label>既存アトラスから読み込む（読み取りのみ）<select name="importAtlas" data-k="atlases"><option value="">読み込まない</option></select></label>
        <label>制作設定プリセット<select name="preset" data-k="presets"><option value="">使わない</option></select></label>
        <div class="actions"><button class="primary" type="submit">作成</button></div>
      </form>
    </details>
  </div>
  <nav class="h2d-tabs" aria-label="2.5D制作の工程">
    <button data-tab="dirs" aria-pressed="true">方向素材</button><button data-tab="interp">方向補間</button>
    <button data-tab="parts">部位・関節</button><button data-tab="anim">モーション確認</button><button data-tab="export">書き出し・一括処理</button>
  </nav>
  <section data-pane="dirs" class="h2d-pane">
    <div class="h2d-grid2">
      <div class="panel">
        <div class="actions">
          <button data-a="matte-all">全方向の背景を透過</button><button data-a="normalize-all">縮尺と足元を揃える</button>
          <label>透過のしきい値<input type="number" data-k="tolerance" min="4" max="120" value="28"></label>
          <label class="check"><input type="checkbox" data-k="up-matte" checked>登録時に背景透過</label>
          <label class="check"><input type="checkbox" data-k="up-normalize" checked>登録時に足元調整</label>
          <label class="file-button">1枚のシートから全方向を登録<input type="file" data-k="sheet" accept="image/png,image/jpeg,image/webp"></label>
          <label class="check"><input type="checkbox" data-k="allow-wide">横に広い絵を許可（Tポーズ・部位用）</label>
          <label>原画の姿勢<select data-k="rest-pose"><option value="apose">腕を下ろした姿勢</option><option value="tpose">Tポーズ</option></select></label>
        </div>
        <div data-k="slots" class="h2d-slots"></div>
      </div>
      <div class="panel h2d-spin">
        <h2>360度回転プレビュー</h2>
        <canvas data-k="spin" width="256" height="512" aria-label="回転プレビュー（ドラッグで回転）"></canvas>
        <input type="range" data-k="spin-angle" min="0" max="359" value="0" aria-label="角度">
        <div class="actions">
          <label class="check"><input type="checkbox" data-k="spin-auto">自動回転</label>
          <label class="check"><input type="checkbox" data-k="spin-originals">原画の方向だけ</label>
          <label class="check"><input type="checkbox" data-k="spin-guides" checked>基準線</label>
        </div>
        <p class="hint" data-k="spin-info"></p>
      </div>
    </div>
  </section>
  <section data-pane="interp" class="h2d-pane" hidden>
    <div class="panel">
      <p data-k="rife-status" class="hint"></p>
      <div class="actions">
        <label class="check"><input type="checkbox" data-method="rife" checked>RIFE（PCのGPU）</label>
        <label class="check"><input type="checkbox" data-method="flow" checked>オプティカルフロー（CPU）</label>
        <label class="check"><input type="checkbox" data-method="crossfade">クロスフェード（比較用、採用不可）</label>
        <button class="primary" data-a="interp-missing">未作成の中間方向をすべて生成</button>
        <label class="check"><input type="checkbox" data-k="mirror-left">左側は右側の反転で作る</label>
      </div>
      <progress data-k="interp-progress" max="1" value="0" hidden></progress>
      <label>確認する中間方向<select data-k="interp-slot"></select></label>
      <div data-k="compare" class="h2d-compare"></div>
      <div class="actions">
        <label class="check"><input type="checkbox" data-k="flip">前後と交互に表示（ちらつき確認）</label>
        <button data-a="interp-one">この方向を再生成</button>
        <label class="file-button">手描きで差し替え<input type="file" data-k="interp-upload" accept="image/png,image/jpeg,image/webp"></label>
        <button data-a="approve-slot" class="primary">承認</button><button data-a="reject-slot">却下</button>
      </div>
      <p class="hint">補間の候補は原画と区別して保存し、承認するまでアトラスは「下書き」として書き出されます。クロスフェードは二重像の比較用で、候補として採用できません。</p>
    </div>
  </section>
  <section data-pane="parts" class="h2d-pane" hidden><div class="panel" data-k="parts-root"></div></section>
  <section data-pane="anim" class="h2d-pane" hidden>
    <div class="h2d-grid2">
      <div class="panel">
        <canvas data-k="anim" width="512" height="560" aria-label="モーション確認"></canvas>
        <div class="actions">
          <label>モーション<select data-k="motion"></select></label>
          <label>方向<select data-k="anim-dir"></select></label>
          <label>速度<select data-k="anim-speed"><option value="0.25">0.25倍</option><option value="0.5">0.5倍</option><option value="1" selected>1倍</option></select></label>
          <button data-a="anim-play" aria-pressed="true">一時停止</button>
          <label class="check"><input type="checkbox" data-k="anim-bones">骨を表示</label>
          <label class="check"><input type="checkbox" data-k="anim-depth" checked>奥行きで描画順を入れ替え</label>
          <label class="check"><input type="checkbox" data-k="anim-follow">回転と連動</label>
        </div>
        <p class="hint" data-k="anim-info"></p>
      </div>
      <div class="panel"><h2>モーションの出典</h2><p class="hint">歩行・走行・回避・攻撃・ガードはゲームの img/3d/hunter/motions のGLBを hunter-motions.js と同じ処理で読み込み、骨の位置を各方向のカメラ平面に投影します。待機はゲームにクリップがないため、呼吸と腕の揺れを付けた静止姿勢です。部位の長さは原画のまま保ち、骨の向きだけをモーションから取ります（伸縮は0.6〜1.12倍に制限）。</p>
      <p class="hint">モーションの当たり判定やタイミングはゲーム本体のものを変更しません。</p></div>
    </div>
  </section>
  <section data-pane="export" class="h2d-pane" hidden>
    <div class="h2d-grid2">
      <div class="panel">
        <h2>ゲーム用素材の書き出し</h2>
        <p class="hint">STUDIO_INTERFACE.md の契約（セル256×512、足元16px、正面=0・右回り・行優先）でPNGとメタデータJSONを作ります。ゲームの img/ には書き込みません。ゲーム担当が確認して登録します。</p>
        <div class="actions"><button class="primary" data-a="export">アトラスと部位を書き出す</button></div>
        <ul data-k="export-files"></ul>
      </div>
      <div class="panel">
        <h2>制作設定と一括処理</h2>
        <div class="actions"><label>プリセット名<input data-k="preset-name" maxlength="60" placeholder="ウサギ系の標準"></label><button data-a="save-preset">現在の設定を保存</button></div>
        <fieldset><legend>一括処理するプロジェクト</legend><div data-k="batch-projects" class="checks"></div></fieldset>
        <fieldset><legend>工程</legend><div class="checks">
          <label class="check"><input type="checkbox" data-step="matte" checked>背景透過</label>
          <label class="check"><input type="checkbox" data-step="normalize" checked>縮尺・足元</label>
          <label class="check"><input type="checkbox" data-step="interpolate" checked>中間方向の候補</label>
          <label class="check"><input type="checkbox" data-step="export">書き出し</label></div></fieldset>
        <button data-a="batch">一括処理を実行</button>
        <pre data-k="batch-report" class="h2d-report"></pre>
        <p class="hint">PCからは python studio/hunter2d_batch.py でも同じ処理を実行できます。</p>
      </div>
    </div>
  </section>`;
  const $ = k => root.querySelector(`[data-k="${k}"]`);
  let summary = null, project = null, parts = null, tab = 'dirs', spin = { angle: 0, drag: null }, imageCache = new Map();
  const handle = fn => async event => { try { await fn(event); } catch (error) { notice(error.message); console.error(error); } };
  const url = path => `/hunter2d-data/${project.id}/${path}`;
  const bust = path => url(path) + '?v=' + encodeURIComponent(project.updated || '');
  async function api(path, body) {
    const response = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || response.statusText);
    return data;
  }
  async function upload(path, blob) {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': blob.type || 'image/png' }, body: blob });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || response.statusText);
    if (project && data.id === project.id) project.updated = data.updated;
    return data;
  }
  async function image(path) {
    const key = bust(path);
    if (!imageCache.has(key)) imageCache.set(key, loadImage(key));
    return imageCache.get(key);
  }
  function setProject(next) {
    project = next;
    $('count').value = String(project.directions);
    $('turn').value = project.turn || 'right';
    $('tolerance').value = project.settings.matteTolerance;
    $('mirror-left').checked = !!project.settings.mirrorLeft;
    $('allow-wide').checked = !!project.settings.allowWide;
    $('rest-pose').value = project.settings.restPose || 'apose';
    const counts = {};
    for (const s of project.slots) counts[s.status] = (counts[s.status] || 0) + 1;
    $('summary').textContent = `${project.name} ・ ${project.directions}方向 ・ ` + Object.entries(counts).map(([k, v]) => `${STATUS[k] || k} ${v}`).join(' / ');
    renderAll();
  }
  async function save() { setProject(await api(`/api/hunter2d/${project.id}/save`, project)); }
  async function refreshSummary() {
    summary = await api('/api/hunter2d');
    const sel = $('project'), current = project?.id || sel.value;
    sel.innerHTML = '<option value="">選択してください</option>' + summary.projects.map(p => `<option value="${p.id}">${p.name}（${p.set}・${p.directions}方向）</option>`).join('');
    sel.value = current || '';
    $('atlases').innerHTML = '<option value="">読み込まない</option>' + summary.atlases.filter(a => a.directions).map(a => `<option value="${a.file}">${a.file}（${a.directions}方向）</option>`).join('');
    if (summary.atlases.some(a => a.file === 'forest_rabbit.png')) $('atlases').value = 'forest_rabbit.png';
    $('presets').innerHTML = '<option value="">使わない</option>' + Object.keys(summary.presets).map(n => `<option>${n}</option>`).join('');
    $('rife-status').textContent = summary.rife.available
      ? `RIFE: 使用できます（${summary.rife.path}）。GPUで中間画像を生成します。`
      : 'RIFE: このPCに rife-ncnn-vulkan がありません。studio\\install-rife.ps1 を実行すると Studio の tools に導入します。導入までは CPU のオプティカルフロー補間を使います。';
    $('batch-projects').innerHTML = summary.projects.map(p => `<label class="check"><input type="checkbox" value="${p.id}" ${p.id === project?.id ? 'checked' : ''}>${p.name}</label>`).join('');
    if (!project && summary.projects.length) { sel.value = summary.projects[0].id; setProject(await api('/api/hunter2d/' + sel.value)); }
    $('create-box').open = !summary.projects.length;
  }

  // ------------------------------------------------------------ slots
  function renderAll() {
    renderSlots(); renderInterp(); renderDirSelects();
    if (tab === 'parts') parts?.refresh();
  }
  function renderSlots() {
    $('slots').innerHTML = project.slots.map(s => {
      const issues = (s.checks || []).map(([level, text]) => `<li class="${level}">${text}</li>`).join('');
      const flags = (s.quality?.flags || []).map(f => `<li class="warn">${f}</li>`).join('');
      return `<article class="h2d-slot ${s.kind} ${s.status}" data-slot="${s.index}">
        <header><strong>${s.index}</strong> <span>${s.angle}°</span> <span class="tag">${KIND[s.kind]}</span> <span class="tag ${s.status}">${STATUS[s.status] || s.status}</span></header>
        <div class="thumb">${s.image ? `<img alt="方向${s.index}" src="${bust(s.image)}" loading="lazy">` : '<span>画像なし</span>'}</div>
        <small>${s.method ? METHOD[s.method] || s.method : ''}${s.mirroredFrom !== undefined && s.mirroredFrom !== null ? `（方向${s.mirroredFrom}を反転）` : ''}</small>
        <ul class="h2d-warnings">${issues}${flags}</ul>
        <div class="actions">
          <label class="file-button">${s.image ? '差し替え' : '登録'}<input type="file" accept="image/png,image/jpeg,image/webp" data-upload="${s.index}"></label>
          ${s.image ? `<button data-op="matte" data-i="${s.index}">透過</button><button data-op="normalize" data-i="${s.index}">足元調整</button>` : ''}
          ${s.image && s.status !== 'approved' ? `<button data-op="approve" data-i="${s.index}">承認</button>` : ''}
          ${s.kind !== 'original' ? `<button data-op="mirror" data-i="${s.index}">反転で作る</button>` : ''}
        </div></article>`;
    }).join('');
  }
  root.addEventListener('change', handle(async event => {
    const t = event.target;
    if (t.dataset.upload !== undefined && t.files[0]) {
      const q = `index=${t.dataset.upload}&matte=${$('up-matte').checked ? 1 : 0}&normalize=${$('up-normalize').checked ? 1 : 0}`;
      setProject(await upload(`/api/hunter2d/${project.id}/upload?${q}`, t.files[0]));
      notice(`方向${t.dataset.upload}を登録しました`);
    }
  }));
  root.addEventListener('click', handle(async event => {
    const t = event.target.closest('button');
    if (!t) return;
    if (t.dataset.tab) return showTab(t.dataset.tab);
    if (t.dataset.op) {
      setProject(await api(`/api/hunter2d/${project.id}/slot`, { op: t.dataset.op, indices: [Number(t.dataset.i)], tolerance: Number($('tolerance').value) }));
      return;
    }
    const a = t.dataset.a;
    const filled = project.slots.filter(s => s.image).map(s => s.index);
    if (a === 'matte-all') setProject(await api(`/api/hunter2d/${project.id}/slot`, { op: 'matte', indices: filled, tolerance: Number($('tolerance').value) }));
    if (a === 'normalize-all') setProject(await api(`/api/hunter2d/${project.id}/slot`, { op: 'normalize', indices: filled }));
    if (a === 'interp-missing') await interpolateMissing();
    if (a === 'interp-one') await interpolateOne(Number($('interp-slot').value));
    if (a === 'approve-slot' || a === 'reject-slot') setProject(await api(`/api/hunter2d/${project.id}/slot`, { op: a === 'approve-slot' ? 'approve' : 'reject', indices: [Number($('interp-slot').value)] }));
    if (t.dataset.use) setProject(await api(`/api/hunter2d/${project.id}/slot`, { op: 'use', method: t.dataset.use, indices: [Number($('interp-slot').value)] }));
    if (a === 'anim-play') { anim.playing = !anim.playing; t.textContent = anim.playing ? '一時停止' : '再生'; t.setAttribute('aria-pressed', anim.playing); }
    if (a === 'export') await exportAtlas();
    if (a === 'save-preset') { await api('/api/hunter2d/presets', { name: $('preset-name').value, project: project.id }); await refreshSummary(); notice('プリセットを保存しました'); }
    if (a === 'batch') await batch();
  }));
  $('project').onchange = handle(async () => { if ($('project').value) setProject(await api('/api/hunter2d/' + $('project').value)); });
  $('count').onchange = handle(async () => setProject(await api(`/api/hunter2d/${project.id}/directions`, { count: Number($('count').value) })));
  $('turn').onchange = handle(async () => { project.turn = $('turn').value; await save(); });
  $('tolerance').onchange = handle(async () => { project.settings.matteTolerance = Number($('tolerance').value); await save(); });
  $('rest-pose').onchange = handle(async () => { project.settings.restPose = $('rest-pose').value; await save(); });
  $('allow-wide').onchange = handle(async () => { project.settings.allowWide = $('allow-wide').checked; await save(); });
  $('sheet').onchange = handle(async event => {
    const file = event.target.files[0];
    if (!file) return;
    notice('シートから人物を探しています…');
    const result = await upload(`/api/hunter2d/${project.id}/sheet?normalize=${$('up-normalize').checked ? 1 : 0}`, file);
    setProject(result);
    const s = result.lastSheet;
    notice(`${s.figures}体（${s.rows.join('・')}体の${s.rows.length}段）を方向${s.first}から${s.step}方向おきに登録しました。左上から右回りの順です。`);
    event.target.value = '';
  });
  $('mirror-left').onchange = handle(async () => { project.settings.mirrorLeft = $('mirror-left').checked; await save(); });
  $('create').onsubmit = handle(async event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    form.directions = Number(form.directions);
    project = await api('/api/hunter2d/create', form);
    await refreshSummary();
    $('project').value = project.id;
    setProject(project);
    notice('プロジェクトを作成しました');
  });

  // ------------------------------------------------------------ spin
  function spinSlots() {
    return project.slots.filter(s => s.image && (!$('spin-originals').checked || s.kind === 'original'));
  }
  async function drawSpin() {
    const c = $('spin'), g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    if (!project) return;
    const list = spinSlots();
    if (!list.length) return;
    const a = ((spin.angle % 360) + 360) % 360;
    // nearest direction with hysteresis like the game (no crossfade)
    let best = list[0], bd = 999;
    for (const s of list) { const d = Math.abs(((a - s.angle + 540) % 360) - 180); if (d < bd) { bd = d; best = s; } }
    if (spin.current && list.includes(spin.current)) {
      const dc = Math.abs(((a - spin.current.angle + 540) % 360) - 180);
      if (dc < bd + 2.6) best = spin.current;
    }
    spin.current = best;
    g.drawImage(await image(best.image), 0, 0);
    if ($('spin-guides').checked) {
      g.strokeStyle = '#f3bd72aa'; g.setLineDash([5, 5]);
      g.beginPath(); g.moveTo(0, H - 16); g.lineTo(W, H - 16); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H - 16 - 464); g.lineTo(W, H - 16 - 464); g.stroke();
      g.setLineDash([]);
    }
    $('spin-info').textContent = `カメラ角度 ${Math.round(a)}° → 方向${best.index}（${best.angle}°・${KIND[best.kind]}・${STATUS[best.status]}）／ ${list.length}方向で表示`;
  }
  const spinCanvas = $('spin');
  spinCanvas.addEventListener('pointerdown', e => { spin.drag = e.clientX; spinCanvas.setPointerCapture(e.pointerId); });
  spinCanvas.addEventListener('pointermove', e => { if (spin.drag === null) return; spin.angle -= (e.clientX - spin.drag) * .9; spin.drag = e.clientX; $('spin-angle').value = ((Math.round(spin.angle) % 360) + 360) % 360; drawSpin(); });
  spinCanvas.addEventListener('pointerup', () => { spin.drag = null; });
  $('spin-angle').oninput = () => { spin.angle = Number($('spin-angle').value); drawSpin(); };
  for (const k of ['spin-originals', 'spin-guides']) $(k).onchange = drawSpin;

  // ------------------------------------------------------------ interpolation
  function methods() { return [...root.querySelectorAll('[data-method]:checked')].map(i => i.dataset.method); }
  function renderInterp() {
    const between = project.slots.filter(s => s.kind !== 'original');
    const sel = $('interp-slot'), current = sel.value;
    sel.innerHTML = between.length ? between.map(s => `<option value="${s.index}">方向${s.index}（${s.angle}°）${STATUS[s.status]}</option>`).join('') : '<option value="">8方向では中間方向がありません（方向数を16/32に）</option>';
    if (between.some(s => String(s.index) === current)) sel.value = current;
    renderCompare();
  }
  async function renderCompare() {
    const box = $('compare');
    const index = Number($('interp-slot').value), slot = project.slots[index];
    if (!slot || slot.kind === 'original') { box.innerHTML = ''; return; }
    const candidates = slot.candidates || {};
    const any = Object.values(candidates)[0];
    const from = slot.from || any?.from;
    const cell = (title, path, extra = '') => `<figure><figcaption>${title}</figcaption>${path ? `<img src="${bust(path)}" alt="${title}">` : '<span class="hint">なし</span>'}${extra}</figure>`;
    const cards = [];
    if (from) cards.push(cell(`前: 方向${from[0]}`, project.slots[from[0]].image));
    for (const [method, c] of Object.entries(candidates)) {
      const q = c.quality || {};
      const flags = (q.flags || []).map(f => `<li class="warn">${f}</li>`).join('') || '<li class="ok">自動検査で大きな崩れなし（目視確認が必要）</li>';
      const use = method === 'crossfade' ? '<p class="hint">比較用（採用不可）</p>' : `<button data-use="${method}">この候補を使う</button>`;
      cards.push(cell(`${METHOD[method]}${q.seconds ? `（${q.seconds}秒）` : ''}`, c.image, `<ul class="h2d-warnings">${flags}</ul>${use}`));
    }
    cards.push(cell(`採用中（${STATUS[slot.status]}・${METHOD[slot.method] || '-'}）`, slot.image));
    if (from) cards.push(cell(`後: 方向${from[1]}`, project.slots[from[1]].image));
    box.innerHTML = cards.join('');
  }
  $('interp-slot').onchange = renderCompare;
  let flipTimer = null;
  $('flip').onchange = () => {
    clearInterval(flipTimer);
    const imgs = () => [...$('compare').querySelectorAll('img')];
    if (!$('flip').checked) { imgs().forEach(i => i.style.visibility = ''); return; }
    let k = 0;
    flipTimer = setInterval(() => { const list = imgs(); list.forEach((i, j) => i.style.outline = j === k % list.length ? '3px solid #f3bd72' : ''); k++; }, 350);
  };
  $('interp-upload').onchange = handle(async event => {
    const index = Number($('interp-slot').value);
    if (!event.target.files[0]) return;
    setProject(await upload(`/api/hunter2d/${project.id}/upload?index=${index}&matte=1&normalize=1`, event.target.files[0]));
    notice(`方向${index}を手描きで差し替えました（確認待ち）`);
  });
  async function interpolateOne(index) {
    const chosen = methods();
    if (!chosen.length) throw new Error('補間方法を選んでください');
    const result = await api(`/api/hunter2d/${project.id}/interpolate`, { index, methods: chosen });
    setProject(result);
    if (result.errors && Object.keys(result.errors).length) notice('一部の方法は実行できませんでした: ' + Object.values(result.errors).join(' / '));
  }
  async function interpolateMissing() {
    const count = project.directions, mirror = project.settings.mirrorLeft;
    let targets = project.slots.filter(s => s.kind !== 'original' && ['missing', 'rejected'].includes(s.status));
    if (mirror) targets = targets.filter(s => s.angle <= 180);
    if (!targets.length && !mirror) { notice('未作成の中間方向はありません'); return; }
    const bar = $('interp-progress');
    bar.hidden = false; bar.max = targets.length; bar.value = 0;
    for (const s of targets) { await interpolateOne(s.index); bar.value++; }
    if (mirror) {
      const left = project.slots.filter(s => s.kind !== 'original' && s.angle > 180 && ['missing', 'rejected'].includes(s.status)).map(s => s.index);
      if (left.length) setProject(await api(`/api/hunter2d/${project.id}/slot`, { op: 'mirror', indices: left }));
    }
    bar.hidden = true;
    notice(`${targets.length}方向の候補を作りました。比較して承認してください。` + (count === 8 ? '' : ''));
  }

  // ------------------------------------------------------------ animation
  const anim = { playing: true, time: 0, last: performance.now(), state: null, loading: null, cache: {} };
  function renderDirSelects() {
    const opts = project.slots.map(s => `<option value="${s.index}">${s.index}（${s.angle}°）${KIND[s.kind]}</option>`).join('');
    const sel = $('anim-dir'), current = sel.value;
    sel.innerHTML = opts; sel.value = current || '0';
  }
  async function animAssets(dir) {
    const frame = project.parts.directions[String(dir)];
    const joints = project.skeleton.joints?.[String(dir)];
    if (!frame?.offsets || !joints) return null;
    const key = project.id + ':' + dir + ':' + project.updated;
    if (anim.cache.key === key) return anim.cache.value;
    const images = {};
    for (const def of project.parts.defs) {
      const art = frame.art?.[def.id];
      const path = art || `parts/${String(dir).padStart(2, '0')}/${def.id}.png`;
      if (!frame.offsets[def.id]) continue;
      try { images[def.id] = await image(path); } catch {}
    }
    const value = { frame, joints, images };
    anim.cache = { key, value };
    return value;
  }
  async function animLoop(now) {
    requestAnimationFrame(animLoop);
    if (tab === 'dirs' && $('spin-auto').checked) { spin.angle += (now - anim.last) * .03; $('spin-angle').value = ((Math.round(spin.angle) % 360) + 360) % 360; drawSpin(); }
    const dt = Math.min(.1, (now - anim.last) / 1000); anim.last = now;
    if (tab !== 'anim' || !project) return;
    if (anim.playing) anim.time += dt * Number($('anim-speed').value);
    if (!anim.state) {
      anim.loading ||= import('/hunter2d-anim.js').then(async m => {
        anim.module = m; anim.state = await m.motionRig();
        $('motion').innerHTML = m.MOTIONS.map(x => `<option value="${x.id}">${x.label}${x.clip && !anim.state.motions[x.clip] ? '（読込失敗）' : ''}</option>`).join('');
      }).catch(error => { notice('モーションを読み込めません: ' + error.message); });
      return;
    }
    let dir = Number($('anim-dir').value);
    if ($('anim-follow').checked && spin.current) { dir = spin.current.index; $('anim-dir').value = String(dir); }
    const c = $('anim'), g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const assets = await animAssets(dir);
    const slot = project.slots[dir];
    if (!assets) {
      g.fillStyle = '#b4bfbb'; g.font = '16px sans-serif';
      g.fillText('この方向の部位がまだ保存されていません。', 20, 40); g.fillText('「部位・関節」で関節と部位を保存してください。', 20, 66);
      return;
    }
    const m = anim.module, sample = m.sampleMotion(anim.state, $('motion').value, anim.time);
    const j = assets.joints, k = (((j.ankleL[1] + j.ankleR[1]) / 2) - ((j.shoulderL[1] + j.shoulderR[1]) / 2)) / 1.37;
    const pose = m.solvePose(j, sample.joints, slot.angle, project.turn, { pixelsPerMetre: k, restPose: project.settings.restPose });
    g.save(); g.translate((c.width - W) / 2, 20);
    g.fillStyle = '#00000044'; g.beginPath(); g.ellipse(W / 2, H - 16, 60, 10, 0, 0, Math.PI * 2); g.fill();
    drawPose(g, project.parts.defs, assets.frame, assets.images, pose, { depthSort: $('anim-depth').checked });
    if ($('anim-bones').checked) {
      g.strokeStyle = '#4fc3ff'; g.lineWidth = 2;
      for (const [name, p] of Object.entries(pose.pos)) {
        const parent = m.JOINT_PARENT[name]; if (!parent) continue;
        g.beginPath(); g.moveTo(...pose.pos[parent]); g.lineTo(...p); g.stroke();
      }
    }
    g.restore();
    $('anim-info').textContent = `方向${dir}（${slot.angle}°）・${sample.clip ? 'クリップ ' + sample.clip : '待機（手続き）'} ・ ${(anim.time % sample.duration).toFixed(2)} / ${sample.duration.toFixed(2)}秒`;
  }
  requestAnimationFrame(animLoop);

  // ------------------------------------------------------------ export / batch
  async function exportAtlas() {
    const result = await api(`/api/hunter2d/${project.id}/export`, {});
    $('export-files').innerHTML = result.files.map(f => `<li><a href="${f}" download>${f.split('/').pop()}</a></li>`).join('') +
      (result.draft ? `<li class="warn">下書き: 未承認の方向 ${result.unapproved.join(', ')}</li>` : '<li class="ok">全方向承認済み</li>');
    project = await api('/api/hunter2d/' + project.id);
  }
  async function batch() {
    const ids = [...$('batch-projects').querySelectorAll('input:checked')].map(i => i.value);
    const steps = [...root.querySelectorAll('[data-step]:checked')].map(i => i.dataset.step);
    $('batch-report').textContent = '処理中…';
    const report = await api('/api/hunter2d/batch', { projects: ids, steps, methods: methods().filter(m => m !== 'crossfade') });
    $('batch-report').textContent = JSON.stringify(report, null, 1);
    if (project) setProject(await api('/api/hunter2d/' + project.id));
  }

  // ------------------------------------------------------------ tabs
  async function showTab(name) {
    tab = name;
    for (const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', b.dataset.tab === name);
    for (const p of root.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== name;
    if (name === 'parts' && project) {
      parts ||= mountPartsEditor($('parts-root'), {
        project: () => project, url, notice, handle, upload,
        save: async () => { await save(); },
        replace: setProject,
      });
      await parts.refresh();
    }
    if (name === 'dirs') drawSpin();
  }

  refreshSummary().then(() => drawSpin()).catch(error => notice(error.message));
  return { refresh: refreshSummary };
}
