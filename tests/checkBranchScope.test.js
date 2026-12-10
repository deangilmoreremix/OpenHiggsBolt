import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const SCRIPT = path.resolve(__dirname, '../scripts/check-branch-scope.mjs')
let dir
const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } })
const write = (f, s) => { fs.writeFileSync(path.join(dir, f), s); git('add', f) }
const commit = (m) => git('commit', '-q', '-m', m)
const check = () => spawnSync('node', [SCRIPT, '--base', 'main', '--head', 'feature', '--max', '2'], { cwd: dir, encoding: 'utf8' })

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-'))
  git('init', '-q', '-b', 'main')
  for (const f of ['a', 'b', 'c', 'd']) write(f, 'v1\n')
  commit('base')
  git('checkout', '-q', '-b', 'feature')
  write('mine', 'x\n'); commit('feature work')
  git('checkout', '-q', 'main')
  for (const f of ['a', 'b', 'c', 'd']) write(f, 'v2\n')
  commit('other people\'s work on main')
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('check-branch-scope', () => {
  it('passes a branch that is only behind main', () => {
    const r = check()
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/OK: 0 files/)
  })

  it('passes a branch that merged main normally', () => {
    git('checkout', '-q', 'feature'); git('merge', '-q', '--no-edit', 'main')
    expect(check().status).toBe(0)
  })

  it('fails a branch whose "Merge main" kept only its own side', () => {
    git('checkout', '-q', 'feature'); git('merge', '-q', '--no-edit', '-s', 'ours', 'main')
    const r = check()
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/FAIL: 4 files/)
    expect(r.stderr).toMatch(/^a$/m)
  })
})
