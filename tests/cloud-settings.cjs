const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const key = 'axiom_studia_database_v16';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  try {
    const context = await browser.newContext();
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'axiom.test') return route.abort();
      const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
    });
    await context.addInitScript(key=>{
      sessionStorage.setItem('studia-entry','guest');
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({userProfile:{name:'Student',major:'Engineering',section:'A'},subjects:[],resources:[],tasks:[],focusSessions:[]}));
    },key);
    let page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://axiom.test/#settings');
    page.setDefaultTimeout(6000);
    await page.locator('#profile-form').waitFor();
    const text = await page.locator('#main-content').innerText();
    assert.doesNotMatch(text, /Data Operations & Portability|Export Backup|Import Backup|Reset to Defaults|Export a backup before switching/);
    assert.equal(await page.locator('#btn-export-data, #file-import-input, #btn-reset-data').count(), 0);
    await page.locator('#profile-name').fill('Anonymous visitor');
    await page.locator('#academic-semester').selectOption('1st Semester');
    await page.locator('#academic-school-year').fill('2026–2027');
    page.on('dialog', dialog => dialog.accept());
    await page.locator('#profile-form button').click();
    await page.reload();
    assert.equal(await page.locator('#profile-name').inputValue(), 'Anonymous visitor');
    const before = await page.evaluate(key => localStorage.getItem(key), key);
    // Preserve the newer interface's hidden keyboard admin entry.
    assert.equal(await page.locator('#settings-brand').count(), 0);
    await page.keyboard.press('Control+Shift+A');
    await page.locator('#admin-login').waitFor();
    assert.equal(await page.locator('#admin-content').isVisible(), false);
    assert.equal(await page.locator('#admin-content').innerText(), '');
    await page.reload();
    await page.locator('#admin-login').waitFor();
    assert.equal(await page.locator('#admin-content').innerText(), '', 'Direct URL never exposes visitor data');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), before, 'Opening admin never alters visitor workspace');
    await page.close();
    page = await context.newPage();
    await page.goto('http://axiom.test/#settings');
    assert.equal(await page.locator('#profile-name').inputValue(), 'Anonymous visitor');
    assert.deepEqual(errors, []);
    console.log('Settings cleanup, profile persistence, hidden keyboard shortcut, direct admin URL, and visitor workspace preservation passed.');
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
