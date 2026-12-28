// VO-06: the MediaInfo ("Show video details") panel of the BUILT studio, read on a REAL exported MP4 (H.264/AAC), compared with ffprobe of the same file.
//   usage: OV_ASSETS=<dir containing exported.mp4> node scripts/e2e-outreach-vo06/mediainfo.cjs   (STAND-IN host page, CDN and storage)
process.env.OV_ASSETS = process.env.OV_ASSETS || '/tmp/claude-0/vo06w/assets';
const path = require('path'); const L = require('../e2e-outreach/lib.cjs'); const W = require('./workflow-lib.cjs');
(async () => {
  const file = path.join(process.env.OV_ASSETS, 'exported.mp4'); const p = W.probe(file);
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server'] });
  const v = { url: 'https://cdn.standin.test/exported.mp4', duration: p.duration, hasAudio: true, type: 'camera', width: p.v.w, height: p.v.h };
  const s = await L.openStudio(b, { draft: L.baseDraft({ video: v, sourceVideo: v }) }); const net = W.installNet(s.ctx);
  await L.gotoStep(s, 'Record'); await s.frame.locator('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2500);
  await s.frame.locator('[data-tools-tab="cut"]').click(); await s.frame.locator('[data-video-details-read]').first().evaluate((e) => e.click()); await s.page.waitForTimeout(3500);
  const rows = await s.frame.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-detail]')].map((d) => [d.dataset.detail, d.textContent])));
  console.log('panel', JSON.stringify(rows)); console.log('ffprobe', JSON.stringify(p));
  const ok = [
    ['duration', Math.abs(parseFloat(rows.Duration.replace(/^[^(]*\(/, '')) - p.duration) < 0.011], ['resolution', rows.Resolution === `${p.v.w} x ${p.v.h}`],
    ['codecs', rows['Video codec'] === 'AVC' && rows['Audio codec'] === 'AAC'], ['container', rows.Container === 'MPEG-4'], ['frame rate', new RegExp('^' + p.v.fps + ' fps').test(rows['Frame rate'])],
    ['sample rate', rows['Audio sample rate'].startsWith(p.a.rate + ' Hz')], ['file size', rows['File size'] === (p.size / 1000).toFixed(1) + ' KB'], ['bitrate', Math.abs(parseFloat(rows.Bitrate) - p.bitrate / 1000) < 2],
  ];
  ok.forEach(([n, g]) => console.log((g ? 'PASS ' : 'FAIL ') + 'MediaInfo ' + n + ' equals ffprobe'));
  net.close(); await b.close(); process.exit(ok.every((x) => x[1]) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
