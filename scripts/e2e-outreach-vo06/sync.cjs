// VO-06 seam check: A/V sync and voiceover placement of REAL exports made through the studio's own Export tab, for the edit types that
// take different paths through the export (quick segment render, Remotion render alone, Remotion + FFmpeg finishing pass with reorder / freeze).
// Source: a SYNTHETIC 6 s clip (1280x720 30 fps, white flash and 1 kHz tone burst together at 2.000 s). STAND-INS: host page, Supabase (memory), CDN (this disk), FFmpeg core from disk.
//   OV_ASSETS=<dir with src_clap.mp4 and vo.wav> OV_OUT=<dir> node scripts/e2e-outreach-vo06/sync.cjs [variant,...]
const fs = require('fs'); const path = require('path');
process.env.OV_ASSETS = process.env.OV_ASSETS || '/tmp/claude-0/vo06w/assets';
const L = require('../e2e-outreach/lib.cjs'); const W = require('./workflow-lib.cjs'); const A = require('./an.cjs');
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo06w/out'; fs.mkdirSync(OUT, { recursive: true });
const SRC = process.env.SRC || 'src_clap.mp4'; // src_clap.webm (VP9 + Opus, like a recorded take) can be used the same way
const V = { url: 'https://cdn.standin.test/' + SRC, duration: 6, hasAudio: true, type: 'upload', width: 1280, height: 720 };
const O720 = { format: 'mp4', resolution: '720p', fps: 30 };
const VO = (at) => ({ id: 'vo-1', src: 'https://cdn.standin.test/vo.wav', name: 'voice', at, duration: 4.12, volume: 1 });
const VARIANTS = {
  trim_quick: { edit: { trimStart: 0.5, trimEnd: 5.5 }, expect: { dur: 5, clap: 1.5 } },
  render_only: { edit: { output: { format: 'mp4', resolution: '720p', fps: 24 } }, expect: { dur: 6, clap: 2 } },
  freeze: { edit: { output: O720, finish: { freeze: { at: 3, hold: 1 } } }, expect: { dur: 7, clap: 2 } },
  reorder: { edit: { output: O720, finish: { segments: [[0, 1.5], [3, 6], [1.5, 3]] } }, expect: { dur: 6, clap: 5 } },
  reorder_freeze: { edit: { output: O720, finish: { segments: [[0, 1.5], [3, 6], [1.5, 3]], freeze: { at: 3, hold: 1 } } }, expect: { dur: 7, clap: 6 } }, // 4.5 s + 0.5 s into the last part + the 1 s hold before it
  voiceover_render: { edit: { output: { format: 'mp4', resolution: '720p', fps: 24 }, audio: { voiceovers: [VO(1.0)] } }, expect: { dur: 6, clap: 2, vo: 1.0 } },
  voiceover_finish: { edit: { output: O720, finish: { segments: [[0, 1.5], [3, 6], [1.5, 3]], freeze: { at: 3, hold: 1 } }, audio: { voiceovers: [VO(1.0)] } }, expect: { dur: 7, clap: 6, vo: 1.0 } }, // the clap/flash columns are not meaningful with a voiceover mixed over the tone
};
const only = process.argv[2] ? process.argv[2].split(',') : Object.keys(VARIANTS);
(async () => {
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server'] });
  const rows = [];
  for (const name of only) {
    const v = VARIANTS[name]; const s = await L.openStudio(b, { draft: L.baseDraft({ video: V, sourceVideo: V, edit: v.edit }) }); const net = W.installNet(s.ctx);
    await L.gotoStep(s, 'Record'); await s.frame.locator('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2000); await s.frame.locator('[data-tools-tab="export"]').click(); await s.page.waitForTimeout(500);
    await s.frame.locator('[data-edit-apply]').click(); const t0 = Date.now(); let msg = '';
    while (Date.now() - t0 < 300000) { msg = await s.frame.evaluate(() => /(Edits applied|Stopped|Could not|failed|cannot)[^\n]*/i.exec(document.body.innerText)?.[0] || '').catch(() => ''); if (msg) break; await s.page.waitForTimeout(500); }
    await s.frame.locator('[data-tools-tab="export"]').click().catch(() => {}); await s.page.waitForTimeout(400);
    await s.frame.evaluate(() => { window.showSaveFilePicker = undefined; });
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 20000 }), s.frame.locator('[data-edit-download]').click()]);
    const file = path.join(OUT, `sync-${SRC.replace(/\W/g, '_')}-${name}.mp4`); await dl.saveAs(file);
    const p = A.probe(file); const clapA = A.clapAudio(file); const flashV = A.flashVideo(file, p.v.fps, 150);
    const row = { variant: name, msg: msg.slice(0, 40), dur: Number(p.dur.toFixed(3)), expectDur: v.expect.dur, v: p.v, a: p.a, clapAudio: clapA, flashVideo: flashV, avDeltaMs: clapA != null && flashV != null ? Math.round((clapA - flashV) * 1000) : null, expectClap: v.expect.clap, errors: s.state.errors.length };
    if (v.expect.vo != null) {
      // The voiceover is looked for in three places (the first, middle and last 0.5 s of it). Whole = each part sits exactly (expected at + its own offset into the voiceover).
      const R = 4000; const vo = W.pcm(path.join(process.env.OV_ASSETS, 'vo.wav'), R); const out = W.pcm(file, R, 0, 9); const parts = [];
      for (const into of [0, 1.8, 3.5]) { const hit = W.findClip(out, vo.slice(Math.floor(into * R), Math.floor((into + 0.5) * R)), R); const want = v.expect.vo + into; parts.push({ intoVoiceover: into, foundAt: Number(hit.at.toFixed(3)), corr: Number(hit.corr.toFixed(2)), expectedAt: Number(want.toFixed(3)), offsetMs: Math.round((hit.at - want) * 1000) }); }
      row.voiceover = { parts, whole: parts.every((p) => p.corr >= 0.35 && Math.abs(p.offsetMs) <= 40) };
    }
    rows.push(row); console.log(JSON.stringify(row)); net.close(); await s.ctx.close();
  }
  fs.writeFileSync(path.join(OUT, `sync-results-${SRC.replace(/\W/g, '_')}.json`), JSON.stringify(rows, null, 1));
  await b.close(); process.exit(0);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
