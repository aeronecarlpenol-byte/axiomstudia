import { getAccountClient } from './cloudClient.js';
import { cloudConfig } from './cloudConfig.js';
import { introView } from './introView.js';

const host = document.getElementById('intro');
const root = introView(host);
const $ = (selector) => root.querySelector(selector);
const email = $('#email'),
  password = $('#pw'),
  message = $('#message');
const guest = $('.guest');
const callback = new URL(location.pathname, location.origin).href;
const workspaceKey = 'axiom_studia_database_v16';
const modeKey = 'studia-entry';
const providers = ['google', 'facebook', 'github'];
let mode,
  busy = false,
  pendingAccount;

function screen(next) {
  mode = next;
  const reset = next === 'reset',
    recovery = next === 'recovery',
    choosing = next === 'choose';
  const signup = next === 'signup';
  $('#heading').textContent = {
    login: 'Welcome',
    signup: 'Create account',
    reset: 'Reset password',
    recovery: 'New password',
    choose: 'Your workspace',
  }[next];
  $('#sub').textContent = {
    login: 'Sign in to sync your studies across devices.',
    signup: 'Create a separate account. Your guest work stays in this browser.',
    reset: 'Open the reset link in this browser to set a new password.',
    recovery: 'Enter a new password of at least 8 characters.',
    choose:
      'This account is empty. Copy your guest data or start fresh. Your original guest workspace stays intact. PDF files stay on this device.',
  }[next];
  $('#providers').hidden = reset || recovery || choosing;
  email.parentElement.hidden = email.disabled = recovery || choosing;
  $('#pass').hidden = password.disabled = reset || choosing;
  $('#forgot').hidden = next !== 'login';
  password.value = '';
  password.type = 'password';
  password.minLength = signup || recovery ? 8 : 1;
  password.autocomplete = signup || recovery ? 'new-password' : 'current-password';
  $('#go').hidden = $('.signup').hidden = choosing;
  $('#go').textContent =
    { login: 'Sign in', signup: 'Create account', reset: 'Send reset link', recovery: 'Save password' }[
      next
    ] || '';
  $('#question').textContent = next === 'login' ? 'New to Axiom Studia?' : 'Already have an account?';
  $('#toggle').textContent = next === 'login' ? 'Create account' : 'Sign in';
  $('#start').hidden = !choosing;
  guest.hidden = choosing;
  message.textContent = '';
}

function check(result) {
  if (result.error) throw result.error;
  return result.data;
}

async function run(action) {
  if (busy) return;
  busy = true;
  message.textContent = 'Please wait…';
  root.querySelector('form').inert = true;
  try {
    await action();
  } catch (error) {
    message.textContent =
      error.name === 'QuotaExceededError'
        ? 'Not enough browser storage. Your guest work has been kept. Free space and retry.'
        : error.message || 'Could not connect. Please try again.';
  } finally {
    busy = false;
    root.querySelector('form').inert = false;
  }
}

async function enter(user = null) {
  if (user) {
    // A page restored via Back must revalidate its tab's account session.
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) location.reload();
    });
  }
  globalThis.axiomAccount = user;
  globalThis.axiomScope = user ? 'member:' + user.id + ':' : '';
  sessionStorage.setItem(modeKey, user ? 'account' : 'guest');
  await import('./app.js');
  document.body.classList.remove('entering');
  host.remove();
}

async function verifiedUser() {
  const client = await getAccountClient();
  const { user } = check(await client.auth.getUser());
  if (!user || user.is_anonymous !== false || !user.email_confirmed_at) {
    throw new Error('Confirm your email address before signing in.');
  }
  return { id: user.id, email: user.email };
}

async function openAccount() {
  const user = await verifiedUser();
  const client = await getAccountClient();
  const key = 'member:' + user.id + ':' + workspaceKey;
  const remote = check(
    await client.from('account_workspaces').select('revision,payload').eq('user_id', user.id).maybeSingle(),
  );
  // Hydrate before importing the database. Never treat an empty seed as an edit.
  if (!localStorage.getItem(key)) {
    if (remote) {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...remote.payload,
          __axiomCloud: { uid: user.id, revision: remote.revision, pending: false },
        }),
      );
    } else if (localStorage.getItem(workspaceKey)) {
      pendingAccount = { user, key };
      screen('choose');
      $('#sub').textContent = user.email + ' · ' + $('#sub').textContent;
      return;
    }
  }
  await enter(user);
}

async function startAccount(copy) {
  const { user, key } = pendingAccount;
  if ((await verifiedUser()).id !== user.id) throw new Error('Account changed. Reload to sign in again.');
  if (copy) {
    const original = localStorage.getItem(workspaceKey);
    const data = JSON.parse(original);
    if (!Array.isArray(data?.tasks) || !Array.isArray(data?.subjects))
      throw new Error('Open the guest workspace before copying it.');
    if (data.__axiomCloud?.pending) throw new Error('Finish syncing the guest workspace before copying it.');
    delete data.__axiomCloud;
    const client = await getAccountClient();
    const existing = check(
      await client.from('account_workspaces').select('revision').eq('user_id', user.id).maybeSingle(),
    );
    if (existing || localStorage.getItem(key))
      throw new Error('This account already has work. Reload to open it.');
    const { copyGuestPdfs } = await import('./pdfStorage.js');
    await copyGuestPdfs('member:' + user.id + ':');
    if (original !== localStorage.getItem(workspaceKey) || localStorage.getItem(key))
      throw new Error('Workspace changed. Reload to review the latest version.');
    // The first upload is a conditional insert. A concurrent account save cannot be replaced.
    const revision = check(
      await client.rpc('save_account_workspace', { document: data, expected_revision: 0 }),
    );
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          ...data,
          __axiomCloud: { uid: user.id, revision: Number(revision), pending: false },
        }),
      );
  }
  await enter(user);
}

screen('login');
$('#toggle').onclick = () => screen(mode === 'login' ? 'signup' : 'login');
$('#forgot').onclick = () => screen('reset');
$('#eye').onclick = () => {
  password.type = password.type === 'password' ? 'text' : 'password';
};
guest.onclick = () => run(() => enter());
$('#copy').onclick = () => run(() => startAccount(true));
$('#empty').onclick = () => run(() => startAccount(false));
$('#cancel-copy').onclick = () =>
  run(async () => {
    const client = await getAccountClient();
    check(await client.auth.signOut({ scope: 'local' }));
    sessionStorage.removeItem(modeKey);
    screen('login');
  });

$('form').onsubmit = (event) => {
  event.preventDefault();
  if (mode === 'choose') return;
  run(async () => {
    const { auth } = await getAccountClient();
    const credentials = { email: email.value.trim(), password: password.value };
    if (mode === 'reset') {
      check(await auth.resetPasswordForEmail(credentials.email, { redirectTo: callback }));
      screen('login');
      message.textContent = 'If your account exists, check your email for a reset link.';
      return;
    }
    if (mode === 'recovery') {
      check(await auth.updateUser({ password: credentials.password }));
    } else if (mode === 'signup') {
      const result = check(await auth.signUp({ ...credentials, options: { emailRedirectTo: callback } }));
      if (!result.session) {
        screen('login');
        message.textContent = 'Check your email. Open the confirmation link in this browser, then sign in.';
        return;
      }
    } else {
      check(await auth.signInWithPassword(credentials));
    }
    password.value = '';
    await openAccount();
  });
};

function setupProviders() {
  const buttons = [...root.querySelectorAll('.social')];
  buttons.forEach((button, i) => {
    button.disabled = true;
    button.title = 'Not yet enabled';
    button.onclick = () =>
      run(async () => {
        const { auth } = await getAccountClient();
        check(await auth.signInWithOAuth({ provider: providers[i], options: { redirectTo: callback } }));
      });
  });
  fetch(cloudConfig.url + '/auth/v1/settings', { headers: { apikey: cloudConfig.publishableKey } })
    .then((response) => response.json())
    .then((settings) => {
      buttons.forEach((button, i) => {
        if (settings.external?.[providers[i]] === true) {
          button.disabled = false;
          button.title = '';
        }
      });
      $('#availability').hidden = buttons.every((button) => !button.disabled);
    })
    .catch(() => {});
}

const params = new URLSearchParams(location.search);
const hash = new URLSearchParams(location.hash.slice(1));
if (params.has('code') || params.has('error') || hash.has('error')) {
  history.replaceState(null, '', location.pathname);
  run(async () => {
    if (!params.has('code')) throw new Error('Sign-in was cancelled or the link expired. Please try again.');
    const { auth } = await getAccountClient();
    const result = check(await auth.exchangeCodeForSession(params.get('code')));
    if (result.redirectType === 'PASSWORD_RECOVERY') screen('recovery');
    else await openAccount();
  });
} else if (sessionStorage.getItem(modeKey) === 'guest') {
  run(() => enter());
} else if (sessionStorage.getItem(modeKey) === 'account') {
  run(openAccount);
}
setupProviders();
