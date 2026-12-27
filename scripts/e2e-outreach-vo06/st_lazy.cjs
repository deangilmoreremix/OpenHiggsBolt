const S = require('./studio-lib.cjs');
(async () => {
  const b = await S.launch(); const s = await S.open(b); const f = s.frame();
  const heavy = /ffmpeg-core|rnnoise\.wasm|mediapipe|selfie|segmenter|kokoro|\.onnx|ort-wasm|whisper|tasks-vision|vision_wasm|\.tflite|smollm|transformers/i;
  const list = () => [...new Set(s.state.requests)];
  const show = (label) => { const all = list(); console.log(label, '| requests:', all.length, '| heavy:', JSON.stringify(all.filter((x) => heavy.test(x)))); };
  show('studio open (Record step, video present)');
  console.log('step text:', (await f.locator('body').innerText()).slice(0, 160).replace(/\n/g, ' | '));
  console.log('tools visible?', await f.locator('[data-outreach-tools]').count(), 'edit apply?', await f.locator('[data-edit-apply]').count());
  // look at the scripts loaded
  console.log('js chunks loaded at open:', list().filter((x) => /\.js$/.test(x)).length, 'wasm at open:', JSON.stringify(list().filter((x) => /wasm/.test(x))));
  console.log('page errors:', JSON.stringify(s.state.errors.slice(0, 3)));
  await b.close();
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
