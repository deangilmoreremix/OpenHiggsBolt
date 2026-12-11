import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { crc32, makeZip } from '../lib/zip';
import { portableProject, remotionProjectFiles, routeStaticFiles, type FilmRuntime } from '../lib/remotionExport';
import type { ProjectData } from '../types';

/** Reads a zip back through its central directory, inflating and CRC-checking every entry. */
function readZip(zip: Uint8Array): Record<string, string> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.byteLength - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50);
    const method = v.getUint16(at + 10, true);
    const crc = v.getUint32(at + 16, true);
    const packed = v.getUint32(at + 20, true);
    const size = v.getUint32(at + 24, true);
    const nameLen = v.getUint16(at + 28, true);
    const local = v.getUint32(at + 42, true);
    const name = dec.decode(zip.subarray(at + 46, at + 46 + nameLen));
    const localName = v.getUint16(local + 26, true);
    const body = zip.subarray(local + 30 + localName, local + 30 + localName + packed);
    const raw = method === 8 ? new Uint8Array(inflateRawSync(body)) : body;
    expect(raw.length).toBe(size);
    expect(crc32(raw)).toBe(crc);
    out[name] = dec.decode(raw);
    at += 46 + nameLen;
  }
  return out;
}

const film = (): ProjectData => ({
  name: 'Acme launch',
  fps: 30,
  width: 1920,
  height: 1080,
  tracks: [
    { id: 't1', name: 'Shots', clips: [{ id: 'c1', cardId: 'x', start: 0, duration: 90, props: { screens: ['https://cdn.example/a.jpg'], tex: 'motion-studio/textures/live/card1.png' } }] },
    { id: 't2', name: 'SFX', clips: [{ id: 'c2', cardId: 'sfx', start: 10, duration: 20, props: { file: '/motion-studio/sfxlib/impact/hit.mp3', mine: 'blob:http://x/1' } }] },
  ],
  run: { secret: true },
} as unknown as ProjectData);

describe('zip writer', () => {
  it('round-trips stored and deflated entries with their CRC', async () => {
    const entries = [{ path: 'a/b.txt', data: 'hello '.repeat(200) }, { path: 'c.json', data: '{"x":1}' }, { path: 'ünï.txt', data: new Uint8Array([0, 1, 2, 255]) }];
    for (const compress of [true, false]) {
      const files = readZip(await makeZip(entries, { compress }));
      expect(Object.keys(files)).toEqual(['a/b.txt', 'c.json', 'ünï.txt']);
      expect(files['a/b.txt']).toBe('hello '.repeat(200));
      expect(files['c.json']).toBe('{"x":1}');
    }
  });
});

describe('Remotion project download', () => {
  it("makes the app's files absolute on this site, counts browser-only media and drops the run record", () => {
    const { project, localOnly } = portableProject(film(), 'https://go.smartvid.app/');
    const props = project.tracks.flatMap((t) => t.clips.map((c) => c.props));
    expect(props[0]).toMatchObject({ screens: ['https://cdn.example/a.jpg'], tex: 'https://go.smartvid.app/motion-studio/textures/live/card1.png' });
    expect(props[1]).toMatchObject({ file: 'https://go.smartvid.app/motion-studio/sfxlib/impact/hit.mp3', mine: 'blob:http://x/1' });
    expect(localOnly).toBe(1);
    expect((project as unknown as { run?: unknown }).run).toBeUndefined();
  });

  it("routes staticFile('motion-studio/…') through appFile, and leaves other files alone", () => {
    const src = "import React from 'react';\nimport { AbsoluteFill, Img, staticFile } from 'remotion';\nconst a = staticFile('motion-studio/x.png');\n";
    const out = routeStaticFiles('src/apps/motion-director/cards/x.tsx', src);
    expect(out).toContain("import { appFile } from '../../../appFile';");
    expect(out).toContain("import { AbsoluteFill, Img } from 'remotion';");
    expect(out).toContain("appFile('motion-studio/x.png')");
    expect(out).not.toMatch(/\bstaticFile\b/);
    expect(routeStaticFiles('src/a.ts', "import { staticFile } from 'remotion';\nstaticFile('y');")).toBe("import { appFile } from './appFile';\n\nappFile('y');");
    expect(routeStaticFiles('src/a.ts', 'const x = 1;')).toBe('const x = 1;');
  });

  it('holds the film, a Root that registers it, a package.json pinned to the runtime, and the runtime files', () => {
    const runtime: FilmRuntime = { entry: 'src/apps/motion-director/preview/Composition.tsx', files: { 'src/apps/motion-director/preview/Composition.tsx': 'export const MainComposition = () => null;' }, deps: { remotion: '4.0.540', react: '^19.0.0' } };
    const { entries } = remotionProjectFiles(film(), runtime, { origin: 'https://go.smartvid.app', title: 'Acme launch' });
    const files = Object.fromEntries(entries.map((e) => [e.path, String(e.data)]));
    const pkg = JSON.parse(files['acme-launch/package.json']);
    expect(pkg.dependencies).toMatchObject({ remotion: '4.0.540', '@remotion/cli': '4.0.540', react: '^19.0.0' });
    expect(pkg.scripts.render).toBe('remotion render src/index.ts Film out/acme-launch.mp4');
    expect(files['acme-launch/src/Root.tsx']).toContain("from './apps/motion-director/preview/Composition'");
    expect(files['acme-launch/src/index.ts']).toContain('registerRoot(Root)');
    expect(JSON.parse(files['acme-launch/src/film.json']).tracks).toHaveLength(2);
    expect(files['acme-launch/src/appFile.ts']).toContain('"https://go.smartvid.app"');
    expect(files['acme-launch/README.md']).toContain('1 media file you added');
    expect(files['acme-launch/src/apps/motion-director/preview/Composition.tsx']).toContain('MainComposition');
  });

  const RUNTIME = path.resolve('public/motion-studio/sources/runtime.json');
  it.skipIf(!fs.existsSync(RUNTIME))('the published runtime holds every file its code imports, with no path alias left', () => {
    const runtime = JSON.parse(fs.readFileSync(RUNTIME, 'utf8')) as FilmRuntime;
    expect(runtime.files[runtime.entry]).toContain('MainComposition');
    const missing: string[] = [];
    for (const [file, text] of Object.entries(runtime.files)) {
      expect(text, file).not.toMatch(/from\s+['"]@\//);
      for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) {
        if (/\.(png|jpe?g|webp|svg|css|woff2|ttf|otf|mp3|wav|mp4)$/.test(m[1])) continue;
        const base = path.posix.join(path.posix.dirname(file), m[1]);
        if (![base, `${base}.ts`, `${base}.tsx`, `${base}.json`, `${base}/index.ts`, `${base}/index.tsx`].some((c) => c in runtime.files)) missing.push(`${file} → ${m[1]}`);
      }
      for (const m of text.matchAll(/from\s+['"]([^.'"][^'"]*)['"]/g)) {
        const pkg = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0];
        if (!['react', 'react-dom', 'remotion'].includes(pkg) && !pkg.startsWith('@remotion/') && !(pkg in runtime.deps)) missing.push(`${file} → package ${pkg}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
