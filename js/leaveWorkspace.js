import { cloudSync } from './cloudSync.js';
import { getAccountClient } from './cloudClient.js';

export async function leaveWorkspace(button, status) {
  button.disabled = true;
  try {
    if (cloudSync.db.lastSaveError) throw new Error('Save your pending changes before leaving this tab.');
    if (globalThis.axiomAccount) {
      status.textContent = 'Checking your saved changes…';
      if (cloudSync.meta.pending) await cloudSync.retry();
      if (cloudSync.meta.pending) throw new Error('Finish syncing your changes before signing out.');
      const client = await getAccountClient();
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
    }
    sessionStorage.removeItem('studia-entry');
    sessionStorage.removeItem('axiom-admin-auth');
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('axiom_target_')) sessionStorage.removeItem(key);
    }
    location.replace(location.pathname + '?intro=1');
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
}
