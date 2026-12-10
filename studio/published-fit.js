import { fitNumberField } from '/fit-controls.js';
const editor = document.getElementById('published-fit');
const form = editor.querySelector('form');
const set = form.elements.set;
const part = form.elements.part;
const fields = editor.querySelector('.published-fields');
const message = editor.querySelector('output');
const labels = {head:'頭',body:'胴',waist:'腰',shoulderL:'左肩',shoulderR:'右肩',upperArmL:'左上腕',upperArmR:'右上腕',armL:'左前腕',armR:'右前腕',legL:'左脚',legR:'右脚'};
const settings = {armPitch:'側面の角度（°）',upperOffset:'上腕の位置',wristOffset:'手首からの位置',frontOffset:'前方への移動',outerOffset:'左右への移動',waistFollow:'脚への追従'};
let sets;
async function request(body) {
  const response = await fetch('/api/published-armor', body && {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function showFields() {
  const fit = sets[set.value].parts[part.value];
  fields.replaceChildren();
  function input(key, label, value) {
    const number = document.createElement('input');
    const [min, max] = key === 'armPitch' ? [-180, 180] : key === 'waistFollow' ? [0, 1] :
      typeof key === 'number' && key < 3 ? [0.01, 2] : [-2, 2];
    Object.assign(number, { name: key, type: 'number', step: 'any', required: true, min, max, value });
    number.id = 'published-fit-' + key;
    fields.append(fitNumberField(number, label, key === 'armPitch' ? 1 : key === 'waistFollow' ? 0.01 : 0.005));
  }
  ['幅','高さ','奥行き','左右位置','高さ位置','前後位置'].forEach((label, i) => input(i,label,fit.bounds[i]));
  for (const [key,label] of Object.entries(settings)) {
    if (key in fit || (key === 'armPitch' && /^(upperArm|arm)/.test(part.value))) input(key,label,fit[key] ?? 0);
  }
}
function formValues() {
  return Object.fromEntries([...fields.querySelectorAll('input')].map(input => [input.name, input.valueAsNumber]));
}

function previewJob(key, name) {
  const fit = sets[key].parts[name];
  const nativeStem = '/img/3d/hunter/' + key + '_' + name;
  return { id: 'published:' + key + ':' + name, part: name, fit, nativeStem, modelUrl: nativeStem + '.glb',
    coversFace: Boolean(fit.coversFace) };
}

export function setupPublishedFit({ begin, getPreview, ready }) {
  let revision = 0, preview, loadedSet;
  const submit = form.querySelector('button');

  async function chooseSet() {
    const ticket = ++revision;
    const key = set.value;
    const models = Object.keys(sets[key].parts);
    part.replaceChildren(...models.filter(name => Array.isArray(sets[key].parts[name].bounds))
      .map(name => new Option(labels[name] ?? name, name)));
    showFields();
    part.disabled = true;
    submit.disabled = true;
    begin();
    preview = await getPreview();
    if (!editor.open || ticket !== revision) return;
    preview.clear();
    loadedSet = null;
    const failures = [];
    const selectedPart = part.value;
    for (const name of [...models.filter(name => name !== selectedPart), selectedPart].filter(Boolean)) {
      if (ticket !== revision || !editor.open) return;
      try {
        await preview.load(previewJob(key, name), true);
      } catch (error) {
        failures.push(labels[name] ?? name);
      }
    }
    if (ticket !== revision || !editor.open) return;
    loadedSet = key;
    part.disabled = false;
    submit.disabled = !preview.selectPart(selectedPart, previewJob(key, selectedPart).id);
    message.textContent = failures.length ? '読み込めなかった部位：' + failures.join('、') : '';
    ready();
  }

  function choosePart() {
    showFields();
    submit.disabled = !preview?.selectPart(part.value, previewJob(set.value, part.value).id);
  }

  function report(error) { message.textContent = error.message; }

  set.addEventListener('change', () => chooseSet().catch(report));
  part.addEventListener('change', choosePart);
  fields.addEventListener('input', () => {
    if (submit.disabled || !form.checkValidity() || loadedSet !== set.value) return;
    const values = formValues();
    const fit = { ...sets[set.value].parts[part.value], bounds: Array.from({ length: 6 }, (_, i) => values[i]) };
    for (const key of Object.keys(settings)) if (Object.hasOwn(values, key)) fit[key] = values[key];
    preview.refit(fit);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const key = set.value, slot = part.value;
    submit.disabled = true;
    try {
      sets[key].parts[slot] = await request({ set: key, part: slot, values: formValues(), previous: sets[key].parts[slot] });
      message.textContent = '装着設定をこのPCのゲームに保存しました。';
    } catch (error) { report(error); }
    finally { if (loadedSet === key && part.value === slot) submit.disabled = false; }
  });

  editor.addEventListener('toggle', async () => {
    if (!editor.open) { revision++; return; }
    try {
      if (!sets) {
        sets = (await request()).sets;
        const keys = Object.entries(sets).filter(([, row]) => Object.values(row.parts).some(fit => Array.isArray(fit.bounds)));
        set.replaceChildren(...keys.map(([id, row]) => new Option(row.label, id)));
        set.disabled = false;
      }
      if (editor.open && set.value) await chooseSet();
    } catch (error) { report(error); }
  });
}
