import { mergeWorkspaces } from './workspaceMerge.js';

function download(data, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = name + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function backupStore(method, ...args) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open((globalThis.axiomScope || '') + 'axiom_sync_recovery', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('copies');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('copies', method === 'getAll' ? 'readonly' : 'readwrite');
      const request = tx.objectStore('copies')[method](...args);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function listBackups(container, uid) {
  if (!uid) return;
  function append(copy, key) {
    if (copy?.uid !== uid) return;
    const button = document.createElement('button');
    button.className = 'btn btn-secondary';
    button.textContent = 'Download sync backup · ' + new Date(copy.savedAt).toLocaleString();
    button.onclick = () => download(copy, key);
    container.append(button);
  }
  for (const key of Object.keys(localStorage).filter(k => k.startsWith((globalThis.axiomScope || '') + 'axiom-cloud-recovery-')).sort().reverse()) {
    try { append(JSON.parse(localStorage.getItem(key)), key); } catch { continue; }
  }
  try {
    for (const copy of (await backupStore('getAll')).reverse()) append(copy, 'axiom-sync-' + Date.parse(copy.savedAt));
  } catch { container.append('Large sync backups unavailable in this browser.'); }
}

export function showReview(sync) {
  const conflict = sync.conflict;
  const snapshot = JSON.stringify(sync.db.data);
  const backup = sync.recoveryCopy();
  backup.local = JSON.parse(snapshot);
  const { changes } = mergeWorkspaces(conflict.base, backup.local, conflict.remote.payload);
  const dialog = document.createElement('dialog');
  dialog.id = 'cloud-conflict-dialog';
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', 'cloud-conflict-title');
  dialog.innerHTML = `
    <div class="modal-header"><h3 id="cloud-conflict-title">Review sync changes</h3></div>
    <div class="modal-body">
      <p data-detail></p>
      <p data-times></p>
      <button class="btn btn-secondary" data-download>Download both versions</button>
      <button class="btn btn-secondary" data-fill>Keep unique items and prefer browser for overlaps</button>
      <div data-rows></div>
      <p>Applying saves both originals in this browser under Settings → Workspace Data. Downloads include personal workspace data. Uploaded PDF files are separate.</p>
    </div>
    <div class="modal-footer">
      <span role="alert"></span><span role="status"></span>
      <button class="btn btn-ghost" data-cancel>Cancel</button>
      <button class="btn btn-primary" data-apply disabled>Apply choices</button>
    </div>`;
  const find = selector => dialog.querySelector(selector);
  find('[data-detail]').textContent = conflict.base
    ? 'Independent edits will merge automatically. Choose which value to keep for each overlap.'
    : 'No shared version was found. Choose each difference. A missing item may have been deleted or added on the other side.';
  const time = date => date ? new Date(date).toLocaleString() : 'unknown';
  find('[data-times]').textContent = 'Browser · revision ' + sync.meta.revision + ' · last local edit ' + time(sync.meta.editedAt)
    + ' | Cloud · revision ' + conflict.remote.revision + ' · checked ' + time(conflict.checkedAt);
  find('[data-download]').onclick = () => download(backup, 'axiom-sync-' + Date.now());
  const choices = Array(changes.length).fill(null);
  const update = () => {
    const remaining = choices.filter(v => !v).length;
    find('[role=status]').textContent = remaining + ' of ' + choices.length + ' left';
    find('[data-apply]').disabled = remaining > 0;
  };
  const defaults = [];
  changes.forEach(({ path, local, remote, canCombine }, i) => {
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = path.join(' › ') || 'Workspace';
    row.append(legend);
    for (const [side, value] of [['local', local], ['remote', remote]]) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'difference-' + i;
      if (side === (local === undefined ? 'remote' : 'local')) defaults.push(input);
      input.onchange = () => { choices[i] = side; update(); };
      const preview = document.createElement('pre');
      preview.textContent = value === undefined ? 'Absent · choosing this removes the item' : JSON.stringify(value, null, 2);
      label.append(input, side === 'local' ? ' Browser' : ' Cloud', preview);
      row.append(label);
    }
    if (canCombine) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'difference-' + i;
      input.onchange = () => { choices[i] = 'both'; update(); };
      label.append(input, ' Keep both notes (browser first)');
      row.append(label);
    }
    find('[data-rows]').append(row);
  });
  find('[data-fill]').onclick = () => defaults.forEach(input => input.click());
  update();
  find('[data-cancel]').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());
  find('[data-apply]').onclick = async () => {
    find('[data-apply]').disabled = true;
    try {
      const saving = sync.resolveConflict(choices, conflict, snapshot);
      // Local application is synchronous. Release the modal before the network retry.
      if (!sync.conflict) dialog.close();
      await saving;
      dialog.close();
    } catch (error) {
      find('[role=alert]').textContent = error.message;
      update();
    }
  };
  document.body.append(dialog);
  dialog.showModal();
}
