// AI Clipping real run, then use the real clip: Captions (Caption Studio), Post to social (picker only, NEVER publish), Video Page.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_actions', { record: process.env.REC === '1' }); const { page } = r;
  const soft = async (label, fn) => { try { await fn(); } catch (e) { console.log('SOFT-FAIL', label, e.message.slice(0, 120)); await r.shot('fail_' + label); } };
  await r.step('open', async () => { await r.goto('/studio/clipping'); await r.wait(6500); });
  await r.step('upload', async () => { await r.upload(page.locator('input[type=file][accept="video/*"]').first(), process.env.SRC, 7000); });
  await r.step('prompt', async () => { await r.type(page.getByPlaceholder(/Describe prompt/i), process.env.PROMPT || 'the most shareable, energetic moments that make someone want to try the product', 400); });
  await r.step('generate', async () => {
    await r.markToasts(); await r.click(page.getByRole('button', { name: /^Generate$/ }).first(), 1500); await r.mark('generate_clicked');
    await r.waitDone(Number(process.env.WAIT_MS || 420000)); await r.mark('result'); await r.wait(3000);
  });
  const clip = () => page.locator('video').first();
  const bar = async () => { const v = clip(); await v.scrollIntoViewIfNeeded(); await v.hover(); await r.wait(800); };
  await r.step('social', async () => { await soft('social', async () => {
    await bar(); await r.click(page.getByText(/Post to social/i).first(), 1500); await r.mark('social_open'); await r.wait(5000);
    await r.click(page.getByRole('button', { name: /Continue/ }).first(), 3000); await r.mark('social_2'); await r.shot('social_2');
    await r.click(page.getByRole('button', { name: /Continue/ }).first(), 3500); await r.mark('social_3'); await r.shot('social_3');
    await r.click(page.getByRole('button', { name: /Cancel|Close/ }).first(), 1500).catch(() => page.keyboard.press('Escape')); // never publish
  }); });
  await r.step('videopage', async () => { await soft('videopage', async () => {
    await bar(); const b = page.locator('button[title*="anding" i], button[title*="ideo page" i], button[aria-label*="anding" i]').first(); await r.click(b, 1500); await r.mark('vp_open'); await r.wait(5000);
    await r.click(page.getByText('Luxury concierge').first(), 1500); await r.mark('vp_design'); await r.wait(9000); await r.shot('vp_design');
  }); });
  await r.done(); process.exit(process.exitCode || 0);
})();
