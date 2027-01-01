import { mergeWorkspaces } from './workspaceMerge.js';
import { showReview, backupStore } from './syncReview.js';
import { db } from './db.js';
import { cloudConfigured, getCloudClients } from './cloudClient.js';

const META_KEY = (globalThis.axiomScope || '') + 'axiom-cloud-sync-v1';
const LOCAL_KEY = (globalThis.axiomScope || '') + 'axiom_studia_database_v16';
const BASE_KEY = (globalThis.axiomScope || '') + 'axiom-cloud-base-v1';
function workspaceJSON(value) {
  // Postgres JSONB reorders object keys; equality must ignore that ordering.
  return JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
async function fingerprint(snapshot) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(snapshot));
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}
export class CloudSync {
  constructor(database = db, storage = localStorage, clientFactory = getCloudClients) {
    this.db = database;
    this.storage = storage;
    // Account baselines must not crowd guest edits out of localStorage.
    this.baseStorage = globalThis.axiomAccount ? sessionStorage : storage;
    this.clientFactory = clientFactory;
    this.listeners = new Set();
    this.hydration = 0;
    this.status = cloudConfigured() ? 'saving' : 'setup';
    this.message = '';
    this.meta = this.db.cloudState || this.readMeta();
    // Pin the matching snapshot before another tab advances the shared cache.
    if (this.meta.uid) {
      const payload = this.loadBase();
      if (payload) this.base = { uid: this.meta.uid, revision: this.meta.revision, payload };
      else if (this.db.cloudState?.pending === false) this.rememberBase(this.db.data, this.meta.revision);
    }
    this.db.beforeSave = () => {
      if (!this.applying) {
        this.meta.pending = true;
        this.meta.editedAt = new Date().toISOString();
      }
      this.db.cloudState = { ...this.meta };
    };
    this.db.subscribe(() => {
      if (this.applying) return;
      this.meta.pending = true;
      try { this.writeMeta(); } catch { this.setStatus('retry', 'Browser storage is full. Keep this tab open and retry.'); }
      // Timer checkpoints stay durable locally without restarting a failed upload every second.
      if (cloudConfigured() && globalThis.navigator?.onLine === false) {
        if (!['retry', 'conflict'].includes(this.status)) this.setStatus('retry');
        return;
      }
      if (this.retryTimer != null) return;
      if (this.status !== 'retry') this.setStatus(this.db.lastSaveError ? 'retry' : (cloudConfigured() ? 'saving' : 'setup'));
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.retry(), 650);
    });
  }
  readMeta() {
    try { return JSON.parse(this.storage.getItem(META_KEY)) || { revision: 0, pending: true }; }
    catch { return { revision: 0, pending: true }; }
  }
  rememberBase(payload, revision) {
    this.base = { uid: this.meta.uid, revision, payload: JSON.parse(workspaceJSON(payload)) };
    try {
      const previous = this.baseStorage.getItem(BASE_KEY);
      const old = JSON.parse(previous);
      if (old && old.uid === this.meta.uid && old.revision !== revision)
        this.baseStorage.setItem(BASE_KEY + '-previous', previous);
    } catch { /* Prioritize the current checkpoint when storage is limited. */ }
    try { this.baseStorage.setItem(BASE_KEY, JSON.stringify(this.base)); } catch { /* In-memory merging remains available. */ }
  }
  loadBase() {
    for (const key of [null, BASE_KEY, BASE_KEY + '-previous']) {
      try {
        const base = key ? JSON.parse(this.baseStorage.getItem(key)) : this.base;
        if (base?.payload && base.uid === this.meta.uid && base.revision === this.meta.revision) return base.payload;
      } catch { /* Try the next checkpoint. */ }
    }
    return null;
  }
  recoveryCopy() {
    return { uid: this.meta.uid, local: this.db.data, remote: this.conflict.remote,
      base: this.conflict.base, revision: this.meta.revision, savedAt: new Date().toISOString() };
  }
  validateReview(reviewed, snapshot) {
    if (!reviewed || !this.conflict || this.running || snapshot !== JSON.stringify(this.db.data)
      || reviewed.remote.revision !== this.conflict.remote.revision
      || workspaceJSON(reviewed.remote.payload) !== workspaceJSON(this.conflict.remote.payload)
      || workspaceJSON(reviewed.base) !== workspaceJSON(this.conflict.base))
      throw new Error('The workspace changed. Close and reopen Review changes.');
    const stored = JSON.parse(this.storage.getItem(LOCAL_KEY));
    if (stored) {
      if (stored.__axiomCloud?.uid && stored.__axiomCloud.uid !== this.meta.uid)
        throw new Error('The browser workspace owner changed. Download both versions before continuing.');
      delete stored.__axiomCloud;
      if (workspaceJSON(stored) !== workspaceJSON(this.db.data))
        throw new Error('Another tab has different edits. Download both versions and check that tab first.');
    }
  }
  async resolveConflict(prefer, reviewed = this.conflict, snapshot = JSON.stringify(this.db.data)) {
    this.validateReview(reviewed, snapshot);
    const { base, remote } = reviewed;
    const { value } = mergeWorkspaces(base, this.db.data, remote.payload, prefer);
    const key = (globalThis.axiomScope || '') + 'axiom-cloud-recovery-' + Date.now() + '-' + crypto.randomUUID();
    const copy = this.recoveryCopy();
    const encoded = JSON.stringify(copy);
    try {
      if (encoded.length > 250000 && globalThis.indexedDB) {
        await backupStore('add', JSON.parse(encoded), key);
      } else this.storage.setItem(key, encoded);
    } catch {
      throw new Error('Backup failed. Download both versions and free browser storage before applying changes.');
    }
    this.validateReview(reviewed, snapshot);
    const prior = { data: this.db.data, meta: this.meta, state: this.db.cloudState };
    this.meta = { ...this.meta, revision: remote.revision };
    try {
      this.applyMerged(value);
    } catch (error) {
      this.db.data = prior.data;
      this.db.cloudState = prior.state;
      this.meta = prior.meta;
      throw error;
    }
    this.rememberBase(remote.payload, remote.revision);
    this.conflict = null;
    await this.retry();
  }
  applyMerged(value) {
    this.meta.pending = true;
    delete this.meta.upload;
    this.applying = true;
    try {
      this.db.data = JSON.parse(workspaceJSON(value));
      this.db.save();
      this.hydration++;
    } finally { this.applying = false; }
    if (this.db.lastSaveError) throw new Error('Could not keep the merged work in browser storage. Free storage and retry.');
    // The atomic workspace already contains the authoritative revision.
    try { this.writeMeta(); } catch { /* Retry refreshes the secondary metadata. */ }
    this.setStatus('saving');
  }
  writeMeta() { this.storage.setItem(META_KEY, JSON.stringify(this.meta)); }
  adoptSavedWorkspace() {
    if (this.meta.pending) return;
    let stored;
    try { stored = JSON.parse(this.storage.getItem(LOCAL_KEY)); } catch { return; }
    const nextMeta = stored?.__axiomCloud;
    if (!nextMeta || nextMeta.pending || nextMeta.revision < this.meta.revision ||
        (this.meta.uid && this.meta.uid !== nextMeta.uid)) return;

    delete stored.__axiomCloud;
    this.meta = { ...nextMeta };
    this.rememberBase(stored, nextMeta.revision);
    this.db.cloudState = { ...nextMeta };
    if (workspaceJSON(stored) === workspaceJSON(this.db.data)) return;

    this.applying = true;
    try {
      this.db.data = stored;
      this.hydration++;
      this.db.notify();
    } finally { this.applying = false; }
    this.setStatus('saved');
  }
  checkpoint() {
    // Do not overwrite another tab's newer durable outbox while acknowledging
    // this tab's request. Its own embedded base revision remains authoritative.
    const stored = this.storage.getItem(LOCAL_KEY);
    if (stored) {
      const payload = JSON.parse(stored);
      delete payload.__axiomCloud;
      if (workspaceJSON(payload) !== workspaceJSON(this.db.data)) return;
    }
    this.applying = true;
    try { this.db.save(); } finally { this.applying = false; }
    if (this.db.lastSaveError) throw new Error('Cloud saved, but browser recovery storage is unavailable. Keep this tab open and retry.');
  }
  subscribe(listener) { this.listeners.add(listener); listener(this); return () => this.listeners.delete(listener); }
  setStatus(status, message = '') {
    this.status = status; this.message = message;
    this.listeners.forEach(listener => listener(this));
  }
  async identity(client) {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    let session = data.session;
    if (globalThis.axiomAccount) {
      const uid = globalThis.axiomAccount.id;
      if (session?.user?.is_anonymous !== false || session.user.id !== uid ||
          (this.meta.uid && this.meta.uid !== uid)) {
        throw new Error('Sign in to the same account again. Your edits remain in this browser.');
      }
      this.meta.uid = uid;
      this.writeMeta();
      return uid;
    }
    const durable = this.readMeta();
    if (!this.meta.uid && durable.uid) this.meta.uid = durable.uid;
    if (!session) {
      // Never silently replace a previously assigned identity after token loss.
      if (this.meta.uid) throw new Error('The anonymous session is unavailable. This browser still holds your work; its cloud identity cannot be replaced automatically.');
      const result = await client.auth.signInAnonymously();
      if (result.error) throw result.error;
      session = result.data.session;
    }
    if (!session?.user?.is_anonymous) throw new Error('An anonymous visitor session is required.');
    if (this.meta.uid && this.meta.uid !== session.user.id) throw new Error('Workspace identity mismatch. Your local work has been kept.');
    this.meta.uid = session.user.id;
    this.writeMeta();
    return session.user.id;
  }
  async retry() {
    if (!cloudConfigured()) { this.setStatus('setup'); return; }
    clearTimeout(this.timer);
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (globalThis.navigator?.onLine === false) {
      if (!['retry', 'conflict'].includes(this.status)) this.setStatus('retry');
      return;
    }
    if (this.running) { this.again = true; return this.running; }
    const run = () => this.sync();
    this.running = (globalThis.navigator?.locks
      ? navigator.locks.request('axiom-cloud-workspace', run) : run())
      .catch(error => {
        this.again = false;
        clearTimeout(this.timer);
        this.setStatus('retry', error.message || 'Connection failed. Your changes are waiting in this browser.');
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => this.retry(), 30000);
      }).finally(() => {
        this.running = null;
        if (this.again) { this.again = false; this.retry(); }
      });
    return this.running;
  }
  async sync() {
    this.adoptSavedWorkspace();
    if (this.status !== 'retry') this.setStatus('saving');
    // Keep this tab's base revision. Adopting another tab's newer revision would
    // allow a stale local snapshot to overwrite that tab's changes.
    const { visitor } = await this.clientFactory();
    const uid = await this.identity(visitor);
    const beforeRead = workspaceJSON(this.db.data);
    const table = globalThis.axiomAccount ? 'account_workspaces' : 'workspaces';
    const { data: remote, error } = await visitor.from(table).select('payload, revision').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    // A request may commit but lose its response while more edits are queued.
    // Recognize its exact payload and advance the base without losing those edits.
    if (remote && this.meta.upload && remote.revision === this.meta.upload.revision + 1
      && await fingerprint(workspaceJSON(remote.payload)) === this.meta.upload.hash) {
      this.meta.revision = remote.revision;
      this.rememberBase(remote.payload, remote.revision);
      delete this.meta.upload;
      this.writeMeta();
    }
    if (remote && !this.meta.pending && beforeRead === workspaceJSON(this.db.data)) {
      if (beforeRead !== workspaceJSON(remote.payload)) {
        this.applying = true;
        try { this.db.data = JSON.parse(JSON.stringify(remote.payload)); this.db.save(); this.hydration++; }
        finally { this.applying = false; }
      }
      if (this.db.lastSaveError) throw new Error('Cloud data loaded, but this browser could not keep a local recovery copy. Free browser storage and retry.');
      this.meta.revision = remote.revision;
      this.rememberBase(remote.payload, remote.revision);
      // A profile migration may remove retired fields while hydrating. Queue
      // that sanitized snapshot against the revision just read, without merging
      // entities or assigning a new owner.
      this.meta.pending = workspaceJSON(this.db.data) !== workspaceJSON(remote.payload);
      this.writeMeta();
      if (this.meta.pending) { this.again = true; return; }
    } else {
      // Whole-workspace compare-and-swap preserves IDs and prevents duplicate migration.
      // A stale tab must never overwrite a newer cloud revision.
      const snapshot = workspaceJSON(this.db.data);
      const expected = this.meta.revision || 0;
      if (remote && (remote.revision !== expected || workspaceJSON(remote.payload) === snapshot)) {
        if (workspaceJSON(remote.payload) !== snapshot) {
          const base = this.loadBase();
          if (base) {
            const merged = mergeWorkspaces(base, this.db.data, remote.payload);
            if (!merged.conflicts) {
              this.meta.revision = remote.revision;
              this.rememberBase(remote.payload, remote.revision);
              this.applyMerged(merged.value);
              this.again = true;
              return;
            }
          }
          this.conflict = { base, remote, checkedAt: new Date().toISOString() };
          this.setStatus('conflict', 'Changes were saved in two places. Review the versions to finish syncing.');
          return;
        }
        this.meta.revision = remote.revision;
        this.rememberBase(remote.payload, remote.revision);
      } else {
        this.meta.upload = { revision: expected, hash: await fingerprint(snapshot) };
        this.writeMeta();
        const result = await visitor.rpc(globalThis.axiomAccount ? 'save_account_workspace' : 'save_workspace', { document: JSON.parse(snapshot), expected_revision: expected });
        if (result.error) throw result.error;
        this.meta.revision = Number(result.data);
        this.rememberBase(JSON.parse(snapshot), this.meta.revision);
      }
      delete this.meta.upload;
      // Changes made during the request remain pending, including after a tab closes.
      this.meta.pending = workspaceJSON(this.db.data) !== snapshot;
      this.writeMeta();
      if (this.meta.pending) { this.again = true; return; }
    }
    // Heartbeats are server-throttled and contain no browsing history.
    if (!globalThis.axiomAccount) {
      const activity = await visitor.rpc('touch_visitor');
      if (activity.error) throw activity.error;
    }
    this.conflict = null;
    this.checkpoint();
    this.setStatus('saved');
  }
}

export const cloudSync = new CloudSync();

export function mountCloudStatus(parent) {
  const element = document.createElement('div');
  element.className = 'cloud-status';
  element.innerHTML = '<span role="status" aria-live="polite"></span> <button class="btn btn-ghost btn-sm" type="button" hidden>Retry</button>';
  parent.append(element);
  element.querySelector('button').onclick = () => cloudSync.status === 'conflict' ? reviewCloudConflict() : cloudSync.retry();
  return cloudSync.subscribe(sync => {
    const labels = { setup: 'Cloud setup pending · work kept in this browser', saving: 'Saving…', saved: 'Saved to cloud', retry: 'Sync pending', conflict: 'Sync needs review' };
    element.querySelector('button').textContent = sync.status === 'conflict' ? 'Review changes' : 'Retry';
    element.querySelector('span').textContent = labels[sync.status];
    element.title = sync.status === 'retry' ? 'Check your connection, then retry syncing.' : labels[sync.status];
    element.querySelector('button').hidden = !['retry', 'conflict'].includes(sync.status);
  });
}

function reviewCloudConflict() {
  if (cloudSync.conflict && !document.getElementById('cloud-conflict-dialog')) showReview(cloudSync);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => cloudSync.retry());
  window.addEventListener('storage', event => {
    if (event.key !== LOCAL_KEY || !event.newValue || cloudSync.meta.pending) return;
    // The other tab may be publishing a checkpoint. Adopt it without reloading
    // this document, so its timer and open dialogs stay alive.
    if (cloudSync.running) cloudSync.again = true;
    else cloudSync.adoptSavedWorkspace();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') cloudSync.retry();
  });
}
