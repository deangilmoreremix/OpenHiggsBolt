#!/usr/bin/env node
/**
 * PM-18 verification (OpenHiggsBolt) of what pm18-run.mjs produced, from the ZIP(s) the HOST exported from its store (bulkZipExport.exportBatch):
 *   unzip -t, SHA-256 of every extracted MP4 against manifest.json, distinct hashes, ffprobe (codec, size, duration) of every MP4, a FULL decode
 *   (`ffmpeg -xerror -f null -`) of every MP4, comparison with the files the dialog's delivery put in the sink, per-render statistics from the
 *   host event log, memory summary from the driver's samples, and contact-sheet frames to look at.
 *   node pm18-verify.mjs --out /tmp/pm18-ohb/out --evidence <dir>
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { join } from 'node:path'
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const OUT = arg('out', '/tmp/pm18-ohb/out'), EVID = arg('evidence', '/tmp/pm18-ohb/evidence'), PAR = Number(arg('parallel', '2'))
const here = import.meta.dirname
const run = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 27, ...o })
const runAsync = (cmd, args) => new Promise((res) => { const p = spawn(cmd, args); let out = '', err = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { err += d }); p.on('close', (code) => res({ status: code, stdout: out, stderr: err })) })
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const driver = JSON.parse(readFileSync(join(OUT, 'pm18-driver-report.json'), 'utf8'))
const ex = join(OUT, 'extract'); rmSync(ex, { recursive: true, force: true }); mkdirSync(ex, { recursive: true })
const frames = join(OUT, 'frames'); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true })
mkdirSync(EVID, { recursive: true })

// ---- 1. archives: unzip -t, extract, manifest/report files ----
const zips = readdirSync(join(OUT, 'zip')).filter((f) => f.endsWith('.zip')).sort()
const archives = []
for (const z of zips) {
  const p = join(OUT, 'zip', z)
  const t = run('unzip', ['-t', p])
  const d = join(ex, z.replace(/\.zip$/, '')); mkdirSync(d, { recursive: true })
  run('unzip', ['-q', '-o', p, '-d', d])
  const names = readdirSync(d)
  archives.push({ name: z, bytes: statSync(p).size, sha256: sha(p), unzipTestPass: t.status === 0 && /No errors detected/.test(t.stdout), unzipTestTail: t.stdout.trim().split('\n').pop(), dir: d, entries: names.length, mp4s: names.filter((n) => n.endsWith('.mp4')).length, hasManifest: names.includes('manifest.json'), hasErrorReport: names.includes('error-report.csv'), hasUsageReport: names.includes('usage-report.json') })
}
const manifestOf = (a) => JSON.parse(readFileSync(join(a.dir, 'manifest.json'), 'utf8'))
const manifests = archives.map(manifestOf)
const manifestSame = manifests.every((m) => JSON.stringify(m) === JSON.stringify(manifests[0]))
const manifest = manifests[0]
const usage = JSON.parse(readFileSync(join(archives[0].dir, 'usage-report.json'), 'utf8'))
const errorCsv = readFileSync(join(archives[0].dir, 'error-report.csv'), 'utf8')
copyFileSync(join(archives[0].dir, 'manifest.json'), join(EVID, 'manifest.json'))
copyFileSync(join(archives[0].dir, 'usage-report.json'), join(EVID, 'usage-report.json'))
copyFileSync(join(archives[0].dir, 'error-report.csv'), join(EVID, 'error-report.csv'))

// ---- 2. every MP4: sha vs manifest, ffprobe, full decode ----
const entries = manifest.files.map((f) => ({ ...f, path: join(archives.find((a) => a.name === f.archive)?.dir ?? '', f.file) }))
const sinkDir = join(OUT, 'sink')
const sinkFiles = new Map(readdirSync(sinkDir).filter((n) => /-row\d+-16x9\.mp4$/.test(n)).map((n) => [Number(/-row(\d+)-16x9\.mp4$/.exec(n)[1]), join(sinkDir, n)]))
const results = new Array(entries.length)
let next = 0
async function worker() {
  for (;;) {
    const i = next++; if (i >= entries.length) return
    const e = entries[i]
    const probe = JSON.parse((await runAsync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,format_name:stream=codec_type,codec_name,profile,width,height,r_frame_rate,nb_frames,sample_rate,channels', '-of', 'json', e.path])).stdout || '{}')
    const dec = await runAsync('ffmpeg', ['-v', 'error', '-xerror', '-i', e.path, '-f', 'null', '-'])
    const v = probe.streams?.find((s) => s.codec_type === 'video'), a = probe.streams?.find((s) => s.codec_type === 'audio')
    const fileSha = sha(e.path)
    const sinkP = sinkFiles.get(e.row)
    results[i] = {
      row: e.row, file: e.file, archive: e.archive, bytes: statSync(e.path).size, sha256: fileSha, manifestSha256: e.sha256, shaMatchesManifest: fileSha === e.sha256, bytesMatchManifest: statSync(e.path).size === e.bytes,
      video: v && { codec: v.codec_name, profile: v.profile, w: v.width, h: v.height, fps: v.r_frame_rate, frames: Number(v.nb_frames) }, audio: a && { codec: a.codec_name, sampleRate: a.sample_rate, channels: a.channels },
      durationSec: Number(probe.format?.duration), manifestDurationSec: e.durationSec, durationMatchesManifest: Math.abs(Number(probe.format?.duration) - e.durationSec) < 0.05,
      decodeStatus: dec.status, decodeErrors: dec.stderr.trim() === '' ? 0 : dec.stderr.trim().split('\n').length, decodeStderr: dec.stderr.trim().slice(0, 200),
      deliveredSinkSha256: sinkP ? sha(sinkP) : null, equalsDeliveredByDialog: sinkP ? sha(sinkP) === fileSha : false,
      business: e.brand?.businessName ?? null,
    }
    if ((i + 1) % 10 === 0) console.log('verified', i + 1, '/', entries.length)
  }
}
await Promise.all(Array.from({ length: PAR }, worker))
const rowsOk = results.filter((r) => r.shaMatchesManifest && r.bytesMatchManifest && r.video?.codec === 'h264' && r.audio?.codec === 'aac' && r.durationSec > 4 && r.decodeStatus === 0 && r.decodeErrors === 0)

// ---- 3. render statistics from the host event log ----
const ev = JSON.parse(readFileSync(join(OUT, 'render-events.json'), 'utf8'))
const ends = ev.filter((e) => e.kind === 'render-end')
const okEnds = ends.filter((e) => e.ok), badEnds = ends.filter((e) => !e.ok)
const msOk = okEnds.map((e) => e.ms)
const perLabel = {}
for (const e of ev) { const k = e.label; perLabel[k] ??= { starts: 0, okRenders: 0, failedRenders: 0, cacheHits: 0 }; if (e.kind === 'render-start') perLabel[k].starts++; if (e.kind === 'render-end') e.ok ? perLabel[k].okRenders++ : perLabel[k].failedRenders++; if (e.kind === 'cache-hit') perLabel[k].cacheHits++ }
const labels = Object.keys(perLabel)
const stats = {
  renderStarts: ev.filter((e) => e.kind === 'render-start').length, completedRenders: okEnds.length, nonSuccessfulRenderEnds: badEnds.map((e) => ({ label: e.label, ms: e.ms, error: (e.error ?? '').slice(0, 120) })),
  cacheHits: ev.filter((e) => e.kind === 'cache-hit').length,
  perRenderMs: msOk.length ? { n: msOk.length, min: Math.min(...msOk), median: pct(msOk, 0.5), p90: pct(msOk, 0.9), max: Math.max(...msOk), mean: Math.round(msOk.reduce((a, b) => a + b, 0) / msOk.length), first10Mean: Math.round(msOk.slice(0, 10).reduce((a, b) => a + b, 0) / Math.min(10, msOk.length)), last10Mean: Math.round(msOk.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, msOk.length)) } : null,
  businessesWithExactlyOneSuccessfulRender: labels.filter((k) => perLabel[k].okRenders === 1).length, businessesWithMoreThanOneSuccessfulRender: labels.filter((k) => perLabel[k].okRenders > 1), businessesWithZeroSuccessfulRender: labels.filter((k) => perLabel[k].okRenders === 0),
  businessesWithMoreThanOneStart: labels.filter((k) => perLabel[k].starts > 1).map((k) => ({ label: k, ...perLabel[k] })),
  businessesServedFromStore: labels.filter((k) => perLabel[k].cacheHits > 0).length,
}
const persistence = driver.steps['persistence-events'] ?? []

// ---- 4. memory summary ----
const S = driver.samples.filter((s) => s.rss)
const mb = (x) => x == null ? null : Math.round(x)
const slope = (xs, ys) => { const n = xs.length; if (n < 3) return null; const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n; let nn = 0, dd = 0; for (let i = 0; i < n; i++) { nn += (xs[i] - mx) * (ys[i] - my); dd += (xs[i] - mx) ** 2 } return dd ? nn / dd : null }
const half = (k, arr) => { const h = Math.floor(arr.length / 2); const f = arr.slice(0, h), l = arr.slice(h); const m = (a) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; return { firstHalfMean: m(f.map(k)), secondHalfMean: m(l.map(k)) } }
const memory = {
  samples: S.length, intervalSec: 60,
  rssMB: { first: S[0]?.rss.totalMB, peak: Math.max(...S.map((s) => s.rss.totalMB)), last: S.at(-1)?.rss.totalMB, ...half((s) => s.rss.totalMB, S), slopeMBPerMin: (() => { const sl = slope(S.map((s) => s.tSec / 60), S.map((s) => s.rss.totalMB)); return sl == null ? null : Math.round(sl * 10) / 10 })() },
  rssByKindAtPeakMB: S.reduce((b, s) => (s.rss.totalMB > (b?.rss.totalMB ?? 0) ? s : b), null)?.rss.byKindMB,
  jsHeapUsedMB: (() => { const H = S.filter((s) => s.host?.heapUsed != null); return H.length ? { first: mb(H[0].host.heapUsed / 1048576), peak: mb(Math.max(...H.map((s) => s.host.heapUsed)) / 1048576), last: mb(H.at(-1).host.heapUsed / 1048576), ...half((s) => s.host.heapUsed / 1048576, H) } : null })(),
  jsHeapTotalMB: (() => { const H = S.filter((s) => s.host?.heapTotal != null); return H.length ? { first: mb(H[0].host.heapTotal / 1048576), peak: mb(Math.max(...H.map((s) => s.host.heapTotal)) / 1048576), last: mb(H.at(-1).host.heapTotal / 1048576) } : null })(),
  indexedDbMB: (() => { const H = S.filter((s) => s.host?.idbUsage != null); return H.length ? { first: mb(H[0].host.idbUsage / 1048576), last: mb(H.at(-1).host.idbUsage / 1048576), peak: mb(Math.max(...H.map((s) => s.host.idbUsage)) / 1048576) } : null })(),
  storageEstimateMB: (() => { const H = S.filter((s) => s.host?.storageUsage != null); return H.length ? { first: mb(H[0].host.storageUsage / 1048576), last: mb(H.at(-1).host.storageUsage / 1048576), quotaMB: mb(H.at(-1).host.storageQuota / 1048576) } : null })(),
  loadAvg1: { min: Math.min(...S.map((s) => s.load1)), max: Math.max(...S.map((s) => s.load1)), mean: Math.round(S.reduce((a, s) => a + s.load1, 0) / S.length * 100) / 100 },
  quotaOrStoreErrors: persistence.filter((e) => e.kind === 'store-error' || e.kind === 'store-unavailable'),
}

// ---- 5. contact sheets ----
const thumb = (e, t, w) => { const out = join(frames, `row${String(e.row).padStart(4, "0")}-t${t}-w${w}.jpg`); if (!existsSync(out)) run('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', e.path, '-frames:v', '1', '-vf', `scale=${w}:-1`, out]); return out }
const sheet = (name, cols, cw, ch, list) => { const r = run('python3', ['-I', join(here, 'pm17-contact-sheet.py'), join(EVID, name), String(cols), String(cw), String(ch), ...list]); console.log(r.stdout.trim(), r.stderr.trim()) }
const byRow = new Map(entries.map((e) => [e.row, e]))
const twenty = Array.from({ length: 20 }, (_, i) => 1 + i * 5) // rows 1, 6, 11, ... 96
sheet('pm18-contact-sheet-20-rows.jpg', 5, 384, 216, twenty.filter((r) => byRow.has(r)).map((r) => `row${r} ${byRow.get(r).brand?.businessName}::${thumb(byRow.get(r), 2.5, 384)}`))
const RANDOM_ROW = 37 // fixed "random" pick (chosen before looking), distinct from the 20-row grid
const trio = [1, RANDOM_ROW, 100, 64].filter((r) => byRow.has(r))
sheet('pm18-first-random-last-rows.jpg', 3, 640, 360, trio.flatMap((r) => [0.6, 2.5, 4.4].map((t) => `row${r} ${byRow.get(r).brand?.businessName} t=${t}s::${thumb(byRow.get(r), t, 640)}`)))

const editedDir = join(OUT, 'mp4', 'edited')
const editedFiles = existsSync(editedDir) ? readdirSync(editedDir).filter((f) => f.endsWith('.mp4')) : []
const edited = []
for (const f of editedFiles) {
  const path = join(editedDir, f); const row = Number(/row(\d+)/.exec(f)[1])
  const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,width,height', '-of', 'json', path]).stdout)
  const dec = run('ffmpeg', ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'])
  edited.push({ file: `edited/${f}`, row, bytes: statSync(path).size, sha256: sha(path), differsFromOriginal: byRow.has(row) ? sha(path) !== byRow.get(row).sha256 : null, video: probe.streams.find((s) => s.codec_type === 'video')?.codec_name, audio: probe.streams.find((s) => s.codec_type === 'audio')?.codec_name, durationSec: Number(probe.format.duration), decodeClean: dec.status === 0 && dec.stderr.trim() === '' })
  const o = byRow.get(row)
  if (o) sheet('pm18-contact-sheet-edited-vs-original.jpg', 2, 640, 360, [2.5, 4.4].flatMap((t) => [`ORIGINAL row${row} ${o.brand?.businessName} t=${t}s::${thumb(o, t, 640)}`, `EDITED row${row} t=${t}s::${thumb({ row: 1000 + row, path }, t, 640)}`]))
}
const summary = {
  edited,
  archives: archives.map(({ dir, ...a }) => a), manifestIdenticalAcrossArchives: manifestSame,
  manifestCounts: manifest.counts, usage, errorReportLines: errorCsv.trim().split('\n').length, errorReportCsv: errorCsv.trim().slice(0, 400),
  mp4InManifest: entries.length, mp4ExtractedAndPlayable: rowsOk.length,
  allShaMatchManifest: results.every((r) => r.shaMatchesManifest), allBytesMatchManifest: results.every((r) => r.bytesMatchManifest), distinctSha256: new Set(results.map((r) => r.sha256)).size,
  allH264: results.every((r) => r.video?.codec === 'h264'), allAac: results.every((r) => r.audio?.codec === 'aac'), allDecodeClean: results.every((r) => r.decodeStatus === 0 && r.decodeErrors === 0),
  sizes: [...new Set(results.map((r) => `${r.video?.w}x${r.video?.h}`))], durationsSec: [...new Set(results.map((r) => r.durationSec))], framesPerFile: [...new Set(results.map((r) => r.video?.frames))],
  totalMp4Bytes: results.reduce((n, r) => n + r.bytes, 0), allDurationsMatchManifest: results.every((r) => r.durationMatchesManifest),
  deliveredByDialogEqualsZip: results.filter((r) => r.equalsDeliveredByDialog).length, deliveredByDialogDiffers: results.filter((r) => !r.equalsDeliveredByDialog).map((r) => r.row),
  renderStats: stats, memory,
}
writeFileSync(join(OUT, 'pm18-verify-report.json'), JSON.stringify({ summary, files: results }, null, 2))
console.log(JSON.stringify(summary, null, 1).slice(0, 6000))
