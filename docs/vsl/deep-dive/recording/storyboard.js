// Records the Storyboard Studio walkthrough in the real local shell with mocked generation (no credits spent).
const sb = require('./storyboard.lib.js');
(async () => {
  const a = await sb.start('storyboard', { record: true, planMs: 3500, imageMs: 2200 });
  const f = a.frame(); const P = a.page;
  await a.goto('/studio/storyboard'); await a.wait(12000); await a.unlock();
  const btn = (n) => f.getByRole('button', { name: n }).first();
  const brief = 'A 20 second ad for a smart alarm clock: it wakes you at six, the coffee starts on its own, and you head out the door.';

  await a.step('1_open', async () => { await a.hover(f.getByText('Storyboard Studio').first(), 3000); await a.hover(f.getByText('Describe your storyboard').first(), 3000); await a.hover(f.locator('textarea').first(), 3500); });

  await a.step('2_brief', async () => {
    await a.type(f.locator('textarea').first(), brief, 600);
    await a.click(f.getByText('Customize', { exact: false }).first(), 1200);
    await a.type(f.locator('input[type="text"]').first(), 'Rise & Shine alarm clock', 400);
    await f.locator('input[type="number"]').nth(0).fill('20'); await f.locator('input[type="number"]').nth(1).fill('4');
    await a.hover(f.getByText('Video type', { exact: false }).first(), 900);
    await a.hover(f.getByText('Tone', { exact: true }).first(), 900);
    await a.hover(f.getByText('Total length', { exact: false }).first(), 900);
    await a.hover(f.getByText('Frames (3-12)', { exact: false }).first(), 900);
    await a.hover(f.getByText('Also generate frame images').first(), 1500);
  });

  await a.step('3_plan', async () => {
    await a.click(btn('Generate storyboard'), 500);
    await f.getByText('Frame 1').first().waitFor({ timeout: 40000 });
    await a.wait(11000);
  });

  await a.step('4_cards', async () => {
    await a.hover(f.getByText('Frame 1').first(), 1500);
    const shot = f.locator('select').filter({ hasText: 'Wide Shot' }).nth(1); await a.hover(shot, 900); await shot.selectOption({ label: 'Close-Up' }); await shot.evaluate((el) => { if (el.selectedOptions[0].textContent.trim() !== 'Close-Up') throw new Error('shot not changed'); });
    await a.wait(900);
    const desc = f.getByLabel('Frame 1 what we see');
    await a.click(desc, 300); await desc.fill('A glowing digital alarm clock on a wooden nightstand reading 6:00 AM, golden light through the curtains'); await a.wait(1200);
    await a.hover(f.getByText('Start from shot preset').first(), 1500);
    await a.hover(f.getByText(/Enhance/).first(), 1500);
    await a.hover(f.getByLabel('Frame 1 narration / dialogue'), 1500);
    await a.hover(f.getByLabel('Frame 1 director notes'), 1200);
  });

  await a.step('5_images', async () => {
    await a.hover(btn('Generate frame 1'), 1500);
    await a.click(btn('Generate frame 2'), 500); await a.wait(5200);
    await a.hover(btn('Generate all frames'), 5500);
  });

  await a.step('6_toolbar', async () => {
    await P.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await a.wait(1200);
    await a.hover(btn('Nano Banana'), 1500);
    await a.click(btn('16:9'), 1800); await P.keyboard.press('Escape'); await a.wait(600);
    await a.click(btn('+ Add frame'), 1800);
    await a.click(f.getByRole('button', { name: /Undo/ }).first(), 1500);
    await a.click(f.getByRole('button', { name: /Redo/ }).first(), 1200);
    await a.click(f.getByRole('button', { name: /Undo/ }).first(), 1200);
    await a.hover(f.locator('select[aria-label="Layout"]').first(), 1800);
  });

  await a.step('7_timeline', async () => {
    const sec = f.getByLabel('Frame 1 duration in seconds');
    await a.click(sec, 300); await sec.fill('7'); await sec.press('Tab'); await a.wait(1600);
    await sec.fill('5'); await sec.press('Tab'); await a.wait(1200);
    await P.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })); await a.wait(1800);
    await a.hover(btn('Go to frame 2'), 1200);
    await a.click(btn('Go to frame 3'), 1800);
  });

  await a.step('8_export', async () => {
    await P.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await a.wait(1200);
    await a.click(btn(/Tools/), 1200);
    for (const n of [/GTM Boost/, /Recipes/, /Prompts/]) await a.hover(f.getByText(n).first(), 800);
    await a.click(f.getByText(/Compare frames/).first(), 2500);
    await P.keyboard.press('Escape'); await a.wait(800);
    const closeBtn = f.getByRole('button', { name: /Close|×|✕/ }).first(); if (await closeBtn.count()) await closeBtn.click().catch(() => {});
    await a.wait(500);
    await a.click(f.getByRole('button', { name: /Export/ }).first(), 1000);
    for (const n of ['PDF shot sheet', 'CSV shot list', 'JSON']) await a.hover(f.getByText(n, { exact: true }).first(), 900);
    await P.keyboard.press('Escape'); await a.wait(400);
  });

  await a.step('9_save', async () => {
    await a.type(f.getByPlaceholder('Project name'), 'Alarm clock ad', 500);
    await a.click(btn('Save'), 2500);
    await a.hover(btn('Load'), 1000);
    await a.click(btn('Load'), 2500);
    await a.hover(btn('Delete'), 1500);
  });

  await a.step('10_handoff', async () => {
    await P.evaluate(() => window.scrollTo({ top: 600, behavior: 'smooth' })); await a.wait(1500);
    await a.hover(f.getByText(/Animate/).first(), 2200);
    await a.hover(f.getByRole('button', { name: 'Publish' }).first(), 1800);
    await P.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await a.wait(1200);
    await a.hover(btn('Send to video studio'), 2000);
    for (const n of [/Thumbnail/, /Personalize/, /Video Pages/]) await a.hover(btn(n), 1300);
    await a.wait(2000);
  });
  a.mark('end');
  await a.done();
})();
