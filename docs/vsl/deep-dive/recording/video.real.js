const { start, MEDIA, abs } = require('./lib.real');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const REC = process.env.REC === '1';
const PROMPT = 'A luxury jewelry commercial: a velvet box opens to reveal a sparkling diamond ring, slow push-in';
(async () => {
  const r = await start(REC ? 'video' : 'xvid', { record: REC }); const { page } = r; let EST = null; page.on('response', async (x) => { if (/estimate-cost|estimate_cost/.test(x.url())) { try { const j = await x.json(); EST = j.cost ?? j.estimated_cost ?? null; console.log('ESTIMATE', x.url().split('/').slice(-2,-1)[0], EST); } catch (e) {} } });
  r.state.kind = 'video';
  const gen = () => page.getByRole('button', { name: /^generate$/i });
  const model = () => page.locator('button[data-help="model"]');
  const search = () => page.locator('input[placeholder="Search models..."]');
  const vis = async () => search().first().isVisible().catch(() => false);
  const openModel = async () => { if (!(await vis())) await r.click(model(), 900); };
  const closePop = async () => { await page.mouse.move(1250, 140, { steps: 12 }); await page.mouse.click(1250, 140); await r.wait(700); if (await vis()) { await page.keyboard.press('Escape'); await r.wait(500); } };
  const pickModel = async (name, cat) => {
    await openModel();
    if (cat) await r.click(page.getByRole('button', { name: new RegExp('^' + cat + '$') }).first(), 900);
    await r.type(search(), name, 900); await r.shot('search_' + name.replace(/\W+/g, ''));
    const sb = await search().boundingBox();
    const cands = page.getByText(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    const n = await cands.count(); let row = null;
    for (let i = 0; i < n; i++) { const bb = await cands.nth(i).boundingBox(); if (bb && bb.y > sb.y + 20 && bb.x >= sb.x - 5 && bb.x < sb.x + sb.width && await cands.nth(i).evaluate(e => { if (e.closest('input,textarea')) return false; const q = e.getBoundingClientRect(); const t = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return !!t && (t === e || e.contains(t)); })) { row = cands.nth(i); break; } }
    if (!row) throw new Error('no popover row for ' + name);
    await r.click(row, 1300);
    if (await vis()) await closePop();
  };
  const menuButton = (re) => page.locator('button').filter({ hasText: re }).first();
  const rawClick = async (loc, pause = 800) => { const q = await loc.boundingBox(); await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 20 }); await r.wait(250); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await r.wait(pause); };
  const fileInputs = () => page.locator('input[type=file]');
  const sections = {
    1: ['open_studio', async () => { await r.goto('/studio/video'); await r.wait(2500); }],
    2: ['prompt_and_generate', async () => {
      await r.type(page.locator('textarea').first(), PROMPT, 800);
      await r.wait(4000); console.log('GUARD estimate', EST); await r.shot('dry'); if (process.env.DRY === '1') return; if (EST == null) EST = parseFloat(process.env.EST_USD || ''); if (!(EST <= 0.4)) throw new Error('cost guard: estimate ' + EST); await r.hover(gen(), 1200); await r.click(gen(), 500); await page.locator('video').first().waitFor({ state: 'attached', timeout: 600000 }); await r.wait(3000); await r.mark('first_result'); await r.shot('first_result');
    }],
    3: ['model_popover_tour', async () => {
      await openModel(); await r.shot('model_open');
      for (const t of ['Text to Video', 'Image to Video', 'Video Tools', 'All']) await r.click(page.getByRole('button', { name: new RegExp('^' + t + '$') }).first(), 1500);
      await r.shot('model_tabs'); await closePop();
    }],
    4: ['mode_menu_seedance2', async () => {
      await r.click(menuButton(/^From prompt$/), 1000); await r.shot('mode_menu');
      const items = page.getByRole('menuitemradio'); const n = await items.count(); console.log('mode items', n);
      for (let i = 0; i < n; i++) await r.hover(items.nth(i), 650);
      await page.keyboard.press('Escape'); await r.wait(400);
    }],
    5: ['animate_image', async () => {
      await r.click(menuButton(/^From prompt$/), 900);
      await r.click(page.getByRole('menuitemradio', { name: /Animate image/ }).first(), 1200); await r.shot('animate_mode');
      await r.upload(fileInputs().first(), abs(MEDIA.image[1]), 2200); await r.shot('animate_uploaded');
      await r.type(page.locator('textarea').first(), 'Slow dolly in, golden light shimmering on the glass', 500);
      await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(600000); await r.shot('animate_result');
    }],
    6: ['keyframes', async () => {
      await page.keyboard.press('Escape'); await r.wait(300);
      await r.click(menuButton(/^Animate image$/), 900);
      await r.click(page.getByRole('menuitemradio', { name: /Start & end frames/ }).first(), 1200); await r.shot('keyframes_mode');
      const inp = fileInputs(); console.log('keyframe inputs', await inp.count());
      await r.upload(inp.first(), abs(MEDIA.image[0]), 1800); console.log('inputs after start', await inp.count());
      if (await inp.count()) await r.upload(inp.first(), abs(MEDIA.image[2]), 1800);
      await r.shot('keyframes_ready');
    }],
    7: ['references', async () => {
      await r.click(menuButton(/^Start & end frames$/), 900);
      await r.click(page.getByRole('menuitemradio', { name: /Use references/ }).first(), 1200); await r.shot('references_mode');
    }],
    8: ['settings_menus', async () => {
      const sbs = page.getByRole('button', { name: /^Settings/ }); let sb = null; for (let i = 0; i < await sbs.count(); i++) { const q = await sbs.nth(i).boundingBox(); if (q && q.y > 450) sb = sbs.nth(i); } if (sb) { await r.click(sb, 1500); await r.shot('settings_open'); await page.keyboard.press('Escape'); await r.wait(400); } else console.log('no composer Settings button on this model');
      for (const [nm, re] of [['aspect', /^\d+:\d+$/], ['duration', /^\d+s$/], ['resolution', /^\d+p$/]]) {
        const b = page.locator('button').filter({ hasText: re }).first(); if (await b.count()) { await r.click(b, 1000); await r.shot('menu_' + nm); const it = page.getByRole('menuitemradio'); const n = await it.count(); for (let i = 0; i < Math.min(n, 4); i++) await r.hover(it.nth(i), 500); await page.keyboard.press('Escape'); await r.wait(400); }
      }
    }],
    9: ['video_tools', async () => {
      await openModel(); await r.click(page.getByRole('button', { name: /^Video Tools$/ }).first(), 1500); await r.shot('video_tools');
      const det = page.locator('summary'); console.log('summaries', await det.count());
      for (let i = 0; i < Math.min(await det.count(), 2); i++) { await r.click(det.nth(i), 1200); await r.shot('tools_group' + i); }
      await closePop();
    }],
    10: ['wan_edit_extend', async () => {
      await pickModel('Wan 2.7', 'All'); await r.wait(1000); await r.shot('wan_selected');
      await r.click(menuButton(/^(From prompt|Start & end frames|Use references|Animate image)$/), 900); await r.shot('wan_modes');
      const items = page.getByRole('menuitemradio'); const n = await items.count(); console.log('wan modes', n);
      for (let i = 0; i < n; i++) await r.hover(items.nth(i), 600);
      const ev = page.getByRole('menuitemradio', { name: /Edit video/ }).first(); if (await ev.count()) { await r.click(ev, 1200); await r.upload(fileInputs().first(), abs(MEDIA.video[1]), 2200); await r.shot('wan_edit_uploaded');
        await r.type(page.locator('textarea').first(), 'Change the background to a neon-lit city at night', 500); await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(600000); await r.shot('wan_edit_result'); }
      await r.click(menuButton(/^Edit video$/), 900); const ex = page.getByRole('menuitemradio', { name: /Extend video/ }).first(); if (await ex.count()) { await r.click(ex, 1200); await r.shot('wan_extend_mode'); } else await page.keyboard.press('Escape');
    }],
    11: ['kling_transfer_motion', async () => {
      await pickModel('Kling 3.0', 'All'); await r.wait(1000); await r.shot('kling_selected');
      await r.hover(menuButton(/^Transfer motion$/), 1200);
      const inp = fileInputs(); console.log('tm inputs', await inp.count());
      await r.upload(inp.first(), abs(MEDIA.image[2]), 2000); await r.shot('transfer_char');
      if (await inp.count()) await r.upload(inp.first(), abs(MEDIA.video[1]), 2500);
      await r.shot('transfer_ready');
      await r.type(page.locator('textarea').first(), 'The character performs the same moves in a sunlit studio', 500);
      await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(600000); await r.shot('transfer_result');
    }],
    12: ['gallery_actions', async () => {
      const v = page.locator('video').first(); await r.hover(v, 1500);
      for (const t of ['Download', 'Delete']) { const b = page.locator(`button[title="${t}"]`).first(); if (await b.count()) await r.hover(b, 800); }
      await r.shot('video_gallery_hover');
      await r.mark('video_end');
    }],
  };
  for (const k of Object.keys(sections)) {
    if (ONLY.length && !ONLY.includes(k)) continue;
    await r.step(`${k}_${sections[k][0]}`, sections[k][1]);
  }
  await r.done();
})();
