// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = 'apps/smartdrama/frontend/web/app';
const netlify = readFileSync('netlify.toml', 'utf8');

/** Every static page of the SmartDrama web app, as served under /smartdrama-app. */
const pages = (dir = app, path = '/smartdrama-app'): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === 'page.tsx') return [path];
  if (!e.isDirectory() || e.name.startsWith('[')) return [];
  return pages(`${dir}/${e.name}`, e.name.startsWith('(') ? path : `${path}/${e.name}`);
});

describe('SmartDrama inside this app', () => {
  it('serves every page of the framed app', () => {
    for (const page of pages()) expect(netlify).toContain(`from = "${page}"\n  to = "${page}/index.html"`);
  });

  it('lets the frame reach its backend', () => {
    const pod = 'smartvideo-microdrama-d41928b-latest-8000.app.beam.cloud';
    for (const file of [netlify, readFileSync('middleware.js', 'utf8')]) expect(file).toContain(pod);
    expect(netlify).toContain(`wss://${pod}`);
    expect(netlify).toContain('pnpm run build:smartdrama && pnpm run build');
  });

  it('no longer sends visitors to a separate address', () => {
    expect(existsSync('lib/smartdramaUrl.js')).toBe(false);
    expect(readFileSync('next.config.mjs', 'utf8')).not.toContain('SMARTDRAMA');
  });
});
