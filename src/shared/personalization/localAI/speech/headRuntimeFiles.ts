/**
 * The pinned HeadTTS runtime files, served from this app's own origin (public/vendor/headtts/transformers-4.3.1/) instead of cdn.jsdelivr.net.
 * HeadTTS used to import @huggingface/transformers 4.3.1 from jsdelivr, and that package fetched its ONNX Runtime loader and wasm from jsdelivr too
 * (the same CDN challenge that broke Piper could stop it). The versions are unchanged: transformers 4.3.1 (Apache-2.0) and the onnxruntime-web
 * 1.31.0-dev.20260914-8d85527a0 build (MIT) that transformers 4.3.1 itself pins. The model and voices still come from huggingface.co after consent.
 * Before the worker starts, each file is fetched with the same bounded retry as Piper's runtime (assetFetch.js) and checked: not an HTML page,
 * the exact size, the exact SHA-256. The ONNX wasm is the plain CPU build (14 MB); the 27 MB asyncify build is for WebGPU/JSPI, which HeadTTS does not use.
 */
import { fetchBytesWithRetry, looksLikeRuntime, PIPER_SUBJECT } from './vendor/piper/assetFetch.js'

export const HEAD_RUNTIME_DIR = '/vendor/headtts/transformers-4.3.1/'
export const HEAD_RUNTIME_FILES = [
  { name: 'transformers.min.js', bytes: 586230, sha256: '8d6716d9086f57c30a4bf367dba61b887593573c770c454465e8019b2703e743' },
  { name: 'ort-wasm-simd-threaded.mjs', bytes: 24381, sha256: 'c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f' },
  { name: 'ort-wasm-simd-threaded.wasm', bytes: 14264838, sha256: '06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3' },
] as const
export const HEAD_TRANSFORMERS_FILE = HEAD_RUNTIME_FILES[0].name

const SUBJECT = { ...PIPER_SUBJECT, engine: 'HeadTTS', what: 'runtime file', note: 'The voice model itself is not affected. Nothing was sent to another speech engine.', code: 'HEADTTS_RUNTIME_UNREACHABLE' }

export interface VerifyOptions { files?: readonly { name: string; bytes: number; sha256: string }[]; fetchFn?: (url: string, init?: RequestInit) => Promise<Response>; sleep?: (ms: number) => Promise<void>; sha256?: (b: ArrayBuffer) => Promise<string>; onRetry?: (r: { url: string; attempt: number; error: unknown }) => void }

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('')
}

/** A person-readable error for a file that came back but is not the pinned one. */
export function invalidRuntimeError(url: string, why: string): Error {
  return Object.assign(new Error(`HeadTTS runtime file ${url.split('/').at(-1)} is not the expected file (${why}). Reload the page and try the voice again; if it keeps happening the app files on this site are damaged. Nothing was sent to another speech engine.`), { code: 'HEADTTS_RUNTIME_INVALID', url })
}

const verified = new Map<string, Promise<void>>()

/** Fetch (bounded retry), validate (not HTML, exact size, SHA-256) every runtime file under `base`. Remembered per page once good; a failure is not remembered. */
export function verifyHeadRuntime(base: string, opts: VerifyOptions = {}): Promise<void> {
  const hit = verified.get(base)
  if (hit) return hit
  const hash = opts.sha256 ?? (globalThis.crypto?.subtle ? sha256Hex : undefined)
  const doFetch = opts.fetchFn ?? ((u: string, init?: RequestInit) => fetch(u, init))
  const p = (async () => {
    for (const f of opts.files ?? HEAD_RUNTIME_FILES) {
      const url = `${base}${f.name}`
      let reload = false // after a file failed the check, the browser's stored copy is not trusted again
      await (async () => {
        for (let pass = 0; pass < 2; pass++) {
          const b: ArrayBuffer = await fetchBytesWithRetry(url, { ...opts, subject: SUBJECT, fetchFn: (u: string) => doFetch(u, reload ? { cache: 'reload' } : undefined) })
          const bad = !looksLikeRuntime(url, b) ? 'a web page came back' : b.byteLength !== f.bytes ? `${b.byteLength} bytes, expected ${f.bytes}` : hash && (await hash(b)) !== f.sha256 ? 'checksum does not match' : ''
          if (!bad) return
          if (pass) throw invalidRuntimeError(url, bad)
          reload = true
        }
        throw invalidRuntimeError(url, 'unknown')
      })()
    }
  })()
  verified.set(base, p)
  p.catch(() => verified.delete(base))
  return p
}

/** Test hook. */
export const forgetVerifiedHeadRuntime = () => verified.clear()
