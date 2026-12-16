#!/usr/bin/env node
// Local guard against squash merges that silently revert other people's work (see AGENTS.md,
// "Updating a Branch From main"). No CI needed.
//
// Usage: node scripts/check-branch-scope.mjs [--base origin/main] [--head HEAD] [--max 20]
//
// It builds the test merge of --head into --base and lists the files that merge would change
// even though none of the branch's own non-merge commits touched them. A branch that is merely
// behind main has none; a branch whose "Merge main" kept only its own side has many.
import { execFileSync } from 'node:child_process';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const base = arg('base', 'origin/main');
const head = arg('head', 'HEAD');
const max = Number(arg('max', '20'));

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const lines = (text) => text.split('\n').filter(Boolean);

let tree;
try {
  tree = lines(git('merge-tree', '--write-tree', base, head))[0];
} catch (e) {
  console.error(`Cannot merge ${head} into ${base} cleanly. Resolve the conflicts first.`);
  process.exit(2);
}

const net = new Set(lines(git('-c', 'diff.renameLimit=20000', 'diff', '--name-only', '--no-renames', base, tree)));
const own = new Set();
for (const sha of lines(git('rev-list', '--no-merges', `${base}..${head}`))) {
  for (const f of lines(git('diff-tree', '--no-commit-id', '--name-only', '--no-renames', '-r', sha))) own.add(f);
}
const foreign = [...net].filter((f) => !own.has(f)).sort();

console.log(`Merging ${head} into ${base} changes ${net.size} files; the branch's own commits touched ${own.size}.`);
if (foreign.length > max) {
  console.error(`FAIL: ${foreign.length} files would change that this branch never touched (limit ${max}).`);
  console.error('Likely a stale or "ours"-merged branch. Update it from main with a normal merge or rebase.');
  console.error(foreign.slice(0, 30).join('\n'));
  process.exit(1);
}
console.log(`OK: ${foreign.length} files changed that the branch never touched (limit ${max}).`);
