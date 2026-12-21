// Records the SmartSales AI demo: Free Practice call, coaching report, Academy, Library and Progress.
// Everything shown runs in the browser (no AI request, no hosted pod). The customer is the built-in scripted simulator.
// Needs the test-only page: SMARTSALES_E2E_HARNESS=1 npx next dev -p 3399, then:  node scripts/e2e-demos/smartsales.cjs
const demo = require('./lib.cjs'); const fs = require('fs');
const URL_ = process.env.DEMO_URL || 'http://127.0.0.1:3399/demos/e2e-smartsales';
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const s = await demo.open({ name: 'smartsales', label: 'FREE PRACTICE: RUNS IN YOUR BROWSER' });
  const { page, caption } = s;
  await page.goto(URL_, { waitUntil: 'domcontentloaded' }); await page.getByRole('button', { name: 'Start call' }).waitFor({ timeout: 90000 }); await wait(page, 1500);
  const t0 = Date.now();
  await caption('1. Free Practice: how it works in five steps. It costs nothing and nothing leaves your device'); await wait(page, 4500);
  await caption('2. Pick an industry, the kind of customer (their objection) and a difficulty');
  await page.getByRole('button', { name: 'Start call' }).scrollIntoViewIfNeeded(); await wait(page, 4500);
  await caption('3. Press Start call. The customer speaks first');
  await page.getByRole('button', { name: 'Start call' }).click(); await wait(page, 4000);
  await caption('4. Type what you would say, or press Speak your reply. The customer reacts to your words');
  const box = page.locator('#smartsales-reply'); await box.waitFor({ timeout: 20000 });
  await box.pressSequentially('Hi, thanks for taking my call. Before I pitch anything, how are you handling this today?', { delay: 45 }); await wait(page, 800);
  await page.getByRole('button', { name: 'Send reply' }).click(); await wait(page, 3500);
  await caption('Stuck? Show hint tells you what is behind the objection and a good question to ask');
  await page.getByRole('button', { name: 'Show hint' }).click(); await wait(page, 4500);
  await page.getByRole('button', { name: 'Hide hint' }).click();
  await box.pressSequentially('That makes sense. What would a good result look like for you in the next 30 days?', { delay: 45 }); await wait(page, 600);
  await page.getByRole('button', { name: 'Send reply' }).click(); await wait(page, 3500);
  await caption('5. End the call and get a coaching report: score, skills and what to practise next');
  await page.getByRole('button', { name: 'End call and score' }).click(); await wait(page, 5000);
  await page.mouse.wheel(0, 500); await wait(page, 4000);
  await caption('Tooltips and the report sections explain every figure; every call is saved on this device');
  await page.mouse.wheel(0, 600); await wait(page, 4000);
  const tab = async (name, cap, ms) => { await caption(cap); await page.getByRole('tab', { name }).or(page.getByRole('button', { name })).first().click(); await wait(page, ms); };
  await tab('Academy', '6. Academy: 22 short lessons with exercises and knowledge checks', 5000);
  await tab('Library', '7. Library: drill one objection at a time, by industry', 5000);
  await tab('Progress', '8. Progress: your history, trend, personal best and the exercises to do next', 5500);
  await tab('Advanced AI', 'Advanced AI: live AI customers and a graded call, with your own OpenAI key', 4500);
  console.log('recorded ~' + Math.round((Date.now() - t0) / 1000) + 's');
  await s.finish(0);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
