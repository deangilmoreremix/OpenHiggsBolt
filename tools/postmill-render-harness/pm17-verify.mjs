#!/usr/bin/env node
/**
 * PM-17 verification of the MP4 files the Postmill dialog delivered (downloaded by pm17-run.mjs into <out>/mp4/{16x9,9x16,edited}):
 * ffprobe (codecs, size, duration), a FULL decode of every file, SHA-256 (distinct), and contact-sheet frames to look at.
 *   node pm17-verify.mjs --out /tmp/pm17-ohb/out --evidence <dir>
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const OUT = arg('out', '/tmp/pm17-ohb/out'), EVID = arg('evidence', '/tmp/pm17-ohb/evidence')
const here = import.meta.dirname
const NAMES = JSON.parse(readFileSync(join(OUT, 'pm17-driver-report.json'), 'utf8')).steps
const frames = join(OUT, 'frames'); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true })
const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26 })
const files = []
for (const dir of ['16x9', '9x16', 'edited']) { const d = join(OUT, 'mp4', dir); if (existsSync(d)) for (const f of readdirSync(d).sort()) files.push({ dir, name: f, path: join(d, f) }) }
const out = []
for (const f of files) {
  const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,format_name:stream=codec_type,codec_name,profile,width,height,r_frame_rate,nb_frames,sample_rate,channels', '-of', 'json', f.path]).stdout)
  const v = probe.streams.find((s) => s.codec_type === 'video'), a = probe.streams.find((s) => s.codec_type === 'audio')
  const dec = run('ffmpeg', ['-v', 'error', '-i', f.path, '-f', 'null', '-'])
  const decodedFrames = /frame=\s*(\d+)/.exec(run('ffmpeg', ['-i', f.path, '-f', 'null', '-']).stderr.split('\n').filter((l) => /^frame=/.test(l)).pop() || '')?.[1]
  const sha = createHash('sha256').update(readFileSync(f.path)).digest('hex')
  const rec = { file: `${f.dir}/${f.name}`, bytes: Number(probe.format.size), sha256: sha, container: probe.format.format_name, video: v && { codec: v.codec_name, profile: v.profile, w: v.width, h: v.height, fps: v.r_frame_rate, frames: Number(v.nb_frames) }, audio: a && { codec: a.codec_name, sampleRate: a.sample_rate, channels: a.channels }, durationSec: Number(probe.format.duration), decodeErrors: dec.stderr.trim() === '' ? 0 : dec.stderr.trim().split('\n').length, decodeStatus: dec.status, decodedFrames: Number(decodedFrames) }
  out.push(rec)
  for (const [i, t] of [0.6, 2.5, 4.4].entries()) run('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', f.path, '-frames:v', '1', '-vf', 'scale=640:-1', join(frames, `${f.dir}-${f.name.replace('.mp4', '')}-t${i}.jpg`)])
}
const g = out.filter((o) => o.file.startsWith('16x9/'))
const sum = {
  files16x9: g.length, files9x16: out.filter((o) => o.file.startsWith('9x16/')).length, filesEdited: out.filter((o) => o.file.startsWith('edited/')).length,
  distinctSha256Among16x9: new Set(g.map((o) => o.sha256)).size, distinctSha256All: new Set(out.map((o) => o.sha256)).size,
  allH264Aac: out.every((o) => o.video?.codec === 'h264' && o.audio?.codec === 'aac'), allDecodeClean: out.every((o) => o.decodeErrors === 0 && o.decodeStatus === 0),
  durations16x9: [...new Set(g.map((o) => o.durationSec))], sizes: [...new Set(out.map((o) => `${o.video?.w}x${o.video?.h}`))], totalBytes: out.reduce((n, o) => n + o.bytes, 0),
}
writeFileSync(join(OUT, 'pm17-verify-report.json'), JSON.stringify({ summary: sum, files: out }, null, 2))
console.log(JSON.stringify(sum, null, 1))
// contact sheets (the names come from the downloaded file names + the dialog rows recorded in the driver report)
const labelOf = (n) => n.replace('.mp4', '')
const sheet = (name, cols, cw, ch, list) => { const r = run('python3', ['-I', join(here, 'pm17-contact-sheet.py'), join(EVID, name), String(cols), String(cw), String(ch), ...list]); console.log(r.stdout.trim(), r.stderr.trim()) }
const cell = (dir, base, t, label) => `${label}::${join(frames, `${dir}-${base}-t${t}.jpg`)}`
const rowsOf = (dir, lo, hi) => g.filter((o) => o.file.startsWith(dir + '/')).map((o) => labelOf(o.file.split('/')[1])).filter((b) => { const n = Number(/row(\d+)/.exec(b)[1]); return n >= lo && n <= hi })
for (const [name, lo, hi] of [['pm17-contact-sheet-rows-01-05-16x9.jpg', 1, 5], ['pm17-contact-sheet-rows-06-10-16x9.jpg', 6, 10]]) sheet(name, 3, 640, 360, rowsOf('16x9', lo, hi).flatMap((b) => [0, 1, 2].map((t) => cell('16x9', b, t, `${b} t=${[0.6, 2.5, 4.4][t]}s`))))
sheet('pm17-contact-sheet-9x16.jpg', 3, 360, 640, ['row01-9x16', 'row02-9x16'].flatMap((b) => [0, 1, 2].map((t) => cell('9x16', b, t, `${b} t=${[0.6, 2.5, 4.4][t]}s`))))
sheet('pm17-contact-sheet-edited-vs-original.jpg', 2, 640, 360, [
  cell('16x9', 'row05-16x9', 1, 'ORIGINAL row05 t=2.5s'), cell('edited', 'row05-edited-16x9', 1, 'EDITED row05 t=2.5s'),
  cell('16x9', 'row05-16x9', 2, 'ORIGINAL row05 t=4.4s'), cell('edited', 'row05-edited-16x9', 2, 'EDITED row05 t=4.4s'),
])
