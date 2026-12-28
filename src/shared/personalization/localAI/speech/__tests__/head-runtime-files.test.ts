import { describe, it, expect, beforeEach, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { copyHeadTransformers, EXPECTED as COPY_EXPECTED } from '../../../../../../scripts/copy-headtts-transformers.mjs'
import { HEAD_RUNTIME_DIR, HEAD_RUNTIME_FILES, verifyHeadRuntime, forgetVerifiedHeadRuntime } from '../headRuntimeFiles'

const root = path.resolve(__dirname, '../../../../../..')
const dir = path.join(root, 'public', HEAD_RUNTIME_DIR)
const BASE = 'http://app.test' + HEAD_RUNTIME_DIR
const sha = (b: Buffer | ArrayBuffer) => crypto.createHash('sha256').update(Buffer.from(b as ArrayBuffer)).digest('hex')
// small stand-ins so the logic runs without 14 MB per test; the real files are checked once below
const fake = (name: string) => new TextEncoder().encode(name.endsWith('.wasm') ? '\0asm-fake' : 'fake ' + name).buffer
const res = (b: ArrayBuffer, status = 200) => ({ ok: status < 300, status, headers: new Headers(), arrayBuffer: async () => b }) as unknown as Response
const noSleep = { sleep: async () => {} }

beforeEach(() => forgetVerifiedHeadRuntime())
// transformers.min.js is not committed: the prebuild/predev script copies it from the exact npm package (a no-op when the right file is already there)
beforeAll(() => { copyHeadTransformers() }, 120000)

describe('pinned HeadTTS runtime files', () => {
  it('the copy script leaves the pinned bundle in place and its expected values are the manifest values', () => {
    expect(fs.existsSync(path.join(dir, 'transformers.min.js'))).toBe(true)
    expect(COPY_EXPECTED).toEqual({ bytes: HEAD_RUNTIME_FILES[0].bytes, sha256: HEAD_RUNTIME_FILES[0].sha256 })
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts
    expect(pkg.prebuild).toMatch(/copy-headtts-transformers/); expect(pkg.predev).toMatch(/copy-headtts-transformers/)
    expect(fs.readFileSync(path.join(root, '.gitignore'), 'utf8')).toMatch(/headtts\/transformers-4\.3\.1\/transformers\.min\.js/)
  })
  it('are the exact files in public/ (size and SHA-256), license texts shipped beside them, no CDN address in the loader code', () => {
    for (const f of HEAD_RUNTIME_FILES) {
      const b = fs.readFileSync(path.join(dir, f.name))
      expect(b.length, f.name).toBe(f.bytes)
      expect(sha(b), f.name).toBe(f.sha256)
    }
    for (const l of ['LICENSE-transformers.js.txt', 'LICENSE-onnxruntime.txt', 'ThirdPartyNotices-onnxruntime.txt']) expect(fs.existsSync(path.join(dir, l)), l).toBe(true)
    const head = fs.readFileSync(path.join(root, 'src/shared/personalization/localAI/speech/headRuntime.ts'), 'utf8')
    expect(head).not.toMatch(/https?:\/\/cdn\./)
    const worker = fs.readFileSync(path.join(root, 'public/vendor/headtts/worker-tts.mjs'), 'utf8')
    expect(worker).toMatch(/wasmPaths = \{ mjs: ortBase/)
    // transformers' own default (a CDN folder for the ONNX files) is replaced after the module loads; its version is the pinned one
    expect(fs.readFileSync(path.join(dir, 'transformers.min.js'), 'utf8')).toContain('EP="4.3.1"')
  })
})

describe('verifyHeadRuntime', () => {
  const good = (urls: string[] = []) => async (u: string) => { urls.push(u); return res(fake(nameOf(u))) }
  const hashes = (async (b: ArrayBuffer) => { const s = new TextDecoder().decode(b); return s }) // a fake hash: the content itself
  const nameOf = (u: string) => u.split('/').at(-1) as string
  const files = HEAD_RUNTIME_FILES.map((f) => { const b = fake(f.name); return { name: f.name, bytes: b.byteLength, sha256: new TextDecoder().decode(b) } })
  const withFake = async (run: () => Promise<void>) => run()
  
  it('fetches only from the app origin and remembers a good result', () => withFake(async () => {
    const urls: string[] = []
    await verifyHeadRuntime(BASE, { files, fetchFn: good(urls), sha256: hashes, ...noSleep })
    await verifyHeadRuntime(BASE, { files, fetchFn: good(urls), sha256: hashes, ...noSleep })
    expect(urls).toHaveLength(files.length)
    expect(urls.every((u) => u.startsWith('http://app.test/vendor/headtts/'))).toBe(true)
    expect(urls.some((u) => /jsdelivr|huggingface|cdn/.test(u))).toBe(false)
  }))
  it('retries a dropped connection, then succeeds', () => withFake(async () => {
    let n = 0
    await verifyHeadRuntime(BASE, { files, fetchFn: async (u) => { if (++n === 1) throw new TypeError('NetworkError'); return res(fake(nameOf(u))) }, sha256: hashes, ...noSleep })
    expect(n).toBe(files.length + 1)
  }))
  it('gives a clear HeadTTS error naming the file after the bounded tries, and a later attempt tries again', () => withFake(async () => {
    let n = 0
    const err = await verifyHeadRuntime(BASE, { files, fetchFn: async () => { n++; throw new TypeError('NetworkError') }, sha256: hashes, ...noSleep }).catch((e) => e)
    expect(err.code).toBe('HEADTTS_RUNTIME_UNREACHABLE'); expect(n).toBe(4)
    expect(err.message).toMatch(/^HeadTTS could not download its runtime file transformers\.min\.js from app\.test after 4 tries/)
    expect(err.message).toMatch(/online/); expect(err.message).toMatch(/Nothing was sent to another speech engine/); expect(err.message).not.toMatch(/Piper/)
    await verifyHeadRuntime(BASE, { files, fetchFn: good(), sha256: hashes, ...noSleep }) // retry works: the failure was not remembered
  }))
  it('refuses an HTML page (a catch-all route answering 200) and a file of the wrong size or checksum, re-fetching once without the browser copy', () => withFake(async () => {
    const html = new TextEncoder().encode('<!doctype html><html>').buffer
    const e1 = await verifyHeadRuntime(BASE, { files, fetchFn: async () => res(html), sha256: hashes, ...noSleep }).catch((e) => e)
    expect(e1.code).toBe('HEADTTS_RUNTIME_INVALID'); expect(e1.message).toMatch(/web page came back/)
    forgetVerifiedHeadRuntime()
    const inits: unknown[] = []
    const e2 = await verifyHeadRuntime(BASE, { files, fetchFn: async (u, init) => { inits.push(init); return res(new TextEncoder().encode('fake ' + nameOf(u) + 'X').buffer) }, sha256: hashes, ...noSleep }).catch((e) => e)
    expect(e2.code).toBe('HEADTTS_RUNTIME_INVALID'); expect(e2.message).toMatch(/bytes, expected/)
    expect(inits).toEqual([undefined, { cache: 'reload' }])
    forgetVerifiedHeadRuntime()
    const e3 = await verifyHeadRuntime(BASE, { files, fetchFn: async (u) => res(fake(nameOf(u))), sha256: async () => 'other', ...noSleep }).catch((e) => e)
    expect(e3.code).toBe('HEADTTS_RUNTIME_INVALID')
  }))
})
