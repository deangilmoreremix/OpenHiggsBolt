#!/usr/bin/env node
// Writes the public SmartWarmupAI feature pages into public/email-warmup/ (run from `prebuild`; the generated HTML is
// gitignored like public/smartwarmupai-app, the screenshots in public/email-warmup/img are committed):
//   public/email-warmup/index.html          hub
//   public/email-warmup/<slug>/index.html   one per feature
// next.config.mjs rewrites /email-warmup and /email-warmup/<slug> to those files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WARMUP_PAGES, WARMUP_BASE } from './warmup-pages/data.mjs';
import { renderDocument } from './warmup-pages/render.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(root, process.argv.slice(2).find((a) => !a.startsWith('--')) || 'public');
const origin = (process.env.SITE_URL || 'https://go.smartvid.app').replace(/\/$/, '');

function write(rel, html) {
  const file = path.join(dist, rel, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

// Fail the build if a page points at a screenshot that does not exist.
const pub = path.join(root, 'public');
for (const p of WARMUP_PAGES) {
  if (!fs.existsSync(path.join(pub, p.shot))) throw new Error(`[warmup-pages] missing screenshot ${p.shot} for ${p.slug}`);
}

write(WARMUP_BASE.slice(1), renderDocument(null, origin));
for (const p of WARMUP_PAGES) write(`${WARMUP_BASE.slice(1)}/${p.slug}`, renderDocument(p, origin));

console.log(`[warmup-pages] wrote hub + ${WARMUP_PAGES.length} pages for ${origin}`);
