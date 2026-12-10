import { listBatches, removeBatch } from '/offline-store.js';
import { makePreview } from '/preview.js';

const select = document.getElementById('saved-batch');
const canvas = document.getElementById('viewport');
const controls = document.getElementById('offline-controls');
const message = document.getElementById('offline-message');
let saved = [], preview, loading = false;

async function render() {
  if (loading) return;
  const batch = saved.find(item => item.id === select.value);
  canvas.hidden = !batch;
  controls.hidden = true;
  if (!batch) {
    preview?.clear();
    message.textContent = '保存済みの防具がありません。PC接続中に装着プレビューから保存してください。';
    return;
  }
  loading = true;
  select.disabled = true;
  message.textContent = '防具を読み込み中…';
  try {
    preview ??= await makePreview(canvas);
    preview.clear();
    for (const { glb, ...job } of batch.models) await preview.load(job, true, await glb.arrayBuffer());
    message.textContent = 'ドラッグで回転、ピンチで拡大・縮小。';
    controls.hidden = false;
  } finally {
    select.disabled = false;
    loading = false;
  }
}

async function refresh() {
  saved = (await listBatches()).sort((a, b) => b.saved - a.saved);
  select.replaceChildren(...saved.map(row => new Option(row.name, row.id)));
  await render();
}

function report(error) {
  message.textContent = '保存済みの防具を開けませんでした。' + error.message;
}

select.onchange = () => render().catch(report);
document.getElementById('offline-pose').onchange = event => preview?.pose(event.target.value);
document.querySelectorAll('[data-angle]').forEach(button => {
  button.onclick = () => preview?.angle(Number(button.dataset.angle));
});
document.getElementById('remove-offline').onclick = async () => {
  if (!window.confirm('選んだ防具をこの端末から削除しますか？')) return;
  try {
    await removeBatch(select.value);
    await refresh();
  } catch (error) { report(error); }
};
refresh().catch(report);
