// Real pinned Supabase client, simulated transport only. No live user or email.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const sdk = fs.readFileSync(
  path.resolve(path.dirname(require.resolve('@supabase/supabase-js')), '../umd/supabase.js'),
  'utf8',
);
const root = path.resolve(__dirname, '..');
const key = 'axiom_studia_database_v16';
const guest = {
  userProfile: { name: 'Guest data' },
  subjects: [],
  tasks: [{ id: 'unique', title: 'Keep me' }],
  resources: [],
};
const user = {
  id: '12345678-1234-4234-8234-123456789011',
  email: 'student@example.test',
  is_anonymous: false,
  email_confirmed_at: new Date().toISOString(),
};
const token = {
  access_token: 'test-token',
  refresh_token: 'test-refresh',
  expires_in: 3600,
  token_type: 'bearer',
  user,
};
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  });
  try {
    const page = await browser.newPage();
    const errors = [],
      calls = [];
    let account = null;
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        p = url.pathname;
      if (url.hostname === 'esm.sh')
        return route.fulfill({
          contentType: 'text/javascript',
          body: sdk + '\nexport const createClient = self.supabase.createClient;',
        });
      if (url.hostname.endsWith('.supabase.co')) {
        calls.push(p);
        const send = (json) => route.fulfill({ json });
        if (p.endsWith('/settings')) return send({ external: { email: true, github: true } });
        if (p.endsWith('/token')) return send(token);
        if (p.endsWith('/user') || p.endsWith('/signup')) return send(user);
        if (p.endsWith('/recover') || p.endsWith('/logout')) return send({});
        if (p.endsWith('/account_workspaces')) return send(account ? [account] : []);
        if (p.endsWith('/save_account_workspace')) {
          const body = req.postDataJSON();
          assert.equal(body.expected_revision, account?.revision || 0);
          account = { revision: body.expected_revision + 1, payload: body.document };
          return send(account.revision);
        }
        if (p.endsWith('/workspaces')) return send([]);
        if (p.endsWith('/save_workspace')) return send(1);
        if (p.endsWith('/touch_visitor')) return send(null);
        return route.abort();
      }
      if (url.hostname !== 'axiom.test') return route.abort();
      const file = path.resolve(root, '.' + (p === '/' ? '/index.html' : p));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({ path: file });
    });
    await page.addInitScript(
      ({ key, guest }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(guest));
      },
      { key, guest },
    );
    await page.goto('https://axiom.test/#settings');
    await page.evaluate(async () => {
      const { savePdfToStorage } = await import('/js/pdfStorage.js');
      if (!(await savePdfToStorage('sample', new Blob(['original file']), 'test.pdf')))
        throw Error('PDF fixture failed');
    });
    const click = (s) => page.locator(s).click();
    const fill = async () => {
      await page.fill('#intro #email', user.email);
      await page.fill('#intro #pw', 'example-test-only');
    };
    await page.waitForSelector('#intro .social:enabled');
    assert.equal(await page.locator('#intro .social:disabled').count(), 2);
    if (process.env.INTRO_PREVIEW) {
      for (const [width, height, name] of [
        [1360, 860, 'intro-desktop'],
        [390, 844, 'intro-mobile'],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(process.env.INTRO_PREVIEW, name + '.png') });
      }
      await page.setViewportSize({ width: 1280, height: 850 });
    }
    await click('#intro #toggle');
    await fill();
    await click('#intro #go');
    await page.getByText(/Check your email/).waitFor();
    await click('#intro #forgot');
    await click('#intro #go');
    await page.getByText(/If your account exists/).waitFor();
    await page.goto('https://axiom.test/?code=example');
    await page.getByText('New password', { exact: true }).waitFor();
    await page.fill('#intro #pw', 'second-test-only');
    await click('#intro #go');
    await page.waitForSelector('#intro #copy');
    await click('#intro #cancel-copy');
    await fill();
    await click('#intro #go');
    await page.waitForSelector('#intro #copy');
    assert.equal(account, null);
    await click('#intro #copy');
    await page.waitForSelector('#profile-form, #main-content[data-route=dashboard]');
    assert.equal(
      await page.evaluate(async () => {
        const files = await import('/js/pdfStorage.js');
        const file = await files.getPdfFromStorage('sample');
        await files.deletePdfFromStorage('sample');
        return file.text();
      }),
      'original file',
    );
    assert.equal(account.payload.tasks[0].id, 'unique');
    assert.deepEqual(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key), guest);
    await page.goto('https://axiom.test/#settings');
    await page.waitForSelector('#leave-workspace');
    assert.equal(await page.innerText('#account-label'), user.email);
    await page.reload();
    await page.waitForSelector('#leave-workspace');
    await click('#leave-workspace');
    await page.waitForSelector('#intro .guest');
    await click('#intro .guest:not(#empty)');
    await page.waitForSelector('#main-content[data-route=dashboard]');
    assert.equal(await page.evaluate(() => globalThis.axiomAccount), null);
    assert.equal(
      await page.evaluate(async () => {
        const files = await import('/js/pdfStorage.js');
        return (await files.getPdfFromStorage('sample')).text();
      }),
      'original file',
    );
    assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).tasks[0].id, key), 'unique');
    assert.deepEqual(errors, []);
    console.log(
      'Real SDK with simulated endpoints: registration, recovery, email sign-in, copy, reload, sign-out and guest retention passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
