const { start, MEDIA, abs } = require('./lib.real');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const REC = process.env.REC === '1';
const PROMPT = 'A luxury perfume bottle on a travertine slab, warm golden light, product photography';
(async () => {
  const r = await start(REC ? (process.env.NAME || 'image') : 'ximg', { record: REC }); const { page } = r;
  const gen = () => page.getByRole('button', { name: /^generate$/i });
  const model = () => page.locator('button[data-help="model"]');
  const search = () => page.locator('input[placeholder="Search models..."]');
  const vis = async () => search().first().isVisible().catch(() => false);
  const openModel = async () => { if (!(await vis())) await r.click(model(), 900); };
  const closePop = async () => { await page.mouse.move(1100, 140, { steps: 12 }); await page.mouse.click(1100, 140); await r.wait(700); if (await vis()) { await page.keyboard.press('Escape'); await r.wait(500); } };
  const pickModel = async (name, cat) => {
    await openModel();
    if (cat) await r.click(page.getByRole('button', { name: new RegExp('^' + cat + '$') }).first(), 800);
    await r.type(search(), name, 900); await r.shot('search_' + name.replace(/\W+/g, ''));
    const sb = await search().boundingBox();
    const cands = page.getByText(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    const n = await cands.count(); let row = null;
    for (let i = 0; i < n; i++) { const bb = await cands.nth(i).boundingBox(); if (bb && bb.y > sb.y + 20 && bb.x >= sb.x - 5 && bb.x < sb.x + sb.width && await cands.nth(i).evaluate(e => { if (e.closest('input,textarea')) return false; const q = e.getBoundingClientRect(); const t = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return !!t && (t === e || e.contains(t)); })) { row = cands.nth(i); break; } }
    if (!row) throw new Error('no popover row for ' + name);
    await r.click(row, 1200);
    if (await vis()) await closePop();
  };
  const sections = {
    1: ['open_studio', async () => { await r.goto('/studio/image'); await r.wait(2500); }],
    2: ['prompt_and_generate', async () => {
      await r.type(page.locator('textarea').first(), PROMPT, 800);
      await r.hover(gen(), 1500); await r.click(gen(), 500); await page.locator('img[alt^="A luxury perfume"]').first().waitFor({ timeout: 150000 }); await r.wait(1500); await r.mark('first_result'); await r.shot('first_result');
    }],
    3: ['gallery_actions', async () => {
      const card = page.locator('img').filter({ has: page.locator('xpath=self::*') }).first();
      const img = page.locator('img[alt^="A luxury perfume"]').first();
      await r.hover(img, 1200);
      for (const t of ['Copy prompt', 'Copy image', 'Post this to a social network', 'Download', 'Delete']) { const b = page.locator(`button[title="${t}"]`).first(); if (await b.count()) await r.hover(b, 900); }
      await r.shot('gallery_hover');
      { const bb = await img.boundingBox(); await page.mouse.move(bb.x + 30, bb.y + bb.height - 40, { steps: 20 }); await r.wait(300); await page.mouse.click(bb.x + 30, bb.y + bb.height - 40); await r.wait(1800); } await r.shot('fullscreen');
      await r.wait(1500);
      const xbtn = page.locator('div:has(> img[alt="Fullscreen Preview"]) ~ button, div.fixed button').first();
      await page.mouse.move(1390, 60, { steps: 20 }); await page.mouse.click(1390, 48); await r.wait(900);
      if (await page.locator('img[alt="Fullscreen Preview"]').count()) { await page.keyboard.press('Escape'); await r.wait(600); }
      console.log('fullscreen still open?', await page.locator('img[alt="Fullscreen Preview"]').count());
    }],
    4: ['model_popover_tour', async () => {
      await openModel(); await r.shot('model_open');
      for (const t of ['Text to Image', 'Image to Image', 'All']) await r.click(page.getByRole('button', { name: new RegExp('^' + t + '$') }).first(), 1300);
      const rail = page.locator('button[title]').filter({ hasNot: page.locator('x') });
      for (const p of ['All Providers']) { const b = page.locator(`button[title="${p}"]`).first(); if (await b.count()) await r.hover(b, 900); }
      await r.shot('model_rail');
      await closePop();
    }],
    5: ['flux_params', async () => {
      await pickModel('Flux Dev', 'Text to Image'); await r.wait(1200); await r.shot('flux_selected');
      const pbtn = page.getByRole('button', { name: /^PARAMS/ }).first(); if (await pbtn.count()) { await r.click(pbtn, 1500); await r.shot('params_open'); await page.keyboard.press('Escape'); await r.wait(500); }
    }],
    6: ['aspect_ratio', async () => {
      const a = page.locator('button').filter({ hasText: /^\d+:\d+$/ }).first(); await r.click(a, 1000); await r.shot('aspect_open');
      for (const t of ['16:9', '9:16', '21:9']) { const it = page.getByRole('menuitemradio', { name: new RegExp('^' + t) }).first(); if (await it.count()) await r.hover(it, 700); }
      await r.click(page.getByRole('menuitemradio', { name: /^16:9/ }).first(), 900);
    }],
    7: ['nano_banana_pro_resolution', async () => {
      await pickModel('Nano Banana Pro', 'Text to Image'); await r.wait(1200);
      const rb = page.locator('button').filter({ hasText: /^(1k|2k|4k)$/i }).first(); if (await rb.count()) { await r.click(rb, 1000); await r.shot('resolution_open'); const it = page.getByRole('menuitemradio', { name: /2k/i }).first(); if (await it.count()) await r.click(it, 800); else await page.keyboard.press('Escape'); }
    }],
    8: ['batch', async () => {
      const plus = page.locator('button[data-help="batch count"]').nth(1), minus = page.locator('button[data-help="batch count"]').first();
      await r.click(plus, 600); await r.click(plus, 600); await r.shot('batch3'); await r.click(minus, 500); await r.click(minus, 500); // one request per authorization: show the control, generate a single image
      await r.type(page.locator('textarea').first(), 'Minimalist skincare bottle on a marble pedestal, soft studio light, editorial', 600);
      r.state.kind = 'image'; await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(); await r.mark('batch_results'); await r.shot('batch_results');
    }],
    9: ['image_to_image', async () => {
      await pickModel('Nano Banana', 'Image to Image'); await r.wait(1200); await r.shot('i2i_model');
      const up = page.locator('input[type=file][accept="image/*"]').first(); await r.upload(up, abs(MEDIA.image[1]), 2000); await r.shot('i2i_ref');
      await r.type(page.locator('textarea').first(), 'Place the bottle in a sunlit greenhouse with soft shadows', 600);
      await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(); await r.shot('i2i_result');
    }],
    10: ['library', async () => {
      r.state.library = [{ id: 'a1', kind: 'image', url: `${require('./lib.real').ORIGIN}/__demo_media__/image/1.jpg`, name: 'perfume-bottle.jpg', source: 'upload' }];
      await r.click(page.getByRole('button', { name: /^Library$/ }).first(), 1500); await r.shot('library'); await page.keyboard.press('Escape'); await r.wait(700);
    }],
    11: ['effect_type', async () => {
      if (process.env.NAME) await r.goto('/studio/image'); else { await r.goto('/studio/image'); }
      await pickModel('Image Effects', 'Image to Image'); await r.wait(1200);
      const up = page.locator('input[type=file]').first(); await r.upload(up, abs(MEDIA.image[2]), 1800);
      const eb = page.locator('button').filter({ hasText: /Angel Figurine/ }).first();
      await r.click(eb, 1200); await r.shot('effects_open');
      const items = page.getByRole('menuitemradio'); const n = await items.count(); console.log('effects count', n);
      for (let i = 0; i < Math.min(n, 5); i++) await r.hover(items.nth(i), 650);
      if (n > 3) await r.click(items.nth(3), 900); else await page.keyboard.press('Escape');
      await r.shot('effect_chosen');
      await r.type(page.locator('textarea').first(), 'Portrait with a soft studio glow', 500);
      r.state.kind = 'image'; await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(); await r.shot('effect_result');
    }],
    12: ['face_swap', async () => {
      await r.goto('/studio/image');
      await pickModel('Face Swap', 'Image to Image'); await r.wait(1200);
      const inputs = page.locator('input[type=file]'); console.log('file inputs', await inputs.count());
      await r.upload(inputs.nth(0), abs(MEDIA.image[3]), 1800);
      const faceBtn = page.locator('button[title="Swap Face"]').first();
      if (await faceBtn.count()) { await r.hover(faceBtn, 1500); await r.upload(page.locator('input[type=file]').first(), abs(MEDIA.image[2]), 2200); }
      await r.shot('faceswap_ready');
      await r.markToasts(); if (process.env.DRY === '1') return; await r.click(gen(), 500); await r.waitDone(); await r.shot('faceswap_result');
    }],
    13: ['draw_modal', async () => {
      await r.click(page.getByRole('button', { name: 'Draw' }).first(), 1500); await r.shot('draw_open');
      await r.click(page.getByRole('button', { name: /Create blank/ }).first(), 1800); await r.shot('draw_blank');
      const canvas = page.locator('canvas').last(); const bb = await canvas.boundingBox(); console.log('canvas', JSON.stringify(bb));
      const stroke = async (pts) => { await page.mouse.move(pts[0][0], pts[0][1], { steps: 8 }); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(p[0], p[1], { steps: 12 }); await page.mouse.up(); await r.wait(500); };
      const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
      const tool = async (t) => { const b = page.locator(`button[title^="${t}"]`).first(); if (await b.count()) { const q = await b.boundingBox(); await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 18 }); await r.wait(250); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await r.wait(450); await page.mouse.move(cx, cy - 200, { steps: 10 }); await r.wait(300); } else console.log('no tool', t); };
      await tool('Draw pencil'); await stroke([[cx - 220, cy + 60], [cx - 120, cy - 80], [cx - 20, cy + 40], [cx + 80, cy - 100], [cx + 180, cy + 20]]);
      const sw = page.locator('button[style*="background-color"]'); if (await sw.count() > 3) { await r.click(sw.nth(3), 600); await stroke([[cx - 200, cy + 110], [cx + 200, cy + 110]]); }
      await tool('Rectangle shape'); await stroke([[cx - 140, cy - 150], [cx + 40, cy - 60]]);
      await tool('Arrow shape'); await stroke([[cx + 60, cy + 150], [cx + 220, cy + 70]]);
      await tool('Text tool'); await page.mouse.click(cx - 200, cy + 150); await r.wait(500); await page.keyboard.type('SALE', { delay: 120 }); await r.wait(800); await r.shot('draw_shapes');
      await tool('Eraser'); await stroke([[cx - 230, cy + 50], [cx - 110, cy + 50]]);
      await tool('Undo'); await tool('Undo'); await tool('Redo');
      const bs = page.locator('button[title="Adjust Brush / Font Size"]').first(); if (await bs.count()) { const q = await bs.boundingBox(); await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 18 }); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await r.wait(1200); await r.shot('draw_brushsize'); await page.mouse.click(cx, cy - 190); await r.wait(500); }
      await r.shot('draw_tools_done');
      await r.type(page.locator('input[placeholder^="Describe what you want to generate"]').first(), 'Turn the sketch into a polished product poster', 600);
      const am = page.locator('button').filter({ hasText: /^(Auto|16:9|9:16|4:3|3:4|1:1)$/ }).last(); if (await am.count()) { await r.click(am, 900); await r.shot('draw_aspect'); await page.keyboard.press('Escape'); await r.wait(400); }
      await r.markToasts(); if (process.env.DRY === '1') return; await r.click(page.getByRole('button', { name: /Generate Image/ }).first(), 600); await r.waitDone(); await r.shot('draw_done');
      await r.mark('image_end');
    }],
  };
  for (const k of Object.keys(sections)) {
    if (ONLY.length && !ONLY.includes(k)) continue;
    await r.step(`${k}_${sections[k][0]}`, sections[k][1]);
  }
  await r.done();
})();
