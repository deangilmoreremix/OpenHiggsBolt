// Usage: node lvcompare.mjs <repo> <report.json>...   compares measured libverify status with src/data/libraryAnimationVerification.json (verified = PASS, weak = WEAK, fail = FAIL)
import fs from 'node:fs'
const [repo, ...reps] = process.argv.slice(2)
const f = JSON.parse(fs.readFileSync(`${repo}/src/data/libraryAnimationVerification.json`, 'utf8'))
const rows = reps.flatMap((r) => JSON.parse(fs.readFileSync(r, 'utf8')).rows)
const fileStatus = (id) => (f.verified.includes(id) ? 'PASS' : f.weak[id] ? 'WEAK' : f.fail[id] ? 'FAIL' : 'absent')
const diff = rows.filter((r) => r.status !== fileStatus(r.id)).map((r) => ({ id: r.id, measured: r.status, strict: r.strictStatus, file: fileStatus(r.id), reason: r.reason, mm: r.times?.map((t) => t.mismatchPx), eff: r.effectiveStatus }))
const c = (s) => rows.filter((r) => r.status === s).length
console.log(JSON.stringify({ measured: rows.length, PASS: c('PASS'), WEAK: c('WEAK'), FAIL: c('FAIL'), strictWeak: rows.filter((r) => r.strictStatus === 'WEAK').length, byKind: Object.fromEntries(['mg', 'rui', 'tpl', 'hf'].map((k) => [k, rows.filter((r) => r.kind === k).length])), differsFromFile: diff }, null, 1))
