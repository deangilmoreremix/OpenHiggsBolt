const { start, MEDIA, abs } = require('./lib.real');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const REC = process.env.REC === '1';
(async () => {
  const r = await start(REC ? (process.env.NAME || 'audio') : 'xaud', { record: REC }); const { page } = r;
  r.state.kind = 'audio';
  const gen = () => page.getByRole('button', { name: /generate track/i });
  const modelBtn = () => page.getByText('Audio Model').first().locator('xpath=following::button[1]');
  const scrollSide = async (px) => { await page.mouse.move(200, 420); await page.mouse.wheel(0, px); await r.wait(900); };
  const pickModel = async (name) => {
    await r.click(modelBtn(), 1000);
    const it = page.getByRole('button', { name: new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first();
    await r.click(it, 1200);
  };
  const audioInputs = () => page.locator('input[type=file][accept="audio/*"]');
  const sections = {
    1: ['open_studio', async () => { await r.goto('/studio/audio'); await r.wait(2500); }],
    2: ['suno_create_fields', async () => {
      await r.hover(page.getByText('Estimated cost').first(), 800);
      await r.type(page.locator('textarea').first(), 'City lights and late night plans, we run it back again', 700);
      await r.type(page.locator('input[type=text]').first(), 'confident hip hop, punchy 808 bass, crisp hi-hats', 700);
      await scrollSide(350); await r.shot('suno_fields1'); await scrollSide(450); await r.shot('suno_fields2'); await scrollSide(450); await r.shot('suno_fields3');
      await scrollSide(-1500); await r.wait(500);
    }],
    3: ['suno_generate_player', async () => {
      if (process.env.DRY === '1') return; const src1 = await page.evaluate(() => [...document.querySelectorAll('audio')].map((x) => x.currentSrc || x.src).filter(Boolean)); await r.click(gen(), 600); await page.waitForFunction((s) => [...document.querySelectorAll('audio')].some((x) => { const u = x.currentSrc || x.src; return u && !s.includes(u); }), src1, { timeout: 300000 }); await r.wait(2500); await r.mark('audio_result'); await r.shot('audio_result');
      await page.mouse.move(927, 481, { steps: 24 }); await r.wait(300); await page.mouse.click(927, 481); await r.wait(3500); await r.shot('audio_playing');
      const mute = page.locator('button').filter({ has: page.locator('svg') }).nth(0); await page.mouse.move(626, 481, { steps: 14 }); await r.wait(900);
      await page.mouse.move(900, 425, { steps: 14 }); await page.mouse.click(1000, 425); await r.wait(1500);
      await page.mouse.click(927, 481); await r.wait(800);
      const save = page.locator('button[title="Download Audio"]').first(); if (await save.count()) await r.hover(save, 900);
    }],
    4: ['model_dropdown_tour', async () => {
      await r.click(modelBtn(), 1200); await r.shot('models_open');
      for (let i = 0; i < 6; i++) { await page.mouse.move(200, 300); await page.mouse.wheel(0, 140); await r.wait(900); }
      await r.shot('models_scrolled'); await page.mouse.move(200, 300); await page.mouse.wheel(0, -2000); await r.wait(600); await r.click(page.getByRole('button', { name: /^Suno Create Music/ }).first(), 900);
    }],
    5: ['suno_remix_upload', async () => {
      await pickModel('Suno Remix Music'); await r.shot('remix_selected');
      const au = audioInputs(); console.log('audio inputs', await au.count());
      await r.upload(au.first(), abs(MEDIA.audio[0]), 2500); await r.shot('remix_uploaded');
    }],
    6: ['suno_extend', async () => {
      await pickModel('Suno Extend Music'); await r.shot('extend_selected');
      await r.upload(audioInputs().first(), abs(MEDIA.audio[1]), 2500);
      const rng = page.locator('input[type=range]').first(); if (await rng.count()) { await r.move(rng); await rng.focus(); for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await r.wait(120); } }
      await r.shot('extend_ready');
    }],
    7: ['mashup_two_tracks', async () => {
      await pickModel('Suno Generate Mashup'); await r.shot('mashup_selected');
      const au = audioInputs(); console.log('mashup inputs', await au.count());
      await r.upload(au.first(), abs(MEDIA.audio[2]), 2200); if ((await au.count()) > 1) await r.upload(au.nth(1), abs(MEDIA.audio[3]), 2200); else throw new Error('mashup needs two audio inputs, found ' + (await au.count())); await r.shot('mashup_ready');
    }],
    8: ['generate_sounds', async () => {
      await pickModel('Suno Generate Sounds'); await r.shot('sounds_selected');
      await r.type(page.locator('textarea').first(), 'Rain on a tin roof with distant thunder', 600);
      await scrollSide(400); await r.shot('sounds_fields');
    }],
    9: ['speech_minimax', async () => {
      await pickModel('Minimax Speech HD'); await r.shot('speech_selected');
      await r.type(page.locator('textarea').first(), 'Welcome to the studio. Let us create something great today.', 700);
      await scrollSide(400); await r.shot('speech_fields'); await scrollSide(500); await r.shot('speech_fields2');
      await scrollSide(-1500); r.state.kind = 'audio'; if (process.env.DRY === '1') return; const src0 = await page.evaluate(() => [...document.querySelectorAll('audio')].map((x) => x.currentSrc || x.src).filter(Boolean)); await r.click(gen(), 600); await page.waitForFunction((s) => [...document.querySelectorAll('audio')].some((x) => { const u = x.currentSrc || x.src; return u && !s.includes(u); }), src0, { timeout: 300000 }); await r.wait(2500); await r.shot('speech_result');
    }],
    10: ['other_models', async () => {
      for (const m of ['ElevenLabs TTS Turbo 2.5', 'Fish Audio S2.1 Pro', 'MiniMax Music 3.0', 'Lyria 3 Pro']) { await pickModel(m); await r.wait(900); await r.shot('model_' + m.replace(/\W+/g, '')); }
      await r.mark('audio_end');
    }],
  };
  for (const k of Object.keys(sections)) {
    if (ONLY.length && !ONLY.includes(k)) continue;
    await r.step(`${k}_${sections[k][0]}`, sections[k][1]);
  }
  await r.done();
})();
