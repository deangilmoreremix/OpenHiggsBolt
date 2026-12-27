// The per-contact campaign video (what renderContactVideo draws): background image + presenter bubble + the contact's greeting voice (synthetic WAV, standing in for a Kokoro voice).
const L = require('./lib.cjs'); const A = require('./an.cjs');
(async () => {
  const b = await L.launch(); const { page, logs } = await L.open(b);
  const r = await page.evaluate(async () => {
    window.__blobs = {}; const H = window.H; const m = 'https://standin.test/media/';
    const d = H.defaultDraft();
    Object.assign(d, { video: { url: m + 'src_clap.mp4', duration: 6, hasAudio: true }, name: 'Campaign', voice: { ...d.voice, mode: 'stock', stockVoice: 'Wise_Woman', fallbackUrl: m + 'voice.wav', fallbackDuration: 2 }, header: 'Hi', cta: { ...d.cta, enabled: false },
      background: { ...d.background, mode: 'image', image: m + 'pic.png', bubble: { mode: 'fixed', corner: 'bottom-left' } }, contacts: [{ id: 'c1', firstName: 'Ann', company: 'Acme', email: 'a@acme.example' }] });
    const project = H.buildCampaignProject(d, { variants: { c1: { url: m + 'voice.wav', duration: 2, text: 'Hi Ann!', name: 'Ann' } } });
    const model = H.buildViewerModel(project, H.contactProfile(d.contacts[0], {}), { fps: 30, quality: '720p' });
    const t = performance.now(); const blob = await H.exportModel(model, { container: 'mp4', quality: '720p' }); window.__blobs.x = blob;
    return { ms: Math.round(performance.now() - t), layers: model.layers.map((l) => `${l.id}:${l.type || l.kind}:${l.from}+${l.durationInFrames}`), audio: model.audio.map((a) => `${a.id}:${a.from}+${a.durationInFrames}:${a.src.split('/').pop()}`), multiCam: project.multiCam };
  });
  console.log(JSON.stringify(r)); const f = L.OUT + '/campaign.mp4'; await L.save(page, 'x', f);
  console.log(JSON.stringify(A.probe(f))); console.log('clap@', A.clapAudio(f, 0.25), 'flash@', A.flashVideo(f, 30, 150));
  const W = 320, H = 180; const fr = A.frame(f, 4, W, H);
  const bb = (pred) => { const o = A.bbox(fr, W, H, pred); return o && { l: +o.left.toFixed(1), t: +o.top.toFixed(1), r: +o.right.toFixed(1), b: +o.bottom.toFixed(1), px: o.px }; };
  console.log('background image (green 33cc66) @4s', JSON.stringify(bb((R, G, B) => G > 170 && R < 90 && B < 140 && B > 60)));
  console.log('presenter bubble (the recording colour 203060) @4s', JSON.stringify(bb((R, G, B) => Math.abs(R - 32) < 12 && Math.abs(G - 48) < 12 && Math.abs(B - 96) < 14)));
  const x = A.pcm(f, 0.3, 0.8); console.log('voice 800Hz (0.3-1.1s):', A.tone(x, 16000, 800).toFixed(3));
  const px = (t) => { const b = A.frame(f, t, 320, 180); const i = (Math.round(180 * 0.72) * 320 + Math.round(320 * 0.16)) * 3; return [b[i], b[i + 1], b[i + 2]]; };
  const tone1k = (t0) => +A.tone(A.pcm(f, t0, 0.1), 16000, 1000).toFixed(3);
  console.log('bubble centre pixel @1.9s', px(1.9), '@2.0s (white flash expected)', px(2.0), '@2.2s', px(2.2), ' | 1 kHz clap level @1.95-2.05:', tone1k(1.95), ' @3.0-3.1 (silent):', tone1k(3.0));
  console.log(logs.filter((l) => /error/i.test(l) && !/usage event|ERR_NAME|Failed to load/.test(l)).slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
