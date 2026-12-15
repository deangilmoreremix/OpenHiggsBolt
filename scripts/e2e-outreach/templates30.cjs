// Video Outreach browser check 5: ALL 30 personalized thumbnail styles in the studio's thumbnail designer (real canvas, real template engine).
// STAND-IN data only (see README): the 3 s test-pattern video, a stand-in logo and prospects. Nothing here is production.
// For every style: it is in the Look list, draws a non-blank picture on the designer canvas, and differs from the classic look.
// The QR style (#28) says why it cannot be drawn until the prospect links exist, and draws once they do. Then one real still (JPEG) and one
// real GIF are downloaded through the designer's own button and checked by their file signature.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('templates30');

const canvasStats = (f) => f.evaluate(() => {
  const c = document.querySelector('[data-thumb-canvas]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let sum = 0, nonFlat = 0; const first = [d[0], d[1], d[2]];
  for (let i = 0; i < d.length; i += 4) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 2147483647; if (Math.abs(d[i] - first[0]) + Math.abs(d[i + 1] - first[1]) + Math.abs(d[i + 2] - first[2]) > 24) nonFlat++; }
  return { hash: sum, nonFlat: nonFlat / (d.length / 4), w: c.width, h: c.height };
});

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const withLinks of [false, true]) {
    const tag = `[desktop${withLinks ? ', links made' : ', no links yet'}] `;
    const draft = L.baseDraft(); if (withLinks) draft.campaign = L.campaignFor(draft.contacts);
    const s = await L.openStudio(b, { view: 'desktop', draft });
    const f = s.frame;
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(800);
    await f.locator('[data-editor-tool="thumbnail"]').click();
    const dz = f.locator('[data-thumb-designer]'); await dz.waitFor({ timeout: 15000 });
    const look = dz.locator('[data-thumb-look]');
    await s.page.waitForFunction(() => document.getElementById('studio').contentDocument.querySelectorAll('[data-thumb-look] option').length > 5, null, { timeout: 20000 }).catch(() => {});
    const opts = await look.locator('option').evaluateAll((o) => o.map((x) => ({ v: x.value, t: x.textContent })));
    const styles = opts.filter((o) => o.v);
    check(tag + 'the Look list offers all 30 styles (plus the classic look)', styles.length === 30 && opts.length === 31, `${styles.length} styles`);
    check(tag + 'styles are numbered 1 to 30', styles.every((o, i) => o.t.startsWith(`${i + 1}. `)), styles.map((o) => o.t).join('|'));
    await look.selectOption(''); await s.page.waitForTimeout(500);
    const classic = await canvasStats(f);
    const seen = new Map(); const blank = []; const same = []; const notDrawn = [];
    for (const o of styles) {
      await look.selectOption(o.v); await s.page.waitForTimeout(700);
      const st = await canvasStats(f);
      const note = await dz.locator('[role="alert"]').count() ? await dz.locator('[role="alert"]').first().innerText() : '';
      if (o.v === 'qr-card' && !withLinks) {
        check(tag + 'QR style says it needs the prospect links (no silent fallback)', /QR code/.test(note) && /links first/.test(note), note);
        continue;
      }
      if (note) notDrawn.push(`${o.t}: ${note}`);
      if (st.nonFlat < 0.05) blank.push(o.t);
      if (st.hash === classic.hash) same.push(o.t);
      seen.set(st.hash, (seen.get(st.hash) || []).concat(o.t));
      if (withLinks) await L.shot(s.page, `template-${o.v}`, 'desktop').catch(() => {});
    }
    check(tag + 'no style reported an error', notDrawn.length === 0, notDrawn.join(' || '));
    check(tag + 'every drawn style is a real picture (not blank)', blank.length === 0, blank.join(', '));
    check(tag + 'every drawn style differs from the classic look (the preview is the template, not a fallback)', same.length === 0, same.join(', '));
    const dup = [...seen.values()].filter((v) => v.length > 1);
    check(tag + 'every style draws a different picture', dup.length === 0, JSON.stringify(dup));
    if (withLinks) {
      await look.selectOption('qr-card'); await s.page.waitForTimeout(1500);
      const st = await canvasStats(f);
      check(tag + 'QR style draws once the prospect links exist', st.nonFlat > 0.05 && !(await dz.locator('[role="alert"]').count()), JSON.stringify(st));
      // real exports through the designer's own button
      for (const [name, type, sig] of [['still', 'static', [0xff, 0xd8, 0xff]], ['GIF', 'gif', [0x47, 0x49, 0x46, 0x38]]]) {
        await look.selectOption('personal-greeting'); await s.page.waitForTimeout(400);
        await dz.locator('[data-thumb-tab="preview"]').click(); await dz.locator(`[data-thumb-type="${type}"]`).click(); await s.page.waitForTimeout(300);
        await dz.locator('[data-thumb-tab="main"]').click(); await s.page.waitForTimeout(400);
        const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 60000 }).catch(() => null), dz.locator('[data-thumb-download]').click()]);
        if (!dl) { check(tag + `real ${name} downloads`, false, 'no download'); continue; }
        const buf = require('fs').readFileSync(await dl.path());
        check(tag + `real ${name} downloads with the right file signature (${dl.suggestedFilename()}, ${buf.length} bytes)`, sig.every((x, i) => buf[i] === x) && buf.length > 2000, buf.slice(0, 6).toString('hex'));
        if (type === 'static') await L.shot(s.page, 'template-still-download', 'desktop').catch(() => {});
      }
    }
    check(tag + 'no unhandled JavaScript errors', s.state.errors.length === 0, s.state.errors.join(' | '));
    await s.ctx.close();
  }
  const ok = finish(); await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
