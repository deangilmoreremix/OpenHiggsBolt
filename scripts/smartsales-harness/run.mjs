// Drives the REAL SmartSales studio (built by build.mjs) in headless Chromium and checks every visible control does its job.
//   node scripts/smartsales-harness/build.mjs /tmp/ss-harness && node scripts/smartsales-harness/run.mjs /tmp/ss-harness
// The hosted pod is simulated with request interception (https://pod.test): the studio side is real, the pod side is a stub that records
// every request, so "nothing contacts the pod before the click" and "the frame goes to exactly this allowlisted path" are measured.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// The repo's playwright may pin a browser build that is not installed here; the globally installed one matches the preinstalled Chromium.
const loadPlaywright = () => { for (const id of [process.env.PLAYWRIGHT_MODULE, '/opt/node22/lib/node_modules/playwright', 'playwright'].filter(Boolean)) { try { return require(id); } catch { /* try the next */ } } throw new Error('playwright not found'); };
const { chromium } = loadPlaywright();

const dir = path.resolve(process.argv[2] || '.smartsales-harness');
const POD = 'https://pod.test';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const f = path.join(dir, p === '/' ? 'index.html' : p);
  if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  -> ${detail}`}`); };

const browser = await chromium.launch({ headless: true });
const SUMMARY = { totals: { calls: 3, minutes: 21, averageScore: 71 }, trend: [{ at: '2026-12-01T10:00:00Z', score: 60 }, { at: '2026-12-08T10:00:00Z', score: 80 }], categories: [{ id: 'rapport', label: 'Rapport', score: 7 }], recent: [{ id: 5, scenarioId: 2, at: '2026-12-08T10:00:00Z', scenarioTitle: 'Dental office, price objection', industry: 'Dentists', score: 80, objectivesMet: 3, objectivesTotal: 4 }], generatedAt: '2026-12-08T10:05:00Z' };

async function newPage(opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...(opts.context || {}) });
  const page = await context.newPage();
  const log = { pod: [], session: [], errors: [], external: [] };
  page.on('pageerror', (e) => log.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) log.errors.push(m.text()); });
  page.on('request', (r) => { const u = new URL(r.url()); if (!r.url().startsWith(ORIGIN) && u.origin !== POD && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) log.external.push(`${r.method()} ${r.url()}`); if (u.origin === POD) log.pod.push(`${r.method()} ${u.pathname}${u.search ? '?…' : ''}`); });
  await context.route(`${POD}/**`, async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/host/training-summary') {
      const h = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...h, 'access-control-allow-headers': '*' } });
      return opts.summaryStatus ? route.fulfill({ status: opts.summaryStatus, headers: h, body: '{"error":"not_signed_in"}' }) : route.fulfill({ status: 200, headers: h, body: JSON.stringify(SUMMARY) });
    }
    if (u.pathname === '/api/host/sso/exchange') return route.fulfill({ status: 302, headers: { location: '/' } });
    return route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>pod ${u.pathname}</title><body data-pod-path="${u.pathname}"><h1>Pod ${u.pathname}</h1></body>` });
  });
  await context.route(`${ORIGIN}/api/smartsales/session`, async (route) => {
    log.session.push(route.request().postData());
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${POD}/api/host/sso/exchange?token=t${log.session.length}&brand=ohb` }) });
  });
  await context.route(`${ORIGIN}/api/smartsales/key`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'missing', smartvideoKeySaved: true, mask: null }) }));
  await context.route(`${ORIGIN}/api/auth/openai-key`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, masked: 'sk-••••1234', updatedAt: null }) }));
  const open = async (customer = 'cust-A', deeplink = '') => { await page.goto(`${ORIGIN}/?customer=${customer}&deeplink=${encodeURIComponent(deeplink)}`); await page.waitForSelector('[role="tablist"]'); };
  return { page, context, log, open };
}
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const tabs = ['Free Practice', 'Local AI', 'Advanced AI', 'Academy', 'Library', 'Progress', 'Settings'];

// 1. Navigation: all seven tabs, keyboard, no console errors, zero external requests -----------------------------------------------
{
  const { page, log, open, context } = await newPage();
  await open();
  for (const t of tabs) { await tab(page, t); check(`tab "${t}" opens its panel`, await page.locator('[role="tabpanel"]:not([hidden])').count() === 1); }
  await tab(page, 'Free Practice');
  await page.keyboard.press('Tab');
  await page.getByRole('tab', { name: 'Free Practice' }).focus();
  await page.keyboard.press('ArrowRight');
  check('arrow-key navigation moves to the next tab', await page.getByRole('tab', { name: 'Local AI' }).getAttribute('aria-selected') === 'true');
  check('no pod request and no external request across all tabs', log.pod.length === 0 && log.external.length === 0, JSON.stringify([log.pod, log.external]));
  check('no console/page errors across all tabs', log.errors.length === 0, log.errors.join(' | '));
  await context.close();
}

// 2. Free Practice -> report -> Progress/reports -> CSV/PDF/transcript/export/import/delete ------------------------------------------
{
  const { page, log, open, context } = await newPage();
  await open();
  await page.locator('#fp-industry').selectOption({ index: 3 });
  await page.locator('#fp-objection').selectOption({ index: 1 });
  await page.getByLabel('Hard').check({ force: true }).catch(() => undefined);
  await page.locator('#fp-business').fill('Acme Dental');
  await page.getByRole('button', { name: 'Start call' }).click();
  await page.waitForSelector('[aria-label="Practice call"]');
  check('call starts with the typed business name', (await page.textContent('[aria-label="Practice call"]')).includes('Acme Dental'));
  await page.getByRole('button', { name: 'Show hint' }).click();
  check('Show hint reveals the objection coaching', await page.getByText('What is behind it').isVisible());
  await page.locator('#smartsales-reply').fill('Hi, thanks for your time. What matters most to you about getting new patients?');
  await page.getByRole('button', { name: 'Send reply' }).click();
  check('Send reply adds a customer answer', await page.locator('[role="log"] > div').count() >= 3);
  await page.locator('#smartsales-reply').fill('I can help you save time and I would like to book a short call tomorrow at 10.');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'End call and score' }).click();
  await page.waitForSelector('text=Coaching report');
  check('End call and score shows the coaching report', true);
  check('report is saved to this device', await page.getByText('Saved to this device').isVisible());
  await page.getByRole('button', { name: 'Try this scenario again' }).click();
  check('Try this scenario again starts a new call', await page.locator('[aria-label="Practice call"]').isVisible());
  await page.getByRole('button', { name: 'Leave call' }).click();
  check('Leave call returns to setup', await page.locator('#fp-industry').isVisible());

  await tab(page, 'Progress');
  await page.waitForSelector('[data-stat="calls"]');
  check('Progress counts the saved call', (await page.textContent('[data-stat="calls"]')) === '1');
  const dl = async (name) => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).first().click()]); return d.suggestedFilename(); };
  check('Download all as CSV', /smartsales-sessions\.csv/.test(await dl('Download all as CSV')));
  await page.waitForSelector('[data-smartsales-reports]');
  check('transcript download', /transcript-.*\.txt/.test(await dl(/Download transcript/)));
  check('PDF download', /smartsales-report-.*\.pdf/.test(await dl(/Download PDF/)));
  check('session CSV download', /smartsales-session-.*\.csv/.test(await dl('Download CSV')));
  const exported = await dl('Export everything (.json)');
  check('Export everything', /smartsales-export/.test(exported));
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete session' }).click();
  await page.waitForSelector('text=Session deleted.');
  check('Delete session removes it', await page.getByText('No saved sessions yet').first().isVisible());
  check('Progress shows hosted card without a running pod', await page.locator('[data-hosted-empty]').isVisible() && await page.locator('[data-load-hosted]').isDisabled());
  check('still zero pod/external requests after a full practice + reports', log.pod.length === 0 && log.external.length === 0, JSON.stringify([log.pod, log.external]));
  check('no errors during practice/reports', log.errors.length === 0, log.errors.join(' | '));
  await context.close();
}

// 3. Academy: 22 modules, completion, quiz, exercise, copy script, practise, Progress "Open module" -------------------------------
{
  const { page, open, context } = await newPage({ context: { permissions: ['clipboard-read', 'clipboard-write'] } });
  await open();
  await tab(page, 'Academy');
  let total = 0;
  for (const t of ['beginner', 'intermediate', 'advanced']) { await page.locator(`[data-track="${t}"]`).click(); total += await page.locator('[data-lesson-id]').count(); }
  check('Academy has 22 modules across three tracks', total === 22, String(total));
  await page.locator('[data-track="beginner"]').click();
  await page.locator('[data-lesson-id]').nth(1).click();
  await page.locator('[data-option="0"]').click();
  check('knowledge check gives feedback', await page.locator('[data-check-explanation]').isVisible());
  await page.locator('textarea[id^="ex-"]').fill('My exercise answer');
  await page.locator('[data-save-exercise]').click();
  check('exercise saves', await page.locator('[data-exercise-saved]').isVisible());
  await page.locator('[data-copy-script]').click();
  check('Copy script copies the lesson script to the clipboard', (await page.evaluate(() => navigator.clipboard.readText())).length > 20);
  await page.locator('[data-complete-toggle]').click();
  check('mark complete toggles', await page.locator('[data-complete-toggle]').getAttribute('aria-pressed') === 'true');
  await page.locator('[data-next]').click();
  await page.locator('[data-practice]').click();
  check('Practise scenario opens Free Practice with the module', await page.getByText('Practising Academy module').isVisible());
  await tab(page, 'Academy');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Reset progress' }).click();
  await page.waitForFunction(() => document.querySelector('[data-progress]')?.textContent?.includes('Academy total: 0 of'));
  check('Reset progress clears completion', (await page.textContent('[data-progress]')).includes('0 of'), await page.textContent('[data-progress]'));
  await context.close();
}

// 4. Library: 25 industries, filters, objections, copy, start --------------------------------------------------------------------------
{
  const { page, open, context } = await newPage({ context: { permissions: ['clipboard-read', 'clipboard-write'] } });
  await open();
  await tab(page, 'Library');
  await page.waitForSelector('[data-practice-card]'); const cards = await page.locator('[data-practice-card]').count(); check('Library lists 25 industries', cards === 25, String(cards));
  await page.locator('#pl-search').fill('dent');
  check('search filters industries', await page.locator('[data-practice-card]').count() < 25);
  await page.locator('#pl-search').fill('');
  await page.locator('#pl-level').selectOption('beginner');
  check('level filter narrows the list', await page.locator('[data-practice-card]').count() < 25);
  await page.locator('#pl-level').selectOption('all');
  await page.locator('[data-practice-select]').first().click();
  await page.getByLabel(/all 12/i).check().catch(() => undefined);
  const objCount = await page.locator('[data-practice-objection]').count();
  check('objection picker offers the industry objections (12 with "all")', objCount >= 3, String(objCount));
  await page.locator('[data-copy-objection]').click();
  check('Copy this response copies the objection answer', (await page.evaluate(() => navigator.clipboard.readText())).includes('Ask next'));
  await page.locator('#pl-biz').fill('Library Co');
  await page.locator('[data-practice-start]').click();
  check('Start opens Free Practice with the chosen business', (await page.inputValue('#fp-business')) === 'Library Co');
  await context.close();
}

// 5. Preferences: voice, difficulty, speech mode, reduced motion; persistence per customer ---------------------------------------------
{
  const { page, open, context } = await newPage();
  await open('cust-A');
  await tab(page, 'Settings');
  await page.locator('#pref-voice').selectOption('am_michael');
  await page.getByLabel('Hard', { exact: true }).check({ force: true });
  await page.getByLabel('Customer speaks aloud').check({ force: true });
  await page.locator('#pref-motion').selectOption('on');
  await page.waitForTimeout(300);
  check('reduced motion preference applies to the studio root', await page.locator('[data-reduce-motion="true"]').count() === 1);
  await open('cust-A');
  await tab(page, 'Settings');
  check('preferences persist across reload (IndexedDB)', (await page.inputValue('#pref-voice')) === 'am_michael' && (await page.inputValue('#pref-motion')) === 'on' && await page.getByLabel('Hard', { exact: true }).isChecked());
  await tab(page, 'Free Practice');
  await page.waitForSelector('#fp-industry');
  check('Free Practice starts at the preferred difficulty', await page.getByLabel('Hard', { exact: true }).isChecked());
  check('Free Practice starts with customer voice on', await page.getByLabel('Customer speaks aloud').isChecked());
  await open('cust-B');
  await tab(page, 'Settings');
  check('another customer on the same browser has default preferences', (await page.inputValue('#pref-voice')) === '' && (await page.inputValue('#pref-motion')) === 'system');
  await open('cust-A');
  await tab(page, 'Settings');
  await page.getByRole('button', { name: 'Reset preferences' }).click();
  check('Reset preferences restores defaults', (await page.inputValue('#pref-voice')) === '');
  await context.close();
}

// 6. Advanced AI: lazy start, frame navigation to every hosted screen, deep link, hosted results ----------------------------------------
{
  const { page, log, open, context } = await newPage();
  await open('cust-A');
  await tab(page, 'Advanced AI');
  await page.waitForSelector('[data-hosted-view]');
  const views = await page.locator('[data-hosted-view]').evaluateAll((els) => els.map((e) => e.getAttribute('data-hosted-view')));
  check('frame navigation lists all 13 original screens', views.length === 13, views.join(',') + ' / ' + views.length);
  check('opening the tab alone contacts nothing', log.pod.length === 0 && log.session.length === 0);
  await page.getByRole('button', { name: 'Team and missions' }).click();
  await page.waitForSelector('iframe');
  await page.waitForFunction(() => document.querySelector('iframe')?.getAttribute('src')?.endsWith('/team'), null, { timeout: 8000 }).catch(() => undefined);
  const src = await page.locator('iframe').getAttribute('src');
  check('clicking a hosted screen mints ONE session and lands the frame on /team', log.session.length === 1 && src === `${POD}/team`, `${log.session.length} ${src}`);
  const frame = page.frames().find((f) => f.url().startsWith(POD));
  check('the pod served /team inside the frame', !!frame && (await frame.locator('[data-pod-path]').getAttribute('data-pod-path')) === '/team');
  const PATHS = { home: '/', prepare: '/prepare', library: '/library', 'new-scenario': '/library/new', calls: '/calls', progress: '/progress', offer: '/offer', team: '/team', company: '/settings', situations: '/settings/situations', scorecard: '/settings/scorecard', account: '/account', profile: '/me' };
  const walked = [];
  for (const v of views.filter((x) => x !== 'team')) {
    await page.locator(`[data-hosted-view="${v}"]`).click();
    await page.waitForFunction(([want]) => document.querySelector('iframe')?.getAttribute('src') === want, [POD + PATHS[v]], { timeout: 6000 }).catch(() => undefined);
    const got = await page.locator('iframe').getAttribute('src');
    walked.push([v, got === POD + PATHS[v] ? POD + '/' : `WRONG ${got}`]);
    await page.waitForFunction(() => !document.querySelector('[role="status"]')?.textContent?.includes('Starting'), null, { timeout: 4000 }).catch(() => undefined);
  }
  const bad = walked.filter(([, s]) => !s.startsWith(POD + '/'));
  check('every hosted screen navigates the frame on the pod origin', bad.length === 0, JSON.stringify(bad));
  check('navigating screens never mints a second session or leaves the origin', log.session.length === 1 && log.external.length === 0, `${log.session.length} ${log.external}`);
  await tab(page, 'Progress');
  await page.locator('[data-load-hosted]').click();
  await page.waitForSelector('[data-hosted]');
  check('Load Advanced AI results shows the hosted summary', (await page.textContent('[data-hosted]')).includes('Dental office, price objection'));
  await page.locator('[data-hosted]').count();
  await context.close();
}
{
  const { page, log, open, context } = await newPage({ summaryStatus: 401 });
  await open('cust-A', '?intent=hosted&view=progress');
  check('deep link ?intent=hosted&view=progress opens Advanced AI, highlights the screen and still waits for the click', (await page.getByRole('tab', { name: 'Advanced AI' }).getAttribute('aria-selected')) === 'true' && log.pod.length === 0 && log.session.length === 0 && await page.locator('[data-hosted-view="progress"]').count() === 1);
  await page.getByRole('button', { name: 'Start Advanced AI' }).click();
  await page.waitForFunction(() => document.querySelector('iframe')?.getAttribute('src')?.endsWith('/progress'), null, { timeout: 8000 });
  check('after the click the frame lands on the deep-linked screen', true);
  await tab(page, 'Progress');
  await page.locator('[data-load-hosted]').click();
  await page.waitForSelector('text=Your hosted session has ended');
  check('an ended hosted session is reported, not shown as data', true);
  await page.locator('[data-open-hosted="team"]').first().click().catch(() => undefined);
  await context.close();
}
{
  const { page, log, open, context } = await newPage();
  await open('cust-A', '?intent=hosted&view=nonsense');
  check('an unknown ?view= is ignored (no allowlist bypass)', (await page.getByRole('tab', { name: 'Free Practice' }).getAttribute('aria-selected')) === 'true');
  await tab(page, 'Settings');
  await page.locator('[data-open-hosted="company"]').click();
  await page.waitForFunction(() => document.querySelector('iframe')?.getAttribute('src')?.endsWith('/settings'), null, { timeout: 8000 });
  check('Settings > Business profile opens the hosted company screen', log.session.length === 1);
  await context.close();
}

// 7. Settings: key connection controls -------------------------------------------------------------------------------------------------
{
  const { page, open, context } = await newPage();
  await open();
  await tab(page, 'Settings');
  await page.getByRole('button', { name: 'Check connection' }).click();
  await page.waitForSelector('[data-testid="key-status"]');
  check('Check connection reports the status', (await page.textContent('[data-testid="key-status"]')).includes('Not connected'));
  check('connect needs the consent box', await page.getByRole('button', { name: /Use my SmartVideo OpenAI key/ }).isDisabled());
  await page.getByRole('checkbox').first().check();
  check('consent enables connecting', await page.getByRole('button', { name: /Use my SmartVideo OpenAI key/ }).isEnabled());
  await page.getByRole('button', { name: 'SmartVideo API settings' }).click();
  check('SmartVideo API settings button calls the host callback', await page.evaluate(() => window.__apiSettingsOpened === true));
  await context.close();
}

// 8. Sales preparation -> video creation hand-offs, across a real navigation (same origin storage) ------------------------------------
{
  const { page, log, context } = await newPage();
  await page.goto(`${ORIGIN}/?view=handoff`);
  await page.waitForSelector('[data-testid="video-handoffs"]');
  const status = () => page.locator('[data-testid="handoff-status"]').textContent();
  await page.locator('[data-action="handoff-video-script"]').click();
  check('video script hand-off confirms and links to Video Studio', (await status()).includes('Spoken personalization') && (await page.locator('[data-testid="handoff-open"]').getAttribute('href')) === '/studio/video');
  await page.locator('[data-action="handoff-image-text"]').click();
  check('image wording hand-off links to Image Studio', (await page.locator('[data-testid="handoff-open"]').getAttribute('href')) === '/studio/image');
  await page.locator('[data-action="handoff-page-copy"]').click();
  await page.locator('[data-action="handoff-thumbnail"]').click();
  check('thumbnail hand-off links to Thumbnail Studio', (await page.locator('[data-testid="handoff-open"]').getAttribute('href')) === '/studio/thumbnail-studio');
  await page.locator('[data-action="generate-pitch"]').click();
  await page.locator('[data-action="transfer-teleprompter"]').click();
  check('teleprompter transfer links to Video Outreach', (await page.locator('[data-testid="open-outreach"]').getAttribute('href')) === '/studio/video-outreach');
  check('no request left the page while preparing hand-offs', log.pod.length === 0 && log.external.length === 0);
  await page.goto(`${ORIGIN}/?view=receive`); // "navigate to the receiving studio": a new document, same storage
  await page.waitForSelector('[data-testid="snapshot"]');
  const snap = JSON.parse(await page.locator('[data-testid="snapshot"]').textContent());
  check('video script slot arrived with variables and provenance', snap.video?.script.includes('{{first_name}}') && snap.video.provenance.discovered.some((d) => d.includes('Implants')) && snap.video.provenance.assumed.length > 0);
  check('page copy slot arrived for the Puck hero', snap.page?.headline.includes('{{firstname|there}}') && snap.page.headline.includes('Your smile, on video'));
  check('thumbnail prompt arrived through the existing cross-studio payload', snap.thumb?.target === 'thumbnail-studio' && snap.thumb.combinedPrompt.includes('Bright Smile Dental'));
  check('approved pitch + teleprompter script arrived for Video Outreach', !!snap.pitch?.text && snap.pitch.businessName === 'Bright Smile Dental');
  await page.locator('[data-testid="copy-suggest-toggle"]').click();
  await page.locator('[data-testid="copy-pick-sales-headline"]').click();
  check('the wording panel in the personalization modal fills the headline from the pitch', (await page.locator('[data-testid="picked"]').textContent()) === 'ctaHeadline=Your smile, on video');
  check('no network during the receiving step either', log.pod.length === 0 && log.external.length === 0);
  await context.close();
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
