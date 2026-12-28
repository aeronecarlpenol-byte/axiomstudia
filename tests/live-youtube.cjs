const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const videoId = 'M7lc1UVf-VE'; // YouTube IFrame API documentation sample.
const seed = {
  version: 16, userProfile: { name:'Tester', theme: 'dark' },
  subjects: [{ id: 'math', code: 'MATH', name: 'Mathematics', color: '#8855ff' }],
  topics: [], tasks: [], focusSessions: [], exams: [], examWeekSchedule: [],
  holidays: [], examWeeks: [], gradeDeadlines: [], academicEvents: [],
  resources: [{ id: 'live-video', type: 'youtube', title: 'YouTube API sample', subjectId: 'math', videoId, url: `https://www.youtube.com/watch?v=${videoId}`, lastPlaybackPosition: 0 }]
};

(async () => {
  const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1365, height: 768 } });
  const failures = [];
  page.on('requestfailed', request => failures.push(`${request.url()}: ${request.failure()?.errorText}`));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'axiom.test') return route.continue();
    const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(root) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream';
    return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
  });
  await page.addInitScript(data => {
    localStorage.setItem('axiom_studia_database_v16', JSON.stringify(data));
    localStorage.setItem('axiom_studia_fresh_start_v1', 'done');
  }, seed);
  try {
    await page.goto('http://axiom.test/#subjects');
    await page.click('[data-choose-subject="math"]');
    await page.click('[data-tool=Resources]');
    await page.locator('.ws-resource-card[data-resource-id="live-video"]').click();
    try { await page.locator('#ws-video-frame iframe').waitFor({ timeout: 22000 }); }
    catch (error) {
      console.log('Player diagnostic:', JSON.stringify({
        viewer: (await page.locator('#ws-pdf-viewer-section').innerText()).slice(0, 400),
        frameHtml: await page.locator('#ws-video-frame').innerHTML(),
        apiLoaded: await page.evaluate(() => !!window.YT?.Player),
        errorVisible: await page.locator('#ws-video-error').isVisible(),
        failures: failures.slice(0, 15)
      }, null, 2));
      throw error;
    }
    const iframe = page.locator('#ws-video-frame iframe');
    const src = await iframe.getAttribute('src');
    const bounds = await iframe.boundingBox();
    assert.match(src, /youtube\.com\/embed\/M7lc1UVf-VE/);
    assert.ok(bounds.width > 400 && Math.abs(bounds.width / bounds.height - 16 / 9) < 0.03);
    assert.equal(await page.locator('#ws-video-error').isVisible(), false);
    const frame = page.frame({ url: /youtube\.com\/embed/ }) || await page.waitForEvent('framenavigated', { predicate: frame => /youtube\.com\/embed/.test(frame.url()), timeout: 15000 }).catch(() => null);
    assert.ok(frame, `YouTube frame did not load. ${failures.slice(0, 3).join('; ')}`);
    await frame.getByRole('button', { name: 'Play video' }).click({ timeout: 15000 });
    await frame.waitForFunction(() => document.querySelector('video')?.currentTime > 0, undefined, { timeout: 15000 });
    const playback = await frame.locator('video').evaluate(video => ({ paused: video.paused, currentTime: video.currentTime, readyState: video.readyState }));
    assert.equal(playback.paused, false);
    console.log(`Live YouTube playback passed in Reader: ${Math.round(bounds.width)}×${Math.round(bounds.height)} iframe, ${playback.currentTime.toFixed(2)}s played.`);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
