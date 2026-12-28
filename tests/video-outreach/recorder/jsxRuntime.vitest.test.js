// @vitest-environment node
// The full-screen recorder (src/features/recorder, .tsx) is written for the automatic JSX runtime: several files use JSX with no React value
// import (RescanDevices.tsx has none, others only `import type React`). The studio is built by apps/video-outreach/vite.config.mjs, which has no
// React plugin and no tsconfig, so esbuild's default classic runtime would emit bare `React.createElement` and the recorder would throw
// "React is not defined" in the real build. This transforms every recorder .tsx with that config's esbuild options and fails on any bare React.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { transformWithEsbuild } from 'vite';
import studioConfig from '../../../apps/video-outreach/vite.config.mjs';

const root = path.resolve(__dirname, '../../../apps/video-outreach/src/features/recorder');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []));
const files = walk(root);

describe('studio build: recorder JSX runtime', () => {
  it('finds the recorder components', () => { expect(files.length).toBeGreaterThan(10); });

  it('uses the automatic JSX runtime for .tsx', () => { expect(studioConfig.esbuild?.jsx).toBe('automatic'); });

  it('has recorder files that rely on it (no React value import)', () => {
    const noImport = files.filter((f) => /<[A-Za-z]/.test(fs.readFileSync(f, 'utf8')) && !/^import\s+React\b|^import\s+\*\s+as\s+React\b/m.test(fs.readFileSync(f, 'utf8')));
    expect(noImport.length).toBeGreaterThan(0);
  });

  it('no recorder .tsx compiles to a bare React.createElement / React.Fragment', async () => {
    const bad = [];
    for (const f of files) {
      const out = await transformWithEsbuild(fs.readFileSync(f, 'utf8'), f, { ...studioConfig.esbuild, target: 'es2022' });
      // A file that imports React as a value may still reference it; what must not happen is a React.* reference with no binding.
      const usesBare = /\bReact\.(createElement|Fragment)\b/.test(out.code);
      const bound = /^\s*import\s+(?:\*\s+as\s+)?React\b/m.test(out.code);
      if (usesBare && !bound) bad.push(path.relative(root, f));
    }
    expect(bad).toEqual([]);
  });
});
