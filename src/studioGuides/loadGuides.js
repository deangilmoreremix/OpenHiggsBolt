// Server-side loader for the studio guides: reads src/data/askKb/*.json at build
// time (Next.js static generation). Pages call this; the browser never loads it.
import fs from 'node:fs';
import path from 'node:path';
import { buildGuides, groupByCategory } from './studioGuides.core.js';

const KB_DIR = path.join(process.cwd(), 'src', 'data', 'askKb');

let cache = null;

function load() {
  if (cache) return cache;
  const kb = {};
  for (const file of fs.readdirSync(KB_DIR)) {
    if (!file.endsWith('.json') || file.startsWith('_')) continue;
    kb[file.slice(0, -'.json'.length)] = JSON.parse(fs.readFileSync(path.join(KB_DIR, file), 'utf8'));
  }
  const guides = buildGuides(kb);
  cache = { guides, groups: groupByCategory(guides) };
  return cache;
}

export const getAllGuides = () => load().guides;
export const getGuideGroups = () => load().groups;
export const getGuideBySlug = (slug) => load().guides.find((g) => g.slug === slug) || null;
