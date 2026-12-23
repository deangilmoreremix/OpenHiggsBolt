// Lip Sync: show the switch from Portrait Image to Video mode. No generation, no spend.
const { start } = require('./lib.real');
(async () => {
  const r = await start('real_lipvideo', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/image'); await r.wait(3500); });
  await r.step('tab', async () => { await r.click(page.getByRole('button', { name: /^Lip Sync/i }).first(), 3000); await r.shot('landing'); });
  await r.step('video_mode', async () => { await r.click(page.getByRole('button', { name: /^Video$/ }).first(), 3500); await r.shot('video_mode'); });
  await r.step('back', async () => { await r.wait(1500); });
  await r.done(); process.exit(process.exitCode || 0);
})();
