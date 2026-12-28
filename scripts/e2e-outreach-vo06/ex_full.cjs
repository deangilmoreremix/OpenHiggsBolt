// One export with everything the task lists, measured: intro + edited main (trim, cut) + outro, a transition, burned captions, overlays, B-roll window,
// background music, a voiceover clip (synthetic WAV standing in for a Kokoro voiceover), logo/product overlays. Checks durations, A/V sync, audio parts.
const L = require('./lib.cjs'); const A = require('./an.cjs'); const fs = require('fs');
(async () => {
  const b = await L.launch(); const { page, logs } = await L.open(b);
  const r = await page.evaluate(async () => {
    window.__blobs = {}; const H = window.H; const base = 'http://127.0.0.1:3611/media/';
    const lines = [{ startMs: 1500, endMs: 3500, text: 'Hello Acme thanks for watching' }]; // in the main video's own time
    const edit = H.normalizeEdit({
      trimStart: 1, cuts: [[4, 4.5]], transition: 'fade',
      before: { src: base + 'intro.mp4', duration: 3 }, after: { src: base + 'outro.mp4', duration: 2.5 },
      captions: { burn: true, preset: 'classic', position: 'bottom', color: '#FFFFFF', size: 6 },
      audio: { volume: 1, music: { src: '/media/music.wav', volume: 0.5, duration: 14 } },
      output: { format: 'mp4', resolution: '720p', fps: 30 },
      overlays: [H.newOverlay('logo', { start: 0, end: 10, src: base + 'logo.png', left: 80, top: 5, width: 14, height: 14 }), H.newOverlay('image', { start: 3, end: 8, src: base + 'pic.png', left: 55, top: 40, width: 35, height: 35 }), H.newOverlay('text', { start: 3.2, end: 8, text: 'Hello Acme', left: 10, top: 10, width: 50, height: 14 })],
      broll: [H.newBroll('image', { start: 5, end: 7, src: base + 'pic.png', mode: 'pip' })],
    });
    const { project, seconds, aspect } = H.editProject({ main: { src: base + 'src_clap.mp4', duration: 6, width: 1280, height: 720 }, edit, lines });
    // The voiceover: a greeting clip on its own audio track at 5.5 s (how generated voices are placed on the campaign timeline).
    project.tracks.push({ id: 'track-voice', type: 'audio', name: 'Voiceover', muted: false, solo: false, items: [{ id: 'voice', type: 'audio', src: base + 'voice.wav', start: 5.5, end: 7.5, volume: 1 }] });
    const model = H.timelineToComposition(project, { quality: '720p', aspect, fps: 30 });
    const t = performance.now(); const blob = await H.exportModel(model, { container: 'mp4', quality: '720p' }); window.__blobs.x = blob;
    return { ms: Math.round(performance.now() - t), seconds, layers: model.layers.map((l) => l.id + ':' + (l.type || l.kind)), audio: model.audio.map((a) => a.id), transitions: model.transitions.length, from: model.layers.filter((l) => l.kind === 'video').map((l) => [l.id, l.from, l.durationInFrames]) };
  });
  console.log(JSON.stringify(r)); const f = L.OUT + '/full.mp4'; await L.save(page, 'x', f);
  const p = A.probe(f); console.log(JSON.stringify(p));
  console.log('clap@', A.clapAudio(f, 0.25), 'flash@', A.flashVideo(f, 30, 150), '(expected 4.0 = intro 3 + (2.0 - trim 1.0))');
  const band = (t0, t1, hz) => { const x = A.pcm(f, t0, t1 - t0); return +A.tone(x, 16000, hz).toFixed(4); };
  console.log('intro 300Hz in 0.2-2.8s:', band(0.2, 2.8, 300), ' outro 500Hz in 8.0-9.8s:', band(8.0, 9.8, 500), ' music 220Hz in 4.5-5.4s:', band(4.5, 5.4, 220), ' voice 800Hz burst 5.7-6.7:', band(5.8, 6.6, 800), ' 800Hz at 7.0-7.8 (should be ~0):', band(7.0, 7.8, 800));
  const rgb = (t) => A.meanColor(f, t); console.log('intro colour@1s', rgb(1), 'outro colour@9.5s', rgb(9.5));
  const W = 320, H = 180; const fr = (t) => A.frame(f, t, W, H);
  const bb = (t, pred) => { const o = A.bbox(fr(t), W, H, pred); return o && { l: +o.left.toFixed(1), t: +o.top.toFixed(1), r: +o.right.toFixed(1), b: +o.bottom.toFixed(1) }; };
  console.log('logo bbox @3.5s', JSON.stringify(bb(3.5, (R, G, B) => R > 200 && G < 110 && B > 60 && B < 170)));
  console.log('product image (green 33cc66) bbox @6s (overlay 55,40,35x35 -> contain 400x300)', JSON.stringify(bb(6, (R, G, B, x) => x > 45 && G > 170 && R < 90 && B < 140 && B > 60)));
  console.log('b-roll pip (green, left half) @6s: expected left 3 top 3 right 37 bottom 37', JSON.stringify(bb(6, (R, G, B, x) => x < 45 && G > 170 && R < 90 && B < 140 && B > 60)));
  console.log('text overlay white, top band (y<30) @4.5s: expected left 10 top 10', JSON.stringify(bb(4.5, (R, G, B, x, y) => y < 30 && x > 40 && R > 235 && G > 235 && B > 235)));
  console.log('caption white, bottom band (y>60) @4.5s', JSON.stringify(bb(4.5, (R, G, B, x, y) => y > 60 && R > 235 && G > 235 && B > 235)));
  console.log(logs.filter((l) => /error/i.test(l) && !/usage event|ERR_NAME|Failed to load/.test(l)).slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
