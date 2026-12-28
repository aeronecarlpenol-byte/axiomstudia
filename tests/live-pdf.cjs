const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const seed = {
  version: 16, userProfile: { name:'Tester',theme:'dark' },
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
    if(url.hostname==='cdnjs.cloudflare.com') return route.continue();
    if (url.hostname !== 'axiom.test') return route.abort();
    const requestPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(root, '.' + requestPath);
    if (!file.startsWith(root) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream';
    return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
  });
  await page.addInitScript(data => {
    if(window.top!==window)return;
    if (!localStorage.getItem('axiom_studia_database_v16')) localStorage.setItem('axiom_studia_database_v16', JSON.stringify(data));
    localStorage.setItem('axiom_studia_fresh_start_v1', 'done');
  }, seed);
  try {

    page.setDefaultTimeout(12000);
    const paper=await browser.newPage();
    await paper.setContent('<main style="font:20px Georgia;padding:64px"><small>MATH &nbsp; / &nbsp; Calculus</small><h1>Integration by parts</h1><hr><p>Integrate a product by moving the derivative from one factor to another.</p><h2>∫ u dv = uv − ∫ v du</h2><p>Example. Find the integral of x cos x.</p><p>Let u = x and dv = cos x dx.</p><p>Then du = dx and v = sin x.</p><p>∫ x cos x dx = x sin x + cos x + C</p></main>');
    const pdf=await paper.pdf();await paper.close();
    await page.goto('https://axiom.test/#subjects');
    await page.click('[data-choose-subject="math"]');
    await page.click('.desk-empty button:last-child');
    await page.setInputFiles('#ws-resource-pdf-input',{name:'Calculus.pdf',mimeType:'application/pdf',buffer:pdf});
    await page.waitForFunction(()=>document.querySelector('#ws-pdf-canvas')?.width>310);
    await page.fill('#note-title','Integration by parts');
    await page.fill('#ws-notes-editor','Choose u so that differentiating it makes the next integral simpler.');
    await page.click('.note-head summary');
    await page.getByText('Insert page link').click();
    await page.waitForTimeout(600);
    await page.screenshot({path:(process.env.AXIOM_SHOTS||require('node:os').tmpdir())+'/realpdf.png'});
    await page.click('[data-tool=Resources]');await page.click('#pin');
    await page.reload();
    await page.waitForSelector('.desk-drawer.pinned');
    await page.waitForSelector('#ws-notes-editor a[data-source]');
    await page.click('#dismiss');await page.click('#ws-notes-editor a');
    await page.click('[data-tool=Focus]');await page.keyboard.press('Escape');
    await page.click('[data-tool=Back]');
    await page.waitForSelector('#suggest-title');
    await page.click('#desktop-navigation [data-navigation-toggle=hide]');
    await page.screenshot({path:(process.env.AXIOM_SHOTS||require('node:os').tmpdir())+'/collapsed.png'});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('.mobile-nav').isVisible(), true);
    await page.setViewportSize({width:1366,height:768});
    await page.click('[data-navigation-toggle=show]:visible');
    await page.setViewportSize({width:390,height:844});
    await page.click('.mobile-nav-item[href="#calendar"]');
    await page.click('#calendar-add-exam');
    await page.fill('#exam-title','Study meeting');
    await page.click('#calendar-exam-form button[type=submit]');
    await page.locator('.calendar-selected-day').getByText('Study meeting').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PDF.js rendering, page link, pinned library reload, focus and mobile event creation passed.');
  }finally{await browser.close()}
})()
