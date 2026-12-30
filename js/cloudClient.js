import { cloudConfig } from './cloudConfig.js';

let clients;
let account;

// Keep the guest refresh token and administrator login completely separate.
// An email confirmation can open in another tab of this same browser.
export async function getAccountClient() {
  if (!cloudConfigured()) throw new Error('Account sign-in is unavailable. Guest mode still works.');
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.57.4');
  const store = key => key.endsWith('-code-verifier') ? localStorage : sessionStorage;
  return account ??= createClient(cloudConfig.url, cloudConfig.publishableKey, {
    auth: {
      flowType: 'pkce', detectSessionInUrl: false, storageKey: 'studia-account-auth',
      storage: {
        getItem: key => store(key).getItem(key),
        setItem: (key, value) => store(key).setItem(key, value),
        removeItem: key => store(key).removeItem(key)
      }
    }
  });
}
export function cloudConfigured() {
  return Boolean(cloudConfig.url && cloudConfig.publishableKey);
}

export async function getCloudClients() {
  if (!cloudConfigured()) throw new Error('Cloud setup is pending. Your work stays in this browser.');
  if (!clients) {
    clients = (async () => {
      const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.57.4');
      const options = { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false };
      return {
        visitor: globalThis.axiomAccount ? await getAccountClient() : createClient(cloudConfig.url, cloudConfig.publishableKey, {
          auth: { ...options, storageKey: 'axiom-visitor-auth', storage: localStorage }
        }),
        admin: createClient(cloudConfig.url, cloudConfig.publishableKey, {
          auth: { ...options, storageKey: 'axiom-admin-auth', storage: sessionStorage }
        })
      };
    })().catch(error => { clients = null; throw error; });
  }
  return clients;
}
