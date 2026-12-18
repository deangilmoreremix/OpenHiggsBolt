// Opens the Lip Sync, Motion Control, Body Swap and VFX studios (no generation, no spend) so the finished runs can be shown after them.
const { start } = require('./lib.real');
(async () => {
  const r = await start('real_studios_open', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/image'); await r.wait(4000); });
  for (const [key, label] of [['lipsync', 'Lip Sync'], ['motion', 'Motion Control'], ['bodyswap', 'Body Swap'], ['vfx', 'VFX Studio']]) {
    await r.step(key, async () => { await r.click(page.getByRole('button', { name: new RegExp('^' + label, 'i') }).first(), 3500); await r.shot(key); });
  }
  await r.done(); process.exit(process.exitCode || 0);
})();
