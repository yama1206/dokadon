export async function setupContent({ $, api, handle, notice, element, parts, showArmor, openRegisteredPreview }) {
  const slots = { head: '頭', body: '胴', arms: '腕', waist: '腰', legs: '脚' };
  const form = $('armor-record');
  const field = name => form.elements.namedItem(name);
  const meta = await api('/api/armor-options');
  let status, models = [], id = '', icon = '';
  const options = (select, entries, empty) => select.replaceChildren(
    ...(empty == null ? [] : [element('option', empty, '')]),
    ...entries.map(([key, label]) => element('option', label, key)),
  );
  const stages = Object.entries(meta.stages).map(([key, row]) => [key, row.name]);
  const materialNames = stages.flatMap(([stage, name]) =>
    meta.stages[stage].materials.map((material, i) => ['s'+stage+'_'+i, name+' / '+material]));
  const questNames = { k1: '討伐1', k2: '討伐2', ex: '探索', x1: '強敵1', x2: '強敵2', u: '緊急' };
  options(field('slot'), Object.entries(slots));
  options(field('stage'), stages);
  options(field('unlock'), stages.flatMap(([key, name]) => Object.entries(questNames).map(
    ([type, label]) => ['s'+key+type, name+' / '+label])), 'ステージ解放のみ');
  options($('model-part'), Object.entries(parts), 'すべて');
  options($('model-stage'), stages, 'すべて');
  options($('model-monster'), Object.entries(meta.enemies), 'すべて');

  function addValue(container, choices, key = '', amount = 1) {
    const row = element('div');
    row.className = 'actions value-row';
    const select = element('select');
    options(select, choices, '選択してください');
    select.value = key;
    const count = element('input', null, amount);
    count.type = 'number';
    count.min = 1;
    count.max = container === 'record-skills' ? 100 : 999;
    count.setAttribute('aria-label', container === 'record-skills' ? 'ポイント' : '個数');
    const remove = element('button', '削除');
    remove.type = 'button';
    remove.onclick = () => row.remove();
    row.append(select, count, remove);
    $(container).append(row);
  }
  function values(container) {
    const values = {};
    for (const row of $(container).children) {
      const key = row.querySelector('select').value;
      if (!key) continue;
      if (Object.hasOwn(values, key)) throw new Error('同じ素材またはスキルが重複しています。');
      values[key] = row.querySelector('input').valueAsNumber;
    }
    return values;
  }
  function modelSelect(refs = {}) {
    $('record-models').replaceChildren(...meta.slots[field('slot').value].map(part => {
      const label = element('label', parts[part]);
      const select = element('select');
      select.dataset.part = part;
      options(select, models.filter(model => model.part === part).map(model =>
        [model.id, model.name+' / '+new Date(model.created*1000).toLocaleString('ja-JP')]), '変更・指定なし');
      select.value = refs[part] || '';
      label.append(select);
      return label;
    }));
  }
  function monsterSelect(value = '') {
    options(field('monster'), meta.stages[field('stage').value].enemies.map(key => [key, meta.enemies[key]]), '指定なし');
    field('monster').value = value;
  }
  function load(row = {}) {
    id = row.id || '';
    icon = row.icon && !row.icon.includes('/') ? row.icon : '';
    field('slot').disabled = !!(meta.existing[id] || status.published[id]);
    field('slot').value = row.slot || 'head';
    field('stage').value = row.stage || '1';
    monsterSelect(row.monster);
    for (const name of ['name', 'description', 'unlock']) field(name).value = row[name] || '';
    field('hp').value = row.hp ?? 0;
    field('rarity').value = row.rarity || 0;
    $('record-icon').value = '';
    $('record-icon-status').textContent = row.icon ? '登録済みの画像を使用します。' : '画像未指定の場合はモデルの正面画像を使います。';
    for (const [key, choices] of [['materials', materialNames], ['skills', Object.entries(meta.skills)]]) {
      $('record-'+key).replaceChildren();
      for (const [value, amount] of Object.entries(row[key] || {})) addValue('record-'+key, choices, value, amount);
    }
    modelSelect(row.models);
    $('armor-record-list').value = id;
    $('preview-registered').disabled = !id;
  }
  function collect() {
    return { id, icon, name: field('name').value, slot: field('slot').value,
      description: field('description').value, stage: Number(field('stage').value), monster: field('monster').value,
      hp: field('hp').valueAsNumber, rarity: field('rarity').valueAsNumber || 0, unlock: field('unlock').value,
      materials: values('record-materials'), skills: values('record-skills'),
      models: Object.fromEntries([...$('record-models').querySelectorAll('select')]
        .filter(select => select.value).map(select => [select.dataset.part, select.value])) };
  }
  const allRows = () => ({...meta.existing, ...status.published, ...status.drafts});
  async function refresh() {
    [status, models] = await Promise.all([api('/api/content'), api('/api/models')]);
    options($('armor-record-list'), Object.values(allRows()).map(row =>
      [row.id, row.name+' / '+slots[row.slot]+(status.drafts[row.id] ? '（下書き）' : '')]), '新規防具');
    $('armor-record-list').value = id;
    $('release-changes').replaceChildren(...(status.changes.length ? status.changes.map(change =>
      element('li', change.action+' '+change.name+'（'+change.id+'）')) : [element('li', '仮反映中の変更はありません。')]));
    $('release-armor').disabled = !status.changes.length || status.trialBase !== status.revision;
    options($('rollback-snapshot'), status.backups.map(key => [key, key.slice(0, 12)]), '選択してください');
    renderModels();
  }
  function renderModels() {
    const term = $('model-query').value.trim().toLowerCase();
    const visible = models.filter(row =>
      (!term || row.name.toLowerCase().includes(term)) &&
      (!$('model-part').value || row.part === $('model-part').value) &&
      (!$('model-stage').value || String(row.stage) === $('model-stage').value) &&
      (!$('model-monster').value || row.monster === $('model-monster').value) &&
      (!$('model-usage').value || (row.usage || '未使用') === $('model-usage').value));
    const cards = visible.reverse().map(row => {
      const card = element('article');
      card.className = 'job model-card';
      const image = element('img');
      image.src = '/jobs/'+row.id+'/front.png';
      image.alt = row.name+' '+parts[row.part];
      image.loading = 'lazy';
      card.append(image, element('strong', image.alt),
        element('p', [row.usage || '未使用', meta.stages[row.stage]?.name, meta.enemies[row.monster],
          (row.triangles || 0).toLocaleString()+' 三角形', Math.ceil(row.bytes/1024)+' KiB'].filter(Boolean).join(' ／ ')));
      for (const [name, fn] of [
        ['3Dで装着', () => showArmor(row.id)],
        ['防具登録に使う', () => register(row.id)],
        ['この部位を再生成', async () => {
          await api('/api/jobs/'+row.id+'/regenerate', {});
          location.hash = 'history';
          notice('元のモデルを保持し、再生成をキューに追加しました。');
        }],
      ]) {
        const button = element('button', name);
        button.onclick = handle(fn);
        card.append(button);
      }
      return card;
    });
    $('model-list').replaceChildren(...(cards.length ? cards : [element('p', '該当する生成済みモデルはありません。')]));
  }
  const batchForm = $('armor-batch');
  const batchField = name => batchForm.elements.namedItem(name);
  let batchId;
  const bosses = stage => Object.keys(meta.stages[stage].bossMaterials);
  options(batchField('stage'), stages);
  function batchBosses() {
    options(batchField('monster'), bosses(batchField('stage').value).map(key => [key,meta.enemies[key]]), '選択してください');
  }
  function updateBatchName() {
    const bossName = meta.enemies[batchField('monster').value];
    if (bossName) batchField('name').value = bossName;
  }
  batchField('stage').onchange = batchBosses;
  batchField('monster').onchange = updateBatchName;
  function registerBatch(batch, name) {
    batchId = batch;
    batchField('name').value = name;
    const known = Object.keys(meta.enemies).find(key => name === meta.enemies[key] + 'の防具');
    const stage = stages.find(([key]) => bosses(key).includes(known));
    batchField('stage').value = stage?.[0] || stages[0][0];
    batchBosses();
    if (stage) {
      batchField('monster').value = known;
      updateBatchName();
    }
    batchForm.hidden = false;
    location.hash = 'data';
    requestAnimationFrame(() => batchForm.scrollIntoView({block:'start'}));
  }
  batchForm.onsubmit = handle(async event => {
    event.preventDefault();
    const button = batchForm.querySelector('button');
    button.disabled = true;
    try {
      const {ids} = await api('/api/content/trial-batch', {
        batch: batchId, name: batchField('name').value, stage: Number(batchField('stage').value),
        monster: batchField('monster').value, count: batchField('count').valueAsNumber,
      });
      await refresh();
      load(status.drafts[ids.head]);
      $('trial-outfit-link').href = '/trial/hunt3d.html?' + new URLSearchParams({
        outfit: Object.values(ids).join(','),
      });
      $('trial-outfit-link').hidden = false;
      notice('防具一式をテスト用ゲームに仮反映しました。');
      $('release-changes').scrollIntoView({block:'start'});
    } finally { button.disabled = false; }
  });

  async function register(jobId) {
    await refresh();
    const model = models.find(row => row.id === jobId);
    if (!model) throw new Error('生成済みモデルが見つかりません');
    const slot = Object.keys(slots).find(key => meta.slots[key].includes(model.part));
    const refs = Object.fromEntries(models.filter(row => row.batch === model.batch && meta.slots[slot].includes(row.part))
      .map(row => [row.part, row.id]));
    load({ name: model.monster ? armorName(model.monster, slot) : model.name+' '+slots[slot],
      slot, models: refs, stage: model.stage, monster: model.monster });
    location.hash = 'data';
  }
  function armorName(monster, slot) {
    return meta.enemies[monster] + 'の' + meta.slotNames[slot];
  }
  function updateArmorName() {
    const monster = field('monster').value;
    if (monster) field('name').value = armorName(monster, field('slot').value);
  }
  field('slot').onchange = () => {
    modelSelect();
    updateArmorName();
  };
  field('stage').onchange = () => monsterSelect();
  field('monster').onchange = () => {
    updateArmorName();
    const stage = field('stage').value;
    const index = meta.stages[stage].bossMaterials[field('monster').value];
    if (index == null) return;
    const key = 's'+stage+'_'+index;
    if (!$('record-materials').querySelectorAll('select').length || ![...$('record-materials').querySelectorAll('select')].some(select => select.value === key)) {
      addValue('record-materials', materialNames, key);
    }
  };
  $('record-material-add').onclick = () => addValue('record-materials', materialNames);
  $('record-skill-add').onclick = () => addValue('record-skills', Object.entries(meta.skills));
  $('record-icon').onchange = handle(async event => {
    const file = event.target.files[0];
    if (!file) return;
    ({id: icon} = await api('/api/image', file));
    $('record-icon-status').textContent = file.name;
  });
  $('preview-registered').onclick = handle(() => openRegisteredPreview(id));
  $('armor-new').onclick = () => load();
  $('armor-copy').onclick = handle(() => {
    const row = collect();
    load({...row, id: '', name: (row.name+'の複製').slice(0, 80)});
  });
  $('armor-record-list').onchange = event => load(allRows()[event.target.value]);
  form.onsubmit = handle(async event => {
    event.preventDefault();
    const row = await api('/api/content/draft', collect());
    id = row.id;
    await refresh();
    load(row);
    notice('防具の下書きを保存しました。');
  });
  $('armor-check').onclick = handle(async () => {
    await api('/api/content/check', collect());
    notice('ID・素材・装備部位と3Dファイルの検査に通りました。');
  });
  $('armor-trial').onclick = handle(async () => {
    const row = await api('/api/content/trial', collect());
    id = row.id;
    await refresh();
    load(row);
    notice('テスト用のゲームに仮反映しました。');
  });
  for (const [button, action, message] of [
    ['release-armor', 'release', 'このPCのゲームデータに正式登録しました。'],
    ['backup-armor', 'backup', '現在のゲームデータをバックアップしました。'],
    ['rollback-armor', 'rollback', 'バックアップの内容に戻しました。'],
    ['discard-trial', 'discard-trial', '仮反映を取り消しました。'],
    ['commit-armor', 'commit', 'ゲームデータをコミットしました。'],
    ['push-armor', 'push', '開発ブランチをプッシュしました。'],
  ]) {
    $(button).onclick = handle(async () => {
      await api('/api/content/'+action, {
        confirmation: $('release-confirm').value.trim(), snapshot: $('rollback-snapshot').value,
      });
      $('release-confirm').value = '';
      await refresh();
      notice(message);
    });
  }
  for (const name of ['query', 'part', 'stage', 'monster', 'usage']) $('model-'+name).oninput = renderModels;
  await refresh();
  load();
  addEventListener('hashchange', handle(async () => {
    if (['#assets', '#data'].includes(location.hash)) {
      const refs = collect().models;
      await refresh();
      modelSelect(refs);
    }
  }));
  return { register, registerBatch };
}
