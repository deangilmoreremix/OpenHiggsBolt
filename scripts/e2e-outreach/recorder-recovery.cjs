// Video Outreach browser check 6: a recording that was cut off can be recovered.
// A real Chromium with a FAKE camera and microphone. A real take is started and left running for 24 s, which includes the countdown (one or two 10 s pieces reach the recovery journal),
// then the page is reloaded without stopping it, which is what a crash or a closed tab does. The recorder is opened again and must offer the take.
// NOT tested: a real camera or microphone, a real crash of the browser process, a take longer than a few seconds.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('recorder-recovery');
const openRecorder = async (s) => { await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600); await s.frame.locator('[data-editor-record="camera"]').click(); await s.page.waitForTimeout(2500); };
(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    let s = await L.openStudio(b, { view, draft: L.baseDraft({ video: null, sourceVideo: null }) });
    await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
    await openRecorder(s);
    check(tag + 'nothing to recover before any recording', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
    const countdown = s.frame.locator('[data-countdown-set="0"]'); if (await countdown.count()) await countdown.click();
    await s.frame.locator('[data-action="start"]').click();
    await s.page.waitForTimeout(24000);
    check(tag + 'the take is recording', (await s.frame.locator('[data-action="stop"]').count()) === 1);
    // The crash: the page goes away while the take is running.
    s = await L.reopen(s);
    await openRecorder(s);
    const note = s.frame.locator('[data-recorder-recover]');
    check(tag + 'the recorder says a recording did not finish', (await note.count()) === 1 && /did not finish/.test(await note.innerText()), await note.count() ? await note.innerText() : 'no notice');
    check(tag + 'it offers Recover and Delete for the take', (await s.frame.locator('[data-recover-take]').count()) === 1 && (await s.frame.locator('[data-recover-discard]').count()) === 1);
    check(tag + 'the notice fits the screen', await s.frame.evaluate(() => { const e = document.querySelector('[data-recorder-recover]'); const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }));
    await L.shotCard(s, '[data-recorder-recover]', 'recorder-recovery-offer', view);
    await s.frame.locator('[data-recover-take]').click();
    await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 30000 });
    const rec = await s.frame.evaluate(async () => {
      const v = document.querySelector('.recorded-playback'); if (!v) return { error: 'no playback element' };
      await new Promise((r) => { if (v.readyState >= 1) r(); else v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 8000); });
      return { duration: v.duration, type: (await (await fetch(v.src)).blob()).type, w: v.videoWidth };
    });
    check(tag + 'Recover opens the recovered take for review, playable', !rec.error && rec.w > 0, JSON.stringify(rec));
    check(tag + 'the recovered take is a video of about the recorded length (>= 8 s of the 24 s)', rec.duration >= 8 && rec.duration <= 26, JSON.stringify(rec));
    await L.shotCard(s, '[data-action="use-recording"]', 'recorder-recovery-recovered', view);
    // After recovering, the journal is empty: opening the recorder again offers nothing.
    await s.frame.locator('[data-action="discard"]').click(); await s.frame.locator('[data-action="start"]').waitFor({ timeout: 15000 });
    check(tag + 'once recovered the take is not offered again', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
    s = await L.reopen(s); await openRecorder(s);
    check(tag + 'and it is still not offered after a reload', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
    check(tag + 'no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
    check(tag + 'nothing left the machine', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
