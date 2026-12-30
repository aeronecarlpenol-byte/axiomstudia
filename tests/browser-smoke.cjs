const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const seed = {
  version: 16, userProfile: { name: 'Tester', theme: 'dark' },
  subjects: [{ id: 'math', code: 'MATH', name: 'Mathematics', color: '#8855ff' }],
  topics: [], tasks: [], focusSessions: [], exams: [], examWeekSchedule: [],
  holidays: [], examWeeks: [], gradeDeadlines: [], academicEvents: [],
  resources: [
    { id: 'pdf-1', type: 'pdf', title: 'Saved module', subjectId: 'math', pdfDataUrl: 'data:application/pdf;base64,JVBERg==' },
    { id: 'video-1', type: 'youtube', title: 'Lecture', subjectId: 'math', videoId: 'dQw4w9WgXcQ', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', lastPlaybackPosition: 1122 }
  ]
};

(async () => {
  const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'axiom.test') return route.abort();
    const requestPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(root, '.' + requestPath);
    if (!file.startsWith(root) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream';
    return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
  });
  await page.addInitScript(data => {
    if (window.top !== window) return;
    if (!localStorage.getItem('axiom_studia_database_v16')) localStorage.setItem('axiom_studia_database_v16', JSON.stringify(data));
    localStorage.setItem('axiom_studia_fresh_start_v1', 'done');
    window.YT = {
      PlayerState: { PAUSED: 2, ENDED: 0 },
      Player: class {
        constructor(element, options) {
          window.__videoOptions = options;
          element.innerHTML = '<span>Player ready</span>';
          setTimeout(() => options.events.onReady(), 0);
        }
        getCurrentTime() { return 1125; }
        destroy() {}
      }
    };
    window['pdfjs-dist/build/pdf'] = {
      GlobalWorkerOptions: {},
      getDocument() { return { promise: Promise.resolve({
        numPages: 2,
        getPage: async () => ({
          getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }),
          render: () => ({ promise: Promise.resolve(), cancel() {} })
        })
      }) }; }
    };
  }, seed);
  try {
    page.setDefaultTimeout(5500);
    const snap=async id=>{if(process.env.AXIOM_SHOTS)await page.screenshot({path:path.join(process.env.AXIOM_SHOTS,id+'.png')})};
    await page.goto('https://axiom.test/#subjects');
    await page.click('[data-choose-subject="math"]');
    await page.fill('#ws-notes-editor','Integration by parts');
    await page.click('#desk-time');
    await snap('timer');
    await page.keyboard.press('Escape');
    await page.locator('#ws-btn-start-pause').click();
    assert.equal(await page.evaluate(() => window._axiomTimer.timer.state), 'running');
    await page.click('[data-tool=Resources]');
    await page.locator('.ws-resource-card[data-resource-id="pdf-1"]').click();
    await page.locator('#ws-pdf-page-num').waitFor();
    await snap('pdf');
    await page.click('[data-tool=Focus]');
    assert.equal(await page.locator('.desk-rail').isVisible(),false);
    await page.keyboard.press('Escape');
    await page.click('[data-tool=Options]');
    await page.selectOption('#desk-view','notes');
    assert.equal(await page.locator('.ws-reader-pane').isVisible(),false);
    await snap('writing');
    await page.click('[data-tool=Notes]');
    assert.equal(await page.locator('#ws-notes-editor').isVisible(),false);
    await page.click('[data-tool=Notes]');
    await page.click('[data-tool=Resources]');
    await page.locator('.ws-resource-card[data-resource-id="video-1"]').click();
    await page.locator('#ws-youtube-player').waitFor();
    assert.equal(await page.evaluate(() => window.__videoOptions.playerVars.start), 1122);
    assert.equal(await page.evaluate(() => window._axiomTimer.timer.state), 'running');
    await page.evaluate(() => window.__videoOptions.events.onStateChange({ data: window.YT.PlayerState.PAUSED }));
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('axiom_studia_database_v16')).resources.find(r => r.id === 'video-1').lastPlaybackPosition), 1125);
    assert.equal(await page.locator('.ws-resource-card.is-active').getAttribute('data-resource-id'), 'video-1');
    await snap('video');
    await page.reload();
    await page.getByText('Integration by parts').waitFor();
    assert.equal(await page.evaluate(()=>window._axiomTimer.timer.state),'running');
    await page.locator('#ws-youtube-player').waitFor();
    assert.equal(await page.evaluate(() => window.__videoOptions.playerVars.start), 1125);
    await page.click('[data-tool=Resources]');
    await page.locator('.ws-resource-card[data-resource-id="pdf-1"]').click();
    await page.locator('#ws-pdf-page-num').waitFor();
    await page.click('[data-tool=Resources]');
    await snap('library');
    await page.click('#btn-add-resource');
    await page.click('#ws-choose-link');
    await page.fill('#ws-link-url','javascript:invalid');
    await page.click('#ws-link-form button[type=submit]');
    await page.locator('#ws-link-error').getByText('Enter a valid').waitFor();
    await page.fill('#ws-link-url','https://youtu.be/aqz-KE-bpKQ');
    await page.fill('#ws-link-title','New lecture');
    await page.click('#ws-link-form button[type=submit]');
    await page.locator('#ws-youtube-player').waitFor();
    const created = await page.evaluate(() => JSON.parse(localStorage.getItem('axiom_studia_database_v16')).resources.find(r => r.title === 'New lecture'));
    assert.equal(created.type, 'youtube_video');
    assert.equal(created.videoId, 'aqz-KE-bpKQ');
    await page.click("[data-tool=Resources]");
    await page.locator(`.ws-resource-card[data-resource-id="${created.id}"]`).click();
    await page.locator('#ws-youtube-player').waitFor();
    await page.click('[data-tool=Resources]');
    await page.locator('.ws-resource-card[data-resource-id="pdf-1"]').click();
    await page.locator('#ws-pdf-page-num').waitFor();
    await page.locator('#ws-pdf-file-input').setInputFiles({ name: 'new-module.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    await page.locator('.desk-title').filter({hasText:'new-module.pdf'}).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('body').evaluate(el => el.scrollWidth <= window.innerWidth), true);
    await snap('phone');
    await page.click('[data-tool=Notes]');
    await page.locator('#ws-notes-editor').waitFor();
    await page.click('[data-tool=Tasks]');
    await page.click('#desk-tasks button');
    await page.fill('#create-task-title','Review lesson');
    await page.click('#save-task-btn');
    await page.getByText('Review lesson',{exact:false}).first().click();
    await page.fill('#edit-task-title','Review notes');
    await page.click('#save-edit-task-btn');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    assert.equal(await page.locator('.palette, [data-tool="Search"], input[type="search"]').count(), 0);
    await page.click('[data-tool=Navigation]');
    await page.click('[data-mobile-route][href="#dashboard"]');
    await page.locator('#suggest-title').waitFor();
    await snap('dashboardPhone');
    assert.match(await page.innerText('#suggest-reason'), /new-module.pdf · Page 1/);
    await page.click('#suggest-next');
    assert.match(await page.innerText('#suggest-reason'),/Review notes/);

    assert.equal(await page.locator('#mobile-navigation > *').count(), 5);
    assert.equal(await page.locator('#mobile-search, a[href="#focus"]').count(), 0);
    await page.click('#mobile-nav-more-trigger');
    await page.click('[data-mobile-route][href="#resources"]');
    await page.selectOption('#library-type', 'pdf');
    await page.click('.resource-options summary');
    await page.click('[data-pin]');
    await page.click('.library-card-copy h3');
    await page.waitForSelector('#ws-pdf-page-num');
    await page.click('[data-tool=Back]');
    assert.equal(await page.locator('#resource-search').count(), 0);
    assert.equal(await page.inputValue('#library-type'), 'pdf');
    assert.match(await page.innerText('.library-card-copy h3'), /★/);
    await page.goForward();
    await page.waitForSelector('#ws-pdf-page-num');
    await page.click('[data-tool=Navigation]');
    await page.click('[data-mobile-route][href="#tasks"]');
    await page.selectOption('#filter-priority', 'urgent');
    await page.click('#mobile-navigation a[href="#subjects"]');
    await page.waitForSelector('.subject-picker');
    assert.equal(await page.locator('#ws-subject-dropdown').count(), 0);
    await page.click('[data-choose-subject="math"]');
    await page.click('[data-tool=Back]');
    assert.equal(await page.inputValue('#filter-priority'), 'urgent');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.click('[data-navigation-toggle=hide]');
    await page.reload();
    await page.waitForSelector('[data-navigation-toggle=show]');
    await page.click('[data-navigation-toggle=show]');
    assert.equal(await page.locator('a[href="#mind"]').count(), 0);
    await page.evaluate(() => { location.hash = '#mind'; });
    await page.waitForURL('**/#dashboard');
    await page.evaluate(() => { location.hash = '#focus'; });
    await page.waitForURL('**/#dashboard');
    await page.locator('.jjk-group-art').waitFor();
    assert.ok(await page.locator('.jjk-group-art').evaluate(img => img.naturalWidth > 0));
    await page.click('#desktop-navigation a[href="#subjects"]');
    await page.click('[data-choose-subject="math"]');
    await page.waitForSelector('#ws-subject-dropdown');
    assert.deepEqual(errors, []);
    console.log('Browser smoke passed: PDF → YouTube → PDF, timer continuity, resume/reload, invalid/valid URL, upload, mobile width.');
  } catch(e){console.log(errors,await page.locator('body').innerText());await page.screenshot({path:path.join(process.env.TEMP,'problem.png')});throw e} finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
