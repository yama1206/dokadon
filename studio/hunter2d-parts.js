// 2.5D hunter: part split, joints, draw order and pose rendering.
import { JOINTS, JOINT_LABEL, JOINT_PARENT, BONES, autoJoints, depthOrder } from '/hunter2d-anim.js';

export const W = 256, H = 512, NONE = 255;
const COLORS = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6', '#bcf60c',
  '#fabebe', '#008080', '#e6beff', '#9a6324', '#fffac8', '#800000', '#aaffc3', '#808000', '#ffd8b1', '#000075'];
export const color = i => COLORS[i % COLORS.length];

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('画像を読み込めません: ' + url));
    image.src = url;
  });
}
export function pixels(image) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, W, H);
  return g.getImageData(0, 0, W, H);
}
const dist2Segment = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return x * x + y * y;
};

// Bone-capsule split of the silhouette. Returns Uint8Array labels (index into defs, NONE = unassigned).
export function autoSplit(data, joints, defs, enabled) {
  const labels = new Uint8Array(W * H).fill(NONE);
  const width = { head: 1.25, chest: .7, hips: .8, uArmL: 1, uArmR: 1, fArmL: 1, fArmR: 1, handL: 1, handR: 1,
    thighL: .95, thighR: .95, shinL: 1, shinR: 1, footL: 1, footR: 1 };
  const core = defs.map((d, i) => ({ i, d })).filter(({ d }) => !d.optional && BONES[d.bone]);
  const headTop = joints.headTop, neck = joints.neck;
  const leftOnRight = joints.shoulderL[0] >= joints.shoulderR[0];
  const ear = side => defs.findIndex(d => d.id === 'ear' + side);
  const useEars = enabled.has('earL') || enabled.has('earR');
  const headLen = Math.hypot(headTop[0] - neck[0], headTop[1] - neck[1]);
  // Skirts, tassets and fur that hang over the thighs belong to the waist (or 'fur'),
  // not to the legs: keep only a core radius around each thigh.
  const figure = Math.max(1, joints.toeL[1] - headTop[1]);
  const legRadius = Math.max(.045 * figure, .5 * Math.hypot(joints.hipL[0] - joints.hipR[0], joints.hipL[1] - joints.hipR[1]));
  const waistIndex = defs.findIndex(d => d.id === (enabled.has('fur') ? 'fur' : 'waist'));
  const kneeY = Math.min(joints.kneeL[1], joints.kneeR[1]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (data.data[p * 4 + 3] < 24) continue;
    if (useEars && y < headTop[1] - headLen * .12) {
      const side = (x >= headTop[0]) === leftOnRight ? 'L' : 'R';
      const index = ear(side);
      if (index >= 0 && enabled.has('ear' + side)) { labels[p] = index; continue; }
    }
    let best = NONE, bestD = Infinity;
    for (const { i, d } of core) {
      const [a, b] = BONES[d.bone];
      // torso spans chest->neck but also chest down to the waist line; waist uses hips->chest
      const dd = dist2Segment(x, y, joints[a], joints[b]) / (width[d.bone] ** 2);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    const bone = defs[best]?.bone;
    if ((bone === 'thighL' || bone === 'thighR') && waistIndex >= 0 && y < kneeY - legRadius * .3) {
      const [a, b] = BONES[bone];
      if (dist2Segment(x, y, joints[a], joints[b]) > legRadius * legRadius) best = waistIndex;
    }
    labels[p] = best;
  }
  return cleanIslands(labels, data);
}

// Reassign small disconnected islands of a part (e.g. tassels that came out
// nearer another bone) to the part that surrounds them most.
export function cleanIslands(labels, data, passes = 2) {
  const seen = new Int32Array(W * H).fill(-1), queue = new Int32Array(W * H);
  for (let pass = 0; pass < passes; pass++) {
    seen.fill(-1);
    const comps = [];
    for (let start = 0; start < W * H; start++) {
      if (seen[start] >= 0 || labels[start] === NONE || data.data[start * 4 + 3] < 24) continue;
      const label = labels[start], id = comps.length;
      let head = 0, tail = 0, size = 0;
      const touch = new Map();
      queue[tail++] = start; seen[start] = id;
      while (head < tail) {
        const p = queue[head++]; size++;
        const x = p % W, y = (p / W) | 0;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
          if (q < 0 || data.data[q * 4 + 3] < 24) continue;
          if (labels[q] === label) { if (seen[q] < 0) { seen[q] = id; queue[tail++] = q; } }
          else if (labels[q] !== NONE) touch.set(labels[q], (touch.get(labels[q]) || 0) + 1);
        }
      }
      comps.push({ label, size, touch, start });
    }
    const biggest = new Map();
    for (const c of comps) if (!biggest.has(c.label) || c.size > biggest.get(c.label).size) biggest.set(c.label, c);
    let changed = 0;
    comps.forEach((c, id) => {
      if (biggest.get(c.label) === c || !c.touch.size) return;
      const target = [...c.touch.entries()].sort((a, b) => b[1] - a[1])[0][0];
      for (let p = 0; p < W * H; p++) if (seen[p] === id) labels[p] = target;
      changed++;
    });
    if (!changed) break;
  }
  return labels;
}

// Neighbour parts that share a joint (for joint overlap / gap prevention).
function sharedJoint(a, b) {
  const [a0, a1] = BONES[a.bone] || [], [b0, b1] = BONES[b.bone] || [];
  if (a.bone === b.bone) return null;
  if (a0 && (a0 === b1)) return a0;
  if (b0 && (b0 === a1)) return b0;
  if (a0 && a0 === b0) return a0;
  if (JOINT_PARENT[a0] && JOINT_PARENT[a0] === b0) return a0;
  if (JOINT_PARENT[b0] && JOINT_PARENT[b0] === a0) return b0;
  return null;
}

// Cut part images. Each part gets its own pixels plus neighbour pixels inside
// `overlap` px of their shared joint, so rotation does not open holes.
export function cutParts(data, labels, joints, defs, overlap = 10) {
  const out = {};
  defs.forEach((def, index) => {
    const mask = new Uint8Array(W * H);
    let count = 0;
    for (let p = 0; p < W * H; p++) if (labels[p] === index) { mask[p] = 2; count++; }
    if (!count) { out[def.id] = { count: 0 }; return; }
    defs.forEach((other, j) => {
      if (j === index) return;
      const joint = sharedJoint(def, other);
      if (!joint || !joints[joint]) return;
      const [jx, jy] = joints[joint], r2 = overlap * overlap;
      for (let y = Math.max(0, Math.floor(jy - overlap)); y <= Math.min(H - 1, jy + overlap); y++)
        for (let x = Math.max(0, Math.floor(jx - overlap)); x <= Math.min(W - 1, jx + overlap); x++) {
          const p = y * W + x;
          if (labels[p] === j && (x - jx) ** 2 + (y - jy) ** 2 <= r2) mask[p] = 1;
        }
    });
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (y + y0) * W + x + x0;
      if (!mask[p]) continue;
      for (let k = 0; k < 4; k++) img.data[(y * w + x) * 4 + k] = data.data[p * 4 + k];
    }
    g.putImageData(img, 0, 0);
    out[def.id] = { count, canvas: c, offset: [x0, y0], size: [w, h] };
  });
  return out;
}

export function partWarnings(defs, cut, enabled, status) {
  const rows = [];
  for (const def of defs) {
    if (def.optional && !enabled.has(def.id)) continue;
    const part = cut[def.id];
    if (!part || !part.count) rows.push([def.id, 'error', def.label + ': 画素がありません（隠れている場合は補描原画を登録）']);
    else if (part.count < 120) rows.push([def.id, 'warn', def.label + ': 画素が少ない（' + part.count + 'px）']);
    if (part?.count && (status?.[def.id] || 'auto') === 'auto') rows.push([def.id, 'info', def.label + ': 自動切り抜きのみ（目視・修正前）']);
  }
  return rows;
}

export function labelsToBlob(labels) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  for (let p = 0; p < W * H; p++) { img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = labels[p]; img.data[p * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}
export function labelsFromImage(image) {
  const data = pixels(image), labels = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) labels[p] = data.data[p * 4];
  return labels;
}

// Draw a pose: frame = {order, pivots, offsets, edits}, images[part] = canvas|img
export function drawPose(g, defs, frame, images, pose, options = {}) {
  let order = frame.order || defs.map(d => d.id);
  if (options.depthSort && pose) {
    const depth = id => (pose.bones[defs.find(d => d.id === id)?.bone]?.depth ?? 0) + (/^(upperArm|forearm|hand)/.test(id) ? .035 : 0);
    const base = new Map(order.map((id, i) => [id, i]));
    // keep the authored order but let limbs swap when the motion crosses depth
    order = [...order].sort((a, b) => {
      const da = depth(a), db = depth(b);
      return Math.abs(da - db) > .06 ? da - db : base.get(a) - base.get(b);
    });
  }
  for (const id of order) {
    const def = defs.find(d => d.id === id), image = images[id], offset = frame.offsets?.[id];
    if (!def || !image || !offset) continue;
    if (frame.hidden?.[id]) continue;
    const edit = frame.edits?.[id] || {};
    const pivot = frame.pivots?.[id] || [0, 0];
    g.save();
    if (pose) {
      const b = pose.bones[def.bone];
      if (b) {
        g.translate(b.pivot[0], b.pivot[1]);
        g.rotate(b.rot);
        g.translate(-b.artPivot[0], -b.artPivot[1]);
      }
    }
    g.translate(pivot[0] + (edit.dx || 0), pivot[1] + (edit.dy || 0));
    g.rotate((edit.rot || 0) * Math.PI / 180);
    g.scale(edit.scale || 1, edit.scale || 1);
    g.translate(-pivot[0], -pivot[1]);
    g.drawImage(image, offset[0], offset[1]);
    g.restore();
  }
}

export function pivotFor(def, joints) {
  const bone = BONES[def.bone];
  return bone ? joints[bone[0]].slice() : [W / 2, H / 2];
}

// ------------------------------------------------------------ editor UI
export function mountPartsEditor(root, ctx) {
  root.innerHTML = `
  <div class="h2d-parts">
    <div class="h2d-parts-view">
      <div class="actions">
        <label>方向<select data-k="dir"></select></label>
        <label>操作<select data-k="mode"><option value="joint">関節を動かす</option><option value="paint">部位を塗る</option><option value="erase">割り当てを消す</option></select></label>
        <label>ブラシ<input data-k="brush" type="range" min="2" max="40" value="10"></label>
        <label class="check"><input type="checkbox" data-k="overlay" checked>部位の色を表示</label>
      </div>
      <canvas data-k="canvas" width="256" height="512" class="h2d-edit-canvas" aria-label="部位と関節の編集"></canvas>
      <div class="actions">
        <button data-a="auto-joints">関節を自動設定</button>
        <button data-a="auto-split">自動で切り分け</button>
        <button data-a="auto-order">奥行きから描画順</button>
        <button data-a="copy-joints">関節を全方向に自動設定</button>
        <button class="primary" data-a="save">部位を保存</button>
      </div>
      <p class="hint" data-k="status"></p>
    </div>
    <div class="h2d-parts-side">
      <h3>部位</h3>
      <label>関節補描の範囲（px）<input data-k="overlap" type="number" min="0" max="40" value="10"></label>
      <div data-k="parts" class="h2d-part-list"></div>
      <h3>関節</h3>
      <div data-k="joints" class="h2d-joint-list"></div>
      <h3>隙間の確認</h3>
      <label>関節を曲げる<input data-k="bend" type="range" min="-45" max="45" value="0"></label>
      <canvas data-k="check" width="256" height="512" class="h2d-check-canvas" aria-label="関節を曲げた確認表示"></canvas>
      <ul data-k="warnings" class="h2d-warnings"></ul>
      <p class="hint">メッシュ変形: 現在は剛体パーツ＋関節補描。毛皮・布は今後、2ボーンのメッシュ変形を部位単位で追加する想定です（部位データの mesh 項目を予約）。</p>
    </div>
  </div>`;
  const $ = k => root.querySelector(`[data-k="${k}"]`);
  const canvas = $('canvas'), g = canvas.getContext('2d');
  let dir = 0, data = null, image = null, labels = null, joints = null, cut = {}, art = {}, dragging = null, selected = 0, dirty = false;

  const project = () => ctx.project();
  const defs = () => project().parts.defs;
  const frame = () => (project().parts.directions[String(dir)] ||= {});
  const enabled = () => new Set(defs().filter(d => !d.optional || frame().enabled?.[d.id] || (project().parts.enabled || []).includes(d.id)).map(d => d.id));

  function fillDirs() {
    const select = $('dir');
    select.innerHTML = project().slots.map(s => `<option value="${s.index}" ${s.image ? '' : 'disabled'}>${s.index}（${s.angle}°）${s.kind === 'original' ? '原画' : '中間'}</option>`).join('');
    select.value = String(dir);
  }
  async function load(index) {
    dir = index;
    const slot = project().slots[dir];
    if (!slot?.image) { ctx.notice('この方向の画像がありません'); return; }
    image = await loadImage(ctx.url(slot.image));
    data = pixels(image);
    const saved = project().skeleton.joints?.[String(dir)];
    joints = saved ? structuredClone(saved) : autoJoints(alphaOf(data), W, H, slot.angle, project().turn, project().settings.restPose);
    labels = null; art = {};
    const f = frame();
    if (f.labels) {
      try { labels = labelsFromImage(await loadImage(ctx.url(f.labels) + '?t=' + Date.now())); } catch { labels = null; }
    }
    for (const [part, path] of Object.entries(f.art || {})) {
      try { art[part] = await loadImage(ctx.url(path) + '?t=' + Date.now()); } catch {}
    }
    if (!labels) labels = autoSplit(data, joints, defs(), enabled());
    if (!f.order) f.order = depthOrder(defs(), slot.angle, project().turn, project().settings.restPose);
    refreshCut();
    render(); renderLists();
  }
  const alphaOf = d => { const a = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) a[p] = d.data[p * 4 + 3]; return a; };
  function refreshCut() {
    cut = cutParts(data, labels, joints, defs(), Number($('overlap').value) || 0);
    const f = frame();
    f.pivots = {}; f.offsets = {};
    for (const def of defs()) {
      f.pivots[def.id] = pivotFor(def, joints);
      if (art[def.id]) f.offsets[def.id] = f.artOffsets?.[def.id] || [0, 0];
      else if (cut[def.id]?.count) f.offsets[def.id] = cut[def.id].offset;
    }
    f.overlap = Number($('overlap').value) || 0;
  }
  function images() {
    const out = {};
    for (const def of defs()) out[def.id] = art[def.id] || cut[def.id]?.canvas;
    return out;
  }
  function render() {
    g.clearRect(0, 0, W, H);
    if (!data) return;
    g.drawImage(image, 0, 0);
    if ($('overlay').checked && labels) {
      const o = g.createImageData(W, H);
      const rgb = defs().map((_, i) => { const c = color(i); return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; });
      for (let p = 0; p < W * H; p++) {
        if (data.data[p * 4 + 3] < 24) continue;
        const l = labels[p];
        const [r, gg, b] = l === NONE ? [255, 0, 255] : rgb[l];
        o.data[p * 4] = r; o.data[p * 4 + 1] = gg; o.data[p * 4 + 2] = b; o.data[p * 4 + 3] = l === NONE ? 200 : 110;
      }
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(o, 0, 0);
      g.drawImage(c, 0, 0);
    }
    g.strokeStyle = '#ffffffcc'; g.lineWidth = 1.5;
    for (const [a, b] of Object.values(BONES)) { g.beginPath(); g.moveTo(...joints[a]); g.lineTo(...joints[b]); g.stroke(); }
    for (const name of JOINTS) {
      g.fillStyle = name.endsWith('L') ? '#4fc3ff' : name.endsWith('R') ? '#ff8a65' : '#ffe082';
      g.beginPath(); g.arc(...joints[name], dragging === name ? 5 : 3.5, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#f3bd72'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, H - 16); g.lineTo(W, H - 16); g.stroke(); g.setLineDash([]);
    renderCheck();
  }
  function renderCheck() {
    const c = $('check'), cg = c.getContext('2d');
    cg.clearRect(0, 0, W, H);
    const bend = Number($('bend').value) * Math.PI / 180;
    // test pose: bend elbows, knees and neck around the art joints
    const bones = {};
    for (const [bone, [a]] of Object.entries(BONES)) bones[bone] = { pivot: joints[a], artPivot: joints[a], rot: 0, depth: 0 };
    const chain = (list, angle) => {
      let origin = null, acc = 0;
      for (const bone of list) {
        const [a] = BONES[bone];
        const p = origin ? rotateAround(joints[a], origin.art, acc, origin.pos) : joints[a];
        acc += angle;
        bones[bone] = { pivot: p, artPivot: joints[a], rot: acc, depth: 0 };
        origin = { art: joints[a], pos: p };
      }
    };
    chain(['uArmL', 'fArmL', 'handL'], bend); chain(['uArmR', 'fArmR', 'handR'], -bend);
    chain(['thighL', 'shinL', 'footL'], -bend / 2); chain(['thighR', 'shinR', 'footR'], bend / 2);
    chain(['head'], bend / 3);
    drawPose(cg, defs(), frame(), images(), { bones });
  }
  const rotateAround = (point, artOrigin, angle, newOrigin) => {
    const dx = point[0] - artOrigin[0], dy = point[1] - artOrigin[1], c = Math.cos(angle), s = Math.sin(angle);
    return [newOrigin[0] + dx * c - dy * s, newOrigin[1] + dx * s + dy * c];
  };
  function renderLists() {
    const f = frame(), en = enabled(), counts = cut, status = f.status || {};
    const parentOptions = id => ['<option value="">なし</option>', ...defs().filter(d => d.id !== id).map(d => `<option value="${d.id}">${d.label}</option>`)].join('');
    const boneOptions = Object.keys(BONES).map(b => `<option>${b}</option>`).join('');
    $('parts').innerHTML = (f.order || []).map(id => {
      const i = defs().findIndex(d => d.id === id), def = defs()[i];
      if (!def) return '';
      const e = f.edits?.[id] || {};
      return `<div class="h2d-part ${i === selected ? 'selected' : ''}" data-part="${id}">
        <button class="swatch" style="background:${color(i)}" data-select="${i}" aria-label="${def.label}を選択"></button>
        <span>${def.label}${def.optional ? `<label class="check"><input type="checkbox" data-enable="${id}" ${en.has(id) ? 'checked' : ''}>使う</label>` : ''}</span>
        <small>${counts[id]?.count || 0}px ・ ${art[id] ? '補描原画' : ({ auto: '自動', edited: '手修正', checked: '確認済み' }[status[id] || 'auto'])}</small>
        <span class="actions">
          <button data-up="${id}" aria-label="奥へ">▲</button><button data-down="${id}" aria-label="手前へ">▼</button>
          <label>追従<select data-bone="${id}">${boneOptions}</select></label>
          <label>親<select data-parent="${id}">${parentOptions(id)}</select></label>
          <label>X<input type="number" step="1" data-edit="${id}:dx" value="${e.dx || 0}"></label>
          <label>Y<input type="number" step="1" data-edit="${id}:dy" value="${e.dy || 0}"></label>
          <label>角度<input type="number" step="1" data-edit="${id}:rot" value="${e.rot || 0}"></label>
          <label>倍率<input type="number" step="0.01" data-edit="${id}:scale" value="${e.scale || 1}"></label>
          <label class="file-button">補描原画<input type="file" accept="image/png" data-art="${id}"></label>
          <button data-checked="${id}">確認済み</button>
        </span></div>`;
    }).join('');
    for (const sel of root.querySelectorAll('[data-bone]')) sel.value = defs().find(d => d.id === sel.dataset.bone).bone;
    for (const sel of root.querySelectorAll('[data-parent]')) sel.value = project().skeleton.parents?.[sel.dataset.parent] || '';
    $('joints').innerHTML = JOINTS.map(n => `<label>${JOINT_LABEL[n]}<span class="actions"><input type="number" data-jx="${n}" value="${joints[n][0]}"><input type="number" data-jy="${n}" value="${joints[n][1]}"></span></label>`).join('');
    $('warnings').innerHTML = partWarnings(defs(), cut, en, status).map(([, level, text]) => `<li class="${level}">${text}</li>`).join('');
    $('status').textContent = `方向${dir}: 未割り当て ${countNone()}px。マゼンタは未割り当て。`;
  }
  const countNone = () => { let n = 0; for (let p = 0; p < W * H; p++) if (labels[p] === NONE && data.data[p * 4 + 3] >= 24) n++; return n; };
  const point = event => {
    const r = canvas.getBoundingClientRect();
    return [(event.clientX - r.left) * W / r.width, (event.clientY - r.top) * H / r.height];
  };
  function paint([x, y]) {
    const r = Number($('brush').value), mode = $('mode').value;
    for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(H - 1, y + r); yy++)
      for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(W - 1, x + r); xx++) {
        if ((xx - x) ** 2 + (yy - y) ** 2 > r * r) continue;
        const p = yy * W + xx;
        if (data.data[p * 4 + 3] < 24) continue;
        labels[p] = mode === 'erase' ? NONE : selected;
      }
    const f = frame(); f.status ||= {};
    if (mode === 'paint') f.status[defs()[selected].id] = 'edited';
    dirty = true;
  }
  canvas.addEventListener('pointerdown', event => {
    if (!data) return;
    canvas.setPointerCapture(event.pointerId);
    const p = point(event);
    if ($('mode').value === 'joint') {
      let best = null, bd = 144;
      for (const n of JOINTS) { const d = (joints[n][0] - p[0]) ** 2 + (joints[n][1] - p[1]) ** 2; if (d < bd) { bd = d; best = n; } }
      dragging = best;
    } else { dragging = 'paint'; paint(p); render(); }
  });
  canvas.addEventListener('pointermove', event => {
    if (!dragging) return;
    const p = point(event);
    if (dragging === 'paint') paint(p);
    else joints[dragging] = p.map(v => Math.round(v * 10) / 10);
    render();
  });
  canvas.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = null; dirty = true; refreshCut(); render(); renderLists();
  });
  root.addEventListener('click', ctx.handle(async event => {
    const t = event.target.closest('button');
    if (!t) return;
    const f = frame();
    if (t.dataset.select) { selected = Number(t.dataset.select); renderLists(); return; }
    if (t.dataset.up || t.dataset.down) {
      const id = t.dataset.up || t.dataset.down, i = f.order.indexOf(id), j = i + (t.dataset.up ? -1 : 1);
      if (j >= 0 && j < f.order.length) [f.order[i], f.order[j]] = [f.order[j], f.order[i]];
      dirty = true; render(); renderLists(); return;
    }
    if (t.dataset.checked) { (f.status ||= {})[t.dataset.checked] = 'checked'; dirty = true; renderLists(); return; }
    const a = t.dataset.a;
    if (a === 'auto-joints') { joints = autoJoints(alphaOf(data), W, H, project().slots[dir].angle, project().turn, project().settings.restPose); dirty = true; }
    if (a === 'auto-split') { labels = autoSplit(data, joints, defs(), enabled()); f.status = {}; dirty = true; }
    if (a === 'auto-order') { f.order = depthOrder(defs(), project().slots[dir].angle, project().turn, project().settings.restPose); dirty = true; }
    if (a === 'copy-joints') await autoAll();
    if (a === 'save') await save();
    refreshCut(); render(); renderLists();
  }));
  root.addEventListener('change', ctx.handle(async event => {
    const t = event.target, f = frame();
    if (t === $('dir')) { if (dirty && !confirm('保存していない変更を破棄しますか？')) { t.value = dir; return; } dirty = false; await load(Number(t.value)); return; }
    if (t.dataset.edit) {
      const [id, key] = t.dataset.edit.split(':');
      ((f.edits ||= {})[id] ||= {})[key] = Number(t.value);
    }
    if (t.dataset.bone) defs().find(d => d.id === t.dataset.bone).bone = t.value;
    if (t.dataset.parent !== undefined) (project().skeleton.parents ||= {})[t.dataset.parent] = t.value || null;
    if (t.dataset.enable) {
      const list = new Set(project().parts.enabled || []);
      t.checked ? list.add(t.dataset.enable) : list.delete(t.dataset.enable);
      project().parts.enabled = [...list];
      if (!f.order.includes(t.dataset.enable)) f.order.push(t.dataset.enable);
    }
    if (t.dataset.jx) joints[t.dataset.jx][0] = Number(t.value);
    if (t.dataset.jy) joints[t.dataset.jy][1] = Number(t.value);
    if (t.dataset.art && t.files[0]) {
      const result = await ctx.upload(`/api/hunter2d/${project().id}/part?dir=${dir}&part=${t.dataset.art}&kind=art`, t.files[0]);
      const path = result.parts.directions[String(dir)].art[t.dataset.art];
      (frame().art ||= {})[t.dataset.art] = path;
      art[t.dataset.art] = await loadImage(ctx.url(path) + '?t=' + Date.now());
      // hand-painted art is drawn in cell coordinates (256×512, same pivot as the direction cell)
      ((frame().artOffsets ||= {})[t.dataset.art]) = [0, 0];
      (frame().status ||= {})[t.dataset.art] = 'art';
    }
    if (t === $('overlap') || t.dataset.edit || t.dataset.bone || t.dataset.enable || t.dataset.jx || t.dataset.jy) dirty = true;
    refreshCut(); render(); if (!t.dataset.edit) renderLists();
  }));
  $('overlay').onchange = render;
  $('bend').oninput = renderCheck;

  async function save() {
    const f = frame(), id = project().id;
    (project().skeleton.joints ||= {})[String(dir)] = joints;
    const result = await ctx.upload(`/api/hunter2d/${id}/part?dir=${dir}&kind=labels`, await labelsToBlob(labels));
    f.labels = result.parts.directions[String(dir)].labels;
    for (const def of defs()) {
      const part = cut[def.id];
      if (!part?.canvas || art[def.id]) continue;
      const blob = await new Promise(resolve => part.canvas.toBlob(resolve, 'image/png'));
      await ctx.upload(`/api/hunter2d/${id}/part?dir=${dir}&part=${def.id}`, blob);
    }
    await ctx.save();
    dirty = false;
    ctx.notice(`方向${dir}の部位を保存しました`);
  }
  async function autoAll() {
    for (const slot of project().slots) {
      if (!slot.image || project().skeleton.joints?.[String(slot.index)]) continue;
      const d = pixels(await loadImage(ctx.url(slot.image)));
      (project().skeleton.joints ||= {})[String(slot.index)] = autoJoints(alphaOf(d), W, H, slot.angle, project().turn, project().settings.restPose);
      const f = (project().parts.directions[String(slot.index)] ||= {});
      f.order ||= depthOrder(defs(), slot.angle, project().turn, project().settings.restPose);
    }
    await ctx.save();
    ctx.notice('未設定の方向に関節を自動設定しました（保存済み）');
  }
  return {
    async refresh() { fillDirs(); if (!data || ctx.project().slots[dir]?.image) await load(dir); },
    get state() { return { dir, joints, labels, cut }; },
  };
}
