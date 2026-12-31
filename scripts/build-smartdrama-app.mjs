// Builds SmartDrama's web app (apps/smartdrama/frontend/web) as a static export mounted at /smartdrama-app, shown by
// the AI Micro Drama tab in a same-origin frame. The Smart Video app (remix-new-editor) proxies the same folder.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = `${root}apps/smartdrama/frontend/web`;
const env = {
  ...process.env,
  NEXT_PUBLIC_BASE_PATH: '/smartdrama-app',
  NEXT_PUBLIC_API_ORIGIN: process.env.SMARTDRAMA_API_ORIGIN || 'https://smartvideo-microdrama-d41928b-latest-8000.app.beam.cloud',
  AID_SKIP_NODE_CHECK: '1',
  NEXT_TELEMETRY_DISABLED: '1',
};
const run = (command, args) => execFileSync(command, args, { cwd: app, env, stdio: 'inherit' });

// --force: the app pins an exact Node patch release (devEngines); --ignore-scripts: its hooks re-check it.
run('npm', ['ci', '--force', '--ignore-scripts', '--include=dev', '--no-audit', '--no-fund',
  '--registry=https://registry.npmjs.org', '--replace-registry-host=always']);
for (const step of ['prepare-imgly-background-removal', 'prepare-studio-emotion-vision', 'prepare-director-models', 'generate-static']) {
  // Local builds without access to staticimgly.com only; background removal does not work in such a build.
  if (step === 'prepare-imgly-background-removal' && process.env.SMARTDRAMA_SKIP_IMGLY === '1') continue;
  run(process.execPath, [`scripts/${step}.mjs`]);
}

const out = `${root}public/smartdrama-app`;
rmSync(out, { recursive: true, force: true });
cpSync(`${app}/dist/public`, out, { recursive: true });
rmSync(`${out}/200.html`, { force: true });
// Keep the site build's disk and file tracing as before.
if (process.env.NETLIFY) for (const dir of ['node_modules', '.next', 'out', 'dist']) rmSync(`${app}/${dir}`, { recursive: true, force: true });
