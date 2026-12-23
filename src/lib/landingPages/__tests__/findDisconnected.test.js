// The disconnected-code finder (scripts/find-disconnected.mjs) doubles as a guard: these classes of finding must stay empty.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(__dirname, '../../../..');
const run = () => JSON.parse(execFileSync(process.execPath, ['scripts/find-disconnected.mjs', '--json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 20 * 1024 * 1024 }));

describe('find-disconnected', () => {
  const report = run();
  it('reports every section', () => {
    for (const k of ['unusedExports', 'testOnlyExports', 'unimportedFiles', 'unrenderedComponents', 'uncalledHooks', 'deadRoutes', 'missingRoutes', 'unreadConfigKeys', 'inertButtons']) expect(Array.isArray(report[k]), k).toBe(true);
  });
  it('has no API route without a caller, no call to a missing route, no unrendered component, no uncalled hook, no inert button', () => {
    expect(report.deadRoutes).toEqual([]);
    expect(report.missingRoutes).toEqual([]);
    expect(report.unrenderedComponents).toEqual([]);
    expect(report.uncalledHooks).toEqual([]);
    expect(report.inertButtons).toEqual([]);
    expect(report.unimportedFiles).toEqual([]);
  });
  it('knows the version-delete route is called (regression: it had no UI)', () => {
    expect(report.deadRoutes.some((r) => /versions\/\[versionId\]/.test(r.route))).toBe(false);
  });
  it('does not flag a call that is made (sanity check of the matcher)', () => {
    expect(report.unusedExports.some((r) => r.name === 'listPages' || r.name === 'recordPageEvent')).toBe(false);
  });
});
