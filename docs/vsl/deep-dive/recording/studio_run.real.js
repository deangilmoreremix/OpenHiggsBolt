// Generic real studio run: open a tab, upload inputs, optional prompt/extra clicks, press the run button, wait for a new
// "generation complete" toast. Spends credits: set EST_USD to the figure quoted by /models/<id>/estimate-cost and MAX_USD above it.
// Env: NAME, TAB (regex source), UPLOADS (JSON [{accept,path}]), PROMPT, CLICKS (JSON [regex source,...] pressed before the run),
// RUN (regex source of the run button), PROMPT_SEL (css selector of the prompt box).
const { start } = require('./lib.real');
const cp = require('child_process'), fs = require('fs'), nodepath = require('path');
const J = (s, d) => (s ? JSON.parse(s) : d);
(async () => {
  const r = await start(process.env.NAME, { record: process.env.REC === '1' }); const { page } = r;
  // The VFX studio's own upload route needs a signed-in session the local bypass does not provide. Upload the user's real file
  // straight to MuAPI (same host the route forwards to) and answer the route with that URL; the generation itself is not touched.
  if (process.env.VFX_UPLOAD === '1') {
    const f = J(process.env.UPLOADS, [])[0].path;
    const url = JSON.parse(cp.execFileSync('curl', ['-s', '-m', '90', '-X', 'POST', 'https://api.muapi.ai/api/v1/upload_file', '-F', 'file=@' + f]).toString()).url;
    await page.route('**/api/vfx/upload', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url, name: nodepath.basename(f), size: fs.statSync(f).size, type: 'image/jpeg' }) }));
  }
  await r.step('open', async () => { await r.goto('/studio/image'); await r.wait(3500); });
  await r.step('tab', async () => { await r.click(page.getByRole('button', { name: new RegExp(process.env.TAB, 'i') }).first(), 2500); });
  for (const [i, u] of J(process.env.UPLOADS, []).entries()) {
    await r.step('upload' + i, async () => {
      const sel = `input[type=file][accept="${u.accept}"]`;
      // several studios mount hidden inputs; use the one whose container is on screen in the lower prompt area
      const idx = await page.locator(sel).evaluateAll((es) => es.findIndex((e) => { let n = e.parentElement; for (let k = 0; k < 4 && n; k++, n = n.parentElement) { const b = n.getBoundingClientRect(); if (b.width > 0 && b.height > 0 && b.top > 250) return true; } return false; }));
      await r.upload(page.locator(sel).nth(Math.max(idx, 0)), u.path, 3500); await r.mark('upload' + i);
    });
  }
  if (process.env.PROMPT) await r.step('prompt', async () => { await r.type(page.locator(process.env.PROMPT_SEL || 'textarea, input[placeholder*="Describe"]').first(), process.env.PROMPT, 600); });
  for (const [i, c] of J(process.env.CLICKS, []).entries()) await r.step('click' + i, async () => { await r.click(page.getByText(new RegExp(c, 'i')).first(), 1200); });
  await r.shot('inputs');
  await r.step('generate', async () => {
    await r.markToasts();
    if (process.env.DRY === '1') { await r.click(page.getByRole('button', { name: new RegExp(process.env.RUN, 'i') }).first(), 1500); await r.wait(2500); await r.shot('dry'); return; }
    await r.click(page.getByRole('button', { name: new RegExp(process.env.RUN, 'i') }).first(), 1500); await r.mark('generate_clicked');
    await r.waitDone(Number(process.env.WAIT_MS || 420000)); await r.mark('result'); await r.wait(4000); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
