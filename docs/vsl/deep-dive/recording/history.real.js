// Shows one finished run from the account's own MuAPI history inside GO AI Studio (no generation, no spend).
// Usage: NAME=<recording name> RID=<request id> [HOLD=<seconds>] REC=1 node history.real.js
const { start } = require('./lib.real');
const NAME = process.env.NAME, RID = process.env.RID, HOLD = Number(process.env.HOLD || 8);
// Some runs keep their output on another host, so the card is matched by a fragment of the output file name (MATCH) instead of the request id.
const MATCH = process.env.MATCH || RID;
if (!NAME || !/^[0-9a-zA-Z._-]{8,}$/.test(MATCH || '')) throw new Error('set NAME and RID (36-character request id) or MATCH (output file name fragment)');
(async () => {
  const r = await start(NAME, { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/go-ai-studio'); await r.wait(Number(process.env.OPEN_WAIT || 5000)); });
  const find = () => page.locator(`video[src*="${MATCH}"], img[src*="${MATCH}"], audio[src*="${MATCH}"]`).first();
  await r.step('find_run', async () => {
    for (let i = 0; i < 20; i++) {
      if (await find().count()) return;
      const more = page.getByRole('button', { name: 'Load more history' });
      if (!(await more.count())) break;
      await more.first().click(); await r.wait(2500);
    }
    if (!(await find().count())) throw new Error('run ' + MATCH + ' not found in history');
  });
  await r.step('show_run', async () => {
    const el = find();
    await el.evaluate((e) => { let p = e.parentElement; while (p && !(getComputedStyle(p).overflowY === 'auto' || getComputedStyle(p).overflowY === 'scroll')) p = p.parentElement; const top = e.getBoundingClientRect().top - (p ? p.getBoundingClientRect().top : 0); if (p) p.scrollTop += top - 20; });
    await r.wait(1200);
    await el.evaluate((e) => { if (e.tagName === 'VIDEO') { e.muted = true; e.loop = true; e.play().catch(() => {}); } });
    await page.mouse.move(700, 420); await r.wait(HOLD * 1000);
    await r.shot('run');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
