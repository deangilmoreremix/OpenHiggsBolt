import { chromium } from 'playwright'
import fs from 'node:fs'
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const p = await b.newPage({ viewport: { width: 960, height: 540 } })
p.on('pageerror', (e) => console.log('pageerror', e.message))
await p.goto(`http://localhost:${process.env.PORT}/hb/libprev.html`, { waitUntil: 'networkidle', timeout: 120000 })
await p.waitForFunction(() => window.__ready === true)
const r = await p.evaluate(() => window.__ids())
fs.writeFileSync(process.argv[2], JSON.stringify(r)); console.log(r.mg.length, r.hf.length, r.rui.length, r.tpl.length)
await b.close()
