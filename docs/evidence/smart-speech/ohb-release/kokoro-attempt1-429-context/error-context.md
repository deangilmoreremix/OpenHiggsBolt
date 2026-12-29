# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smart-speech-batch-live.spec.ts >> Kokoro: first run asks for the model (button), second run does not and downloads nothing again
- Location: e2e/smart-speech-batch-live.spec.ts:182:5

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByTestId('batch-summary')
Expected pattern: /Finished/
Timeout: 900000ms
Error: element(s) not found

Call log:
  - Expect "toContainText" with timeout 900000ms
  - waiting for getByTestId('batch-summary')

```

```yaml
- heading "Personalization Modal — Design Preview" [level=1]
- paragraph: The modal will open automatically with the sample "Luxury Perfume Commercial" source.
- alert
- dialog "Personalize this demo":
  - banner:
    - text: ✦
    - heading "Personalize this demo" [level=1]
    - paragraph: Turn this demo into a custom version for yourself, your business, or a customer. Personalize the person, branding, products, prompt, offer and CTA.
    - button "Advanced Editing"
    - 'button "Help: what this window can do"': "?"
    - button "Expand to fullscreen": ⛶
    - button "Close personalization modal": ×
  - main:
    - list:
      - listitem:
        - button "Find your business Step 1"
      - listitem:
        - button "Your video Step 2"
      - listitem:
        - button "Personalize Step 3"
      - listitem:
        - button "Preview and approve Step 4"
    - heading "Personalize automatically" [level=2]
    - paragraph: SmartVideo GO AI places your real logo, photos and details on your video — edit anything you see.
    - heading "Your details" [level=3]
    - text: Business name
    - textbox "Business name":
      - /placeholder: Your business name
      - text: Analytical Engines
    - text: Headline
    - textbox "Headline":
      - /placeholder: Analytical Engines
    - text: Tagline (optional)
    - textbox "Tagline (optional)":
      - /placeholder: A short line about what makes your business different
    - paragraph: Optional — leave it empty if you would rather not show one.
    - text: Offer (optional)
    - textbox "Offer (optional)":
      - /placeholder: Leave empty unless you have one
      - text: lantern discount
    - paragraph: Only add an offer you actually provide — we never invent discounts or prices.
    - text: Call to action
    - textbox "Call to action":
      - /placeholder: e.g. Book a free quote
    - text: Phone
    - textbox "Phone":
      - /placeholder: (optional)
    - paragraph: Shown on the branded end card.
    - button "Suggest wording"
    - heading "Brand colors" [level=3]
    - text: Primary
    - button "Primary brand color": "#29D3F2"
    - text: Accent
    - button "Accent brand color": "#28C98B"
    - text: Text
    - button "Text brand color": "#FFFFFF"
    - text: Shade behind text
    - slider "Shade behind text": "0.18"
    - text: Layout (optional) Chosen for you
    - paragraph:
      - text: This decides where your logo, headline and call to action appear on the video. We applied
      - strong: Service Promotion
      - text: for you — Service image with a description and your branding. Nothing is required to continue. Animated designs can be added in the next step.
    - group "Layout":
      - button "Business Introduction"
      - button "Product Showcase"
      - button "Service Promotion" [pressed]
      - button "Special Offer"
      - button "Branded Ending"
    - heading "Voice, language and more (optional)" [level=3]
    - text: Say a name out loud, translate, or make a talking-photo practice clip. Free ones run in your browser. You set each one up in the next step.
    - button "What to personalize · 2 selected"
    - button "Spoken personalization" [expanded]
    - text: Free · local This needs a one-time 93 MB voice model (Kokoro, Apache-2.0), downloaded to this browser only when you press the button.
    - button "Download voice model"
    - text: Script
    - textbox "Script": "Hi {{first_name}}, I made this video for {{business_name}}."
    - text: Lines from their website, in neutral wording (choose a tone in Prepare this video to change it). Pick one to edit; nothing is spoken until you press Preview speech.
    - button "Introduction"
    - button "Offer"
    - button "Closing"
    - button "Full script"
    - combobox "Insert a variable":
      - option "Insert variable…" [selected]
      - option "First Name"
      - option "Last Name"
      - option "Full Name"
      - option "Company"
      - option "Company Name"
      - option "Title"
      - option "Email"
      - option "Location"
      - option "Industry"
      - option "Company Summary"
      - option "Pain Point"
      - option "Product"
      - option "Service"
      - option "Interest"
      - option "Buying Signal"
      - option "Tone"
      - option "Summary"
      - option "Brand Color"
      - option "Accent Color"
      - option "GitHub"
      - option "LinkedIn"
      - option "X / Twitter"
      - option "Website"
      - option "Business Name"
      - option "Business Phone"
      - option "Product / Service"
      - option "Offer"
      - option "CTA Headline"
      - option "Call To Action"
      - option "Brand Description"
      - option "State"
      - option "Country"
      - option "Product Name"
      - option "Service Name"
      - option "Discount"
      - option "Price"
      - option "Booking URL"
      - option "Slogan"
      - option "Opening Message"
      - option "Closing Message"
    - combobox "Voice engine":
      - option "Kokoro voices (free, in your browser)" [selected]
      - option "Piper voices (free, in your browser)"
      - option "Supertonic voices (free, in your browser)"
      - option "HeadTTS timed voices (free, in your browser)"
    - combobox "Voice":
      - option "Heart — US female" [selected]
      - option "Bella — US female"
      - option "Nicole — US female"
      - option "Sarah — US female"
      - option "Sky — US female"
      - option "Michael — US male"
      - option "Fenrir — US male"
      - option "Puck — US male"
      - option "Emma — UK female"
      - option "Isabella — UK female"
      - option "George — UK male"
      - option "Lewis — UK male"
    - text: Speed
    - spinbutton "Speech speed": "1"
    - text: Pause (s)
    - spinbutton "Pause between sentences in seconds": "0.3"
    - text: Volume
    - slider "Voice volume": "1"
    - text: "100% Kokoro voices (free, in your browser): Kokoro 82M, Apache-2.0. Needs a one-time 93 MB download, asked before it starts. Free: nothing is sent to a paid service. Pronunciation (one per line: Name = how to say it)"
    - 'textbox "Pronunciation (one per line: Name = how to say it)"':
      - /placeholder: Nguyen = win
    - button "Save to my dictionary"
    - checkbox "Hear it as written (no dictionary)"
    - text: Hear it as written (no dictionary)
    - button "Preview speech" [disabled]
    - button "Add to video as voiceover" [disabled]
    - paragraph: "What this uses: the free voice you chose (Kokoro, Piper, Supertonic or HeadTTS) runs in your browser, so it costs no credits and starts only when you press Preview speech. Matching the lips to this speech is a separate step below that uses credits on your MuAPI account; its cost is shown first and it only starts when you press Start. Dubbing into another language is its own step below. It uses credits on the same account, shows the provider's estimate first and only starts when you press Start (the local voices are English only, so a dub comes from the provider)."
    - paragraph: "Synthetic voice: the audio is AI generated and sounds like the chosen voice, not the person in your video. Voice cloning is not done by this local voice; the dubbing step below clones the voice in your video through the provider, with your confirmation."
    - button "Dub this video into another language"
    - text: Uses credits Say a different name in the video’s own speech (experimental)
    - paragraph: Transcribe the video, select the words that should change (for example “John” or “ABC Roofing”), and make them variables.
    - combobox "Transcription model":
      - option "Accurate timing (80 MB)" [selected]
      - option "Fast (40 MB)"
      - option "Best timing (250 MB)"
    - button "Transcribe this video (free, in your browser)"
    - button "Batch spoken lines" [expanded]
    - text: Free local Line for each contact
    - textbox "Line for each contact": "Hi {{first_name}}, {{business_name}} gets the {{offer}}."
    - button "Introduction · 2 of 2"
    - button "Offer · 2 of 2"
    - combobox "Voice engine":
      - option "Kokoro voices (free, in your browser)" [selected]
      - option "Piper voices (free, in your browser)"
      - option "Supertonic voices (free, in your browser)"
      - option "HeadTTS timed voices (free, in your browser)"
    - combobox "Voice":
      - option "Heart — US female"
      - option "Bella — US female"
      - option "Nicole — US female"
      - option "Sarah — US female"
      - option "Sky — US female"
      - option "Michael — US male" [selected]
      - option "Fenrir — US male"
      - option "Puck — US male"
      - option "Emma — UK female"
      - option "Isabella — UK female"
      - option "George — UK male"
      - option "Lewis — UK male"
    - text: "2 saved clients Kokoro voices (free, in your browser): Kokoro 82M, Apache-2.0. Downloaded to this browser. Free: nothing is sent to a paid service."
    - button "Speak for 2 contacts"
    - alert: "Error (429) occurred while trying to load file: \"https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/tokenizer_config.json\"."
    - paragraph: Free, in your browser, one contact at a time so memory stays low. Nothing continues after you close the page; reopen it to resume. The voice is synthetic. Every contact hears a line filled with their own details; a voice that fails is reported, never swapped for another engine.
    - text: Captions (optional) Free · no credits
    - paragraph: Add animated captions to your video now. They are made on this device from the video's speech, or from your own subtitles, and you can keep editing them in the next step.
    - text: Captions
    - button "Open Caption Studio"
    - button "Import .srt / .vtt"
    - text: Free, on this device. Transcribe, edit, restyle and recolour in one window.
    - heading "What will be placed on your video" [level=3]
    - paragraph: Based on the Service Promotion layout — the preview updates as you edit.
    - text: Logo Add an image Service image Add an image Headline Nothing to show Tagline Nothing to show
    - paragraph: No logo yet — add one in Advanced Editing, or the layout works without it.
    - paragraph: No product or service photos yet — add them in Advanced Editing to use those layouts fully.
    - checkbox "Show a branded ending card" [checked]
    - text: Show a branded ending card
    - button "Preview my video"
    - button "Back"
    - text: SmartVideo GO AI applies a layout for you — change it any time or just continue.
    - button "Continue"
```

# Test source

```ts
  38  | const vol = (file: string) => {
  39  |   const out = String(spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)
  40  |   return { mean: Number(/mean_volume: (-?[\d.]+) dB/.exec(out)?.[1]), max: Number(/max_volume: (-?[\d.]+) dB/.exec(out)?.[1]) }
  41  | }
  42  | 
  43  | async function openBatch(): Promise<{ page: Page; dialogs: string[]; posts: { task?: string; voice?: string; language?: string; text?: string }[]; reqs: string[]; allUrls: string[] }> {
  44  |   const page = await ctx.newPage(); page.setDefaultTimeout(240000)
  45  |   const dialogs: string[] = []; const reqs: string[] = []; const allUrls: string[] = []; const posts: { task?: string; voice?: string; language?: string; text?: string }[] = []
  46  |   page.on('dialog', async (d) => { dialogs.push(d.message().slice(0, 200)); await d.accept() })
  47  |   page.on('request', (r) => {
  48  |     const u = r.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return
  49  |     allUrls.push(u)
  50  |     const url = new URL(u); hostsAll.set(url.host, (hostsAll.get(url.host) || 0) + 1)
  51  |     if (/^(127\.0\.0\.1|localhost)/.test(url.host)) { if (url.pathname.startsWith('/api/')) apiCalls.push(url.pathname) } else reqs.push(url.host + url.pathname)
  52  |   })
  53  |   await page.exposeFunction('__ssPost', (m: string) => { try { posts.push(JSON.parse(m)) } catch { /* ignore */ } })
  54  |   await page.addInitScript(() => {
  55  |     const orig = Worker.prototype.postMessage
  56  |     Worker.prototype.postMessage = function (msg: unknown, ...rest: never[]) {
  57  |       try {
  58  |         const m = msg as { task?: string; input?: { voice?: string; language?: string; text?: string }; voice?: string; text?: string; input_?: unknown; data?: { input?: string; voice?: string; language?: string } }
  59  |         const i = m?.input && typeof m.input === 'object' ? m.input : m?.data && typeof m.data === 'object' ? { voice: m.data.voice, language: m.data.language, text: (m.data as { input?: string | string[] }).input as never } : null
  60  |         if (i && (i.voice || i.text)) (window as unknown as { __ssPost: (s: string) => void }).__ssPost(JSON.stringify({ task: m.task, voice: i.voice, language: i.language, text: Array.isArray(i.text) ? (i.text as string[]).join(' ') : i.text }))
  61  |       } catch { /* ignore */ }
  62  |       return (orig as (...a: unknown[]) => void).call(this, msg, ...rest)
  63  |     } as never
  64  |   })
  65  |   await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  66  |   await page.waitForTimeout(8000)
  67  |   await page.locator('button', { hasText: 'USE' }).nth(1).click(); await page.waitForTimeout(1500)
  68  |   await page.locator('button', { hasText: 'CONTINUE' }).first().click(); await page.waitForTimeout(3000)
  69  |   await page.locator('button', { hasText: /continue/i }).first().click(); await page.waitForTimeout(3000)
  70  |   await expect(page.getByTestId('batch-panel')).toBeVisible()
  71  |   return { page, dialogs, posts, reqs, allUrls }
  72  | }
  73  | 
  74  | async function configure(page: Page, r: Run) {
  75  |   await page.getByTestId('batch-provider').selectOption(r.engine)
  76  |   if (await page.getByTestId('batch-language').count()) await page.getByTestId('batch-language').selectOption(r.language)
  77  |   await page.getByTestId('batch-voice').selectOption(r.voice)
  78  |   await page.getByTestId('batch-script').fill(r.script)
  79  | }
  80  | 
  81  | async function saveWavs(page: Page, tag: string) {
  82  |   const saves = page.getByTestId('batch-save'); const files: Record<string, string> = {}
  83  |   for (let i = 0; i < await saves.count(); i++) {
  84  |     const [dl] = await Promise.all([page.waitForEvent('download'), saves.nth(i).click()])
  85  |     const who = /Analytical/.test(dl.suggestedFilename()) ? 'ada' : 'grace'
  86  |     const f = path.join(OUT, `${tag}-${who}__${/__fr/.test(tag) ? 'fr' : 'en'}.wav`)
  87  |     await dl.saveAs(f); files[who] = f
  88  |   }
  89  |   return files
  90  | }
  91  | 
  92  | test.describe.configure({ mode: 'serial' })
  93  | test.skip(!LIVE, 'live model run: set SMART_SPEECH_LIVE=1')
  94  | 
  95  | test.beforeAll(async () => {
  96  |   fs.mkdirSync(OUT, { recursive: true })
  97  |   const px = process.env.HTTPS_PROXY
  98  |   ctx = await chromium.launchPersistentContext(PROFILE, {
  99  |     executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'], ignoreHTTPSErrors: true, viewport: { width: 1280, height: 1000 },
  100 |     proxy: px ? { server: px, bypass: '127.0.0.1,localhost' } : undefined,
  101 |   })
  102 |   await ctx.addCookies([{ name: '__clerk_db_jwt', value: 'dev_dummy', url: BASE }, { name: '__client_uat', value: '0', url: BASE }])
  103 |   await ctx.route('**/clerk.example.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
  104 |   await ctx.addInitScript(([a, g]) => {
  105 |     localStorage.setItem('personalization.selectedFeatures.v1', JSON.stringify({ 'demo-roofing-1': ['spoken-variables', 'batch-queue'] }))
  106 |     localStorage.setItem('smartvideo_clients', JSON.stringify({ c1: { ...a, industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-01T00:00:00Z' }, c2: { ...g, industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-02T00:00:00Z' } }))
  107 |   }, [ADA, GRACE])
  108 | })
  109 | 
  110 | test.afterAll(async () => {
  111 |   // runs can be split across invocations (one engine at a time): merge into the file the earlier ones wrote
  112 |   const file = path.join(OUT, 'results.json')
  113 |   const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { hosts: {}, apiCalls: [] }
  114 |   const hosts: Record<string, number> = { ...prev.hosts }
  115 |   for (const [h, n] of hostsAll) hosts[h] = (hosts[h] || 0) + n
  116 |   fs.writeFileSync(file, JSON.stringify({ ...prev, ...evidence, hosts, apiCalls: [...new Set([...(prev.apiCalls || []), ...apiCalls])] }, null, 2))
  117 |   await ctx?.close()
  118 | })
  119 | 
  120 | /** One full batch (both recipients) through the batch panel. `first`: the model is not in the profile yet, so a download is asked. */
  121 | async function batch(r: Run, opts: { cancelDuringDownload?: boolean; save?: boolean } = {}) {
  122 |   const { page, dialogs, posts, reqs, allUrls } = await openBatch()
  123 |   await configure(page, r)
  124 |   const card = await page.getByTestId('batch-engine-card').innerText()
  125 |   const downloadButton = await page.getByTestId('batch-download').count()
  126 |   const result: Record<string, unknown> = { label: r.label, engine: r.engine, language: r.language, voice: r.voice, card, downloadButtonShown: downloadButton > 0 }
  127 |   if (downloadButton) { await page.getByTestId('batch-download').click(); await expect(page.getByTestId('batch-download')).toHaveCount(0, { timeout: 600000 }) }
  128 |   await page.getByTestId('batch-start').click()
  129 |   if (opts.cancelDuringDownload) {
  130 |     await expect(page.getByTestId('batch-jobs')).toContainText(/Downloading/, { timeout: 120000 })
  131 |     await page.getByTestId('batch-cancel').click()
  132 |     await expect(page.getByTestId('batch-summary')).toContainText(/Cancelled/)
  133 |     result.cancelled = { summary: await page.getByTestId('batch-summary').innerText(), saveButtons: await page.getByTestId('batch-save').count(), statuses: await page.getByTestId('batch-job').evaluateAll((e) => e.map((x) => x.getAttribute('data-status'))), downloadedFlag: await page.evaluate(() => localStorage.getItem('smartSpeech.headOk')) }
  134 |     expect((result.cancelled as { saveButtons: number }).saveButtons).toBe(0)
  135 |     expect((result.cancelled as { statuses: string[] }).statuses.every((s) => s !== 'done')).toBe(true)
  136 |     await page.getByTestId('batch-retry').click()
  137 |   }
> 138 |   await expect(page.getByTestId('batch-summary')).toContainText(/Finished/, { timeout: 900000 })
      |                                                   ^ Error: expect(locator).toContainText(expected) failed
  139 |   if (!/2 of 2 done/.test(await page.getByTestId('batch-summary').innerText())) throw new Error('batch failed: ' + (await page.getByTestId('batch-jobs').innerText()).replace(/\n+/g, ' | '))
  140 |   const jobs = await page.getByTestId('batch-job').evaluateAll((els) => els.map((e) => e.textContent || ''))
  141 |   result.jobs = jobs; result.dialogs = dialogs
  142 |   result.requestedTexts = posts.filter((p) => p.text).map((p) => p.text)
  143 |   result.workerCalls = posts.filter((p) => p.voice).map((p) => ({ task: p.task, voice: p.voice, language: p.language }))
  144 |   const hf = reqs.filter((u) => /^(huggingface\.co|[^/]*\.hf\.co)\//.test(u)); result.modelRequests = hf.length; result.onnxRequests = hf.filter((u) => /^huggingface\.co\/.*\.onnx(\?|$)/.test(u)).length; // a model file is always asked for at huggingface.co first, then redirected to the CDN
  145 |   result.huggingFaceRequests = hf
  146 |   result.piperRuntimeRequests = allUrls.filter((u) => /piper_phonemize|piper-wasm/.test(u)).map((u) => u.split('/').at(-1))
  147 |   result.hostsThisPage = [...new Set(reqs.map((u) => u.split('/')[0]))]
  148 |   // The paid-request check runs HERE, on the requests this page made while it generated the speech (same test, same page): it fails on an
  149 |   // empty capture, on any paid speech endpoint, and on any host outside the free allow-list.
  150 |   const verdict = assertNoPaidRequests(allUrls)
  151 |   result.requestCheck = { captured: verdict.total, hosts: verdict.hosts, paid: verdict.paid, unknownHosts: verdict.unknownHosts }
  152 |   expect(verdict.total, 'requests captured during generation').toBeGreaterThan(0)
  153 |   const adaJob = jobs.find((j) => /Analytical/.test(j)) || ''; const graceJob = jobs.find((j) => /Compiler/.test(j)) || ''
  154 |   expect(adaJob).not.toMatch(LEAK.ada); expect(graceJob).not.toMatch(LEAK.grace)
  155 |   expect(adaJob).toMatch(/Ada/); expect(graceJob).toMatch(/Grace/)
  156 |   for (const p of posts.filter((x) => x.text)) { const t = p.text!; if (/Ada|Analytical|lantern/i.test(t)) expect(t).not.toMatch(LEAK.ada); if (/Grace|Compiler|walnut/i.test(t)) expect(t).not.toMatch(LEAK.grace) }
  157 |   if (r.engine !== 'kokoro') expect((posts.filter((p) => p.voice).every((p) => p.voice === r.voice))).toBe(true)
  158 |   if (r.engine === 'supertonic') expect(posts.filter((p) => p.language).every((p) => p.language === r.language)).toBe(true)
  159 |   await page.getByTestId('batch-jobs').scrollIntoViewIfNeeded()
  160 |   if (opts.save !== false) {
  161 |     const tag = `${r.label}`
  162 |     const files = await saveWavs(page, tag); result.wavs = {}
  163 |     for (const [who, f] of Object.entries(files)) { const p = probe(f); (result.wavs as Record<string, unknown>)[who] = { file: path.basename(f), codec: p.codec, sampleRate: p.sampleRate, channels: p.channels, durationSec: p.durationSec, ...vol(f) }; expect(vol(f).max).toBeGreaterThan(-30) }
  164 |     fs.writeFileSync(path.join(OUT, `${tag}-samples.json`), JSON.stringify(Object.fromEntries(Object.entries(r.expected)), null, 2))
  165 |     await page.screenshot({ path: path.join(OUT, `${tag}.png`), timeout: 120000 }).catch(() => undefined)
  166 |   }
  167 |   evidence[r.label + (opts.save === false ? '-reuse' : '')] = result
  168 |   await page.close()
  169 |   return result
  170 | }
  171 | 
  172 | const exp = (en: boolean) => (en
  173 |   ? { 'ada__en': 'Hi Ada, Analytical Engines gets the lantern discount.', 'grace__en': 'Hi Grace, Compiler Works gets the walnut discount.' }
  174 |   : { 'ada__fr': 'Bonjour Ada, Analytical Engines reçoit la lantern discount.', 'grace__fr': 'Bonjour Grace, Compiler Works reçoit la walnut discount.' })
  175 | 
  176 | const KOKORO: Run = { engine: 'kokoro', language: 'en', voice: 'am_michael', script: EN, expected: exp(true), label: 'kokoro' }
  177 | const SUPER: Run = { engine: 'supertonic', language: 'en', voice: 'F1', script: EN, expected: exp(true), label: 'supertonic' }
  178 | const SUPER_FR: Run = { engine: 'supertonic', language: 'fr', voice: 'F2', script: FR, expected: exp(false), label: 'supertonic__fr' }
  179 | const PIPER: Run = { engine: 'piper', language: 'en', voice: 'en_US-ryan-medium', script: EN, expected: exp(true), label: 'piper' }
  180 | const HEAD: Run = { engine: 'headtts', language: 'en', voice: 'am_adam', script: EN, expected: exp(true), label: 'headtts' }
  181 | 
  182 | test('Kokoro: first run asks for the model (button), second run does not and downloads nothing again', async () => {
  183 |   const a = await batch(KOKORO); expect(a.downloadButtonShown).toBe(true)
  184 |   const b = await batch(KOKORO, { save: false }); expect(b.downloadButtonShown).toBe(false); expect(b.dialogs).toEqual([]); expect(b.modelRequests).toBe(0)
  185 | })
  186 | 
  187 | test('Supertonic English: the 398 MB download is asked once', async () => {
  188 |   const a = await batch(SUPER)
  189 |   if (WARM) { expect(a.dialogs).toEqual([]); expect(a.onnxRequests).toBe(0) } else { expect((a.dialogs as string[]).length).toBe(1); expect((a.dialogs as string[])[0]).toMatch(/398 MB/) }
  190 | })
  191 | 
  192 | test('Supertonic French, F2: same cached model, no question, no model file fetched again (only the small F2 voice style)', async () => {
  193 |   const b = await batch(SUPER_FR); expect(b.dialogs).toEqual([]); expect(b.onnxRequests).toBe(0)
  194 |   expect((b.huggingFaceRequests as string[]).every((u) => /voice_styles/.test(u))).toBe(true)
  195 | })
  196 | 
  197 | test('Piper: one run asks once, the next run is cached', async () => {
  198 |   const a = await batch(PIPER); expect((a.dialogs as string[]).length).toBe(1)
  199 |   const b = await batch(PIPER, { save: false }); expect(b.dialogs).toEqual([]); expect(b.modelRequests).toBe(0)
  200 |   // the phonemiser runtime is the app's own copy: never a jsdelivr request, and once it is kept (browser cache / OPFS) the next run asks for nothing
  201 |   for (const r of [a, b]) expect((r.piperRuntimeRequests as string[]).filter((u) => /piper-wasm/.test(u))).toEqual([])
  202 |   expect(b.piperRuntimeRequests).toEqual([])
  203 | })
  204 | 
  205 | test('HeadTTS: cancel during the download leaves no downloaded flag, Retry completes, the next run is cached', async () => {
  206 |   const a = await batch(HEAD, { cancelDuringDownload: true }); expect((a.dialogs as string[]).length).toBe(1)
  207 |   expect((a.cancelled as { downloadedFlag: string | null }).downloadedFlag).toBeNull()
  208 |   const b = await batch(HEAD, { save: false }); expect(b.dialogs).toEqual([]); expect(b.onnxRequests).toBe(0) // only the small voice file is fetched again
  209 | })
  210 | 
  211 | test('only free hosts were contacted and no paid route was hit (accumulated over the runs of this invocation)', () => {
  212 |   // Per-run checks are asserted inside batch(), in the same test as the generation. This one covers the whole invocation and fails when no run captured anything.
  213 |   const urls = [...hostsAll.keys()].map((h) => `https://${h}/`)
  214 |   expect(urls.length, 'hosts captured by the generation runs in this invocation').toBeGreaterThan(0)
  215 |   assertNoPaidRequests([...urls, ...apiCalls.map((p) => `http://127.0.0.1${p}`)])
  216 |   expect(apiCalls.filter((p) => PAID_ROUTE.test(p))).toEqual([])
  217 | })
  218 | 
  219 | test('negative control: a request to a paid speech host made on the page is captured and flagged by the same checker', async () => {
  220 |   const page = await ctx.newPage(); const urls: string[] = []
  221 |   page.on('request', (r) => urls.push(r.url()))
  222 |   await ctx.route('https://api.elevenlabs.io/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })) // never reaches the network
  223 |   await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  224 |   // the app's own CSP may refuse a fetch before it is sent, so the control is a real navigation (always a captured request); the route answers it, nothing leaves the machine
  225 |   await page.goto('https://api.elevenlabs.io/v1/text-to-speech/test', { waitUntil: 'domcontentloaded', timeout: 60000 })
  226 |   expect(checkRequests(urls).ok).toBe(false)
  227 |   expect(checkRequests(urls).paid.join(' ')).toMatch(/elevenlabs/)
  228 |   expect(() => assertNoPaidRequests(urls)).toThrow(/Paid speech request/)
  229 |   evidence.negativeControl = { captured: urls.length, flagged: checkRequests(urls).paid }
  230 |   await ctx.unroute('https://api.elevenlabs.io/**'); await page.close()
  231 | })
  232 | 
```