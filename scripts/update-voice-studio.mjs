// Rebuilds public/voice-studio (Voice Studio's screens) from a checkout of our VoiceStudio fork, branch smartvideo/hosted:
//   node scripts/update-voice-studio.mjs ../VoiceStudio
// Needs bun. Writes SOURCE.json with the exact commit, which the studio's "Source code" link points to (AGPL-3.0).
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const from = resolve(process.argv[2] || '../VoiceStudio');
const to = resolve('public/voice-studio');
const run = (cmd, args, cwd, env) => execFileSync(cmd, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
if (run('git', ['status', '--porcelain'], from).trim()) throw new Error('Commit the VoiceStudio checkout first: the published source must match the build.');
run('bun', ['install', '--frozen-lockfile', '--ignore-scripts'], from, { ELECTRON_SKIP_BINARY_DOWNLOAD: '1' });
run('./node_modules/.bin/vite', ['build', '--config', 'vite.web.config.ts'], `${from}/electron`, { VITE_HOSTED: '1' });
rmSync(to, { recursive: true, force: true });
cpSync(`${from}/frontend/hosted`, to, { recursive: true });
// Only the desktop Settings pages load these, and the hosted build has no Settings.
for (const f of readdirSync(`${to}/assets`)) if (/^(scalar-api-reference|CHANGELOG)-/.test(f)) rmSync(`${to}/assets/${f}`);
rmSync(`${to}/social`, { recursive: true, force: true });
cpSync(`${from}/LICENSE`, `${to}/LICENSE.txt`);
const commit = run('git', ['rev-parse', 'HEAD'], from).trim();
writeFileSync(`${to}/SOURCE.json`, `${JSON.stringify({ name: 'VoiceStudio', license: 'AGPL-3.0-only', version: JSON.parse(readFileSync(`${from}/package.json`, 'utf8')).version, commit, source: `https://github.com/deangilmoreremix/VoiceStudio/tree/${commit}`, upstream: 'https://github.com/debpalash/VoiceStudio' }, null, 2)}\n`);
console.log(`public/voice-studio is now ${commit.slice(0, 9)}`);
