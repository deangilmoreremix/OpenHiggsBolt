// Memory of the whole browser process tree (RSS) around an export: runner kept (before VO-06) vs released (after).
const L = require('./lib.cjs'); const cp = require('child_process');
const tree = (rootPid) => { const rows = cp.execSync('ps -eo pid=,ppid=,rss=').toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)); const kids = new Map(); rows.forEach(([p, pp, r]) => { (kids.get(pp) || kids.set(pp, []).get(pp)).push([p, r]); }); let sum = 0; const walk = (p) => { for (const [c, r] of kids.get(p) || []) { sum += r; walk(c); } }; const self = rows.find((r) => r[0] === rootPid); if (self) sum += self[2]; walk(rootPid); return Math.round(sum / 1024); };
(async () => {
  const { chromium } = require('/tmp/claude-0/ohb-vo06-c/node_modules/playwright-core'); const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--vo06-marker=mem'] }); const pid = +cp.execSync("pgrep -f 'vo06-marker=mem' | while read p; do grep -qa -- '--type=' /proc/$p/cmdline || echo $p; done | head -1").toString().trim(); const { page } = await L.open(b);
  const mb = async (label) => { await page.waitForTimeout(1500); const v = tree(pid); console.log(label.padEnd(52), v, 'MB RSS'); return v; };
  await page.evaluate(`window.mk = (res, fps, secs) => { const H = window.H; const base = 'http://127.0.0.1:3611/media/'; const edit = H.normalizeEdit({ trimEnd: secs, overlays: [H.newOverlay('text', { start: 0, end: secs, text: 'Hi', left: 10, top: 10, width: 50, height: 14 })] });
    const { project, aspect } = H.editProject({ main: { src: base + 'src_motion.mp4', duration: 12, width: 1280, height: 720 }, edit }); return H.timelineToComposition(project, { quality: res, aspect, fps }); };`);
  const base = await mb('page open, nothing run');
  for (let i = 0; i < 2; i++) await page.evaluate(async () => { await window.H.exportModel(window.mk('1080p', 30, 12), { container: 'mp4', quality: '1080p' }); });
  const kept = await mb('after 2 exports, runner kept (the behaviour before)');
  await page.evaluate(() => window.H.client.releaseExportRunner());
  const rel = await mb('after releaseExportRunner() (idle release, now)');
  console.log('delta kept-vs-released:', kept - rel, 'MB; baseline:', base, 'MB');
  await b.close();
})().catch((e) => { console.error(e.message.slice(0, 500)); process.exit(1); });
