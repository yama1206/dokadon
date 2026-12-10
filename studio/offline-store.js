async function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dokadon-offline-preview', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('batches', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function batches(mode, operation) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('batches', mode);
      const request = operation(tx.objectStore('batches'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || request.error);
    });
  } finally {
    db.close();
  }
}

export function listBatches() {
  return batches('readonly', store => store.getAll());
}

export function removeBatch(id) {
  return batches('readwrite', store => store.delete(id));
}

async function prepareOffline() {
  if (!isSecureContext || !navigator.serviceWorker) {
    throw new Error('HTTPSのStudioで端末に保存できます。');
  }
  const registration = await navigator.serviceWorker.register('/sw.js');
  const worker = registration.installing || registration.waiting || registration.active;
  if (worker && !['activated', 'redundant'].includes(worker.state)) {
    await new Promise(resolve => {
      const ready = () => {
        if (['activated', 'redundant'].includes(worker.state)) {
          worker.removeEventListener('statechange', ready);
          resolve();
        }
      };
      worker.addEventListener('statechange', ready);
      ready();
    });
  }
  if (!await caches.match('/offline')) {
    throw new Error('オフライン画面を準備できませんでした。再読み込みしてからもう一度保存してください。');
  }
}

export async function saveBatch(id, name, jobs) {
  await prepareOffline();
  const models = [];
  for (const { id, attempt, part, fit, transform, coversFace } of jobs) {
    const response = await fetch('/jobs/' + id + '/armor.glb?attempt=' + attempt);
    if (!response.ok) throw new Error('防具のGLBを保存できませんでした。');
    models.push({ id, attempt, part, fit, transform, coversFace, glb: await response.blob() });
  }
  await batches('readwrite', store => store.put({ id, name, models, saved: Date.now() }));
}
