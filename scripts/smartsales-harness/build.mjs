// Builds a static harness page that mounts the REAL SmartSales studio (src/components/SmartSales/SmartSalesPage.tsx) without Next, Clerk
// or a server, so Playwright can drive every visible control in a real browser (scripts/smartsales-harness/run.mjs).
//   node scripts/smartsales-harness/build.mjs [outDir]      (default: .smartsales-harness, git-ignored by the caller's choice)
// Only the Next-specific pieces are replaced: `next/dynamic` (a tiny lazy wrapper), the `@/` alias (src/ then repo root, as in
// tsconfig) and the Web Worker factories (the harness never loads a model; the Local AI worker paths have their own e2e).
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.resolve(process.argv[2] || path.join(root, '.smartsales-harness'));
fs.mkdirSync(out, { recursive: true });
const EXT = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'];
const tryResolve = (base) => { for (const e of EXT) { const f = base + e; if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; } return null; };

const shims = {
  name: 'smartsales-harness',
  setup(b) {
    b.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: 'next-dynamic', namespace: 'shim' }));
    b.onResolve({ filter: /browserAI\/workers$/ }, () => ({ path: 'workers', namespace: 'shim' }));
    // The Puck picker (and its CSS/asset graph) is the studio's own component; the harness only needs its open-event name.
    b.onResolve({ filter: /video-pages\/LandingPagePicker$/ }, () => ({ path: 'picker', namespace: 'shim' }));
    b.onLoad({ filter: /^picker$/, namespace: 'shim' }, () => ({ loader: 'ts', contents: "export const OPEN_VIDEO_PAGES_EVENT = 'video-pages:open';" }));
    b.onResolve({ filter: /^@\// }, (a) => {
      const rest = a.path.slice(2);
      const hit = tryResolve(path.join(root, 'src', rest)) || tryResolve(path.join(root, rest));
      return hit ? { path: hit } : undefined;
    });
    b.onLoad({ filter: /^next-dynamic$/, namespace: 'shim' }, () => ({
      loader: 'tsx', resolveDir: root,
      contents: `import React from 'react';
export default function dynamic(loader, opts = {}) {
  const Lazy = React.lazy(async () => { const C = await loader(); return { default: C }; });
  const Fallback = opts.loading || (() => null);
  return function Dynamic(props) { return <React.Suspense fallback={<Fallback />}><Lazy {...props} /></React.Suspense>; };
}`,
    }));
    b.onLoad({ filter: /^workers$/, namespace: 'shim' }, () => ({
      loader: 'ts',
      contents: `const no = () => { throw new Error('Workers are not available in the studio harness'); };
export const kokoroWorkerFactory = no, whisperWorkerFactory = no, llmWorkerFactory = no;
export const ortWasmPaths = () => ({});`,
    }));
  },
};

const R = (p) => path.join(root, p).replace(/\\/g, '/');
fs.writeFileSync(path.join(out, 'entry.tsx'), `import React from 'react';
import { createRoot } from 'react-dom/client';
import SmartSalesPage from '${R('src/components/SmartSales/SmartSalesPage.tsx')}';
import { PracticeBriefingPanel } from '${R('src/components/SmartSales/PracticeBriefingPanel.tsx')}';
import { CopySuggestionsPanel } from '${R('src/shared/personalization/guided/CopySuggestionsPanel.tsx')}';
import { briefingFromProfile } from '${R('src/lib/smartsales/briefing.ts')}';
import { peekSalesHandoff } from '${R('src/lib/smartsales/handoffs.ts')}';
import { readHandoff } from '${R('src/shared/crossStudio.ts')}';
import { peekPitch } from '${R('src/lib/smartsalesHandoff.js')}';
const q = new URLSearchParams(location.search);
const view = q.get('view');
const briefing = briefingFromProfile({ name: 'Bright Smile Dental', category: 'Dentist', services: [{ name: 'Implants' }] }, { businessId: 'lead_9', videoTitle: 'Your smile, on video' })!;
// "handoff": the sales-preparation side (the real briefing panel). "receive": what the receiving studios read after navigating (same origin, same storage).
function Handoff() { return <div style={{ padding: 16 }}><PracticeBriefingPanel briefing={briefing} onDismiss={() => {}} onPracticeObjection={() => {}} /></div>; }
function Receive() {
  const [picked, setPicked] = React.useState<string>('');
  const snap = { video: peekSalesHandoff('video-script'), page: peekSalesHandoff('page-copy'), image: peekSalesHandoff('image-text'), thumb: readHandoff('thumbnail-studio'), pitch: peekPitch() };
  return <div style={{ padding: 16, color: '#fff' }}>
    <pre data-testid="snapshot">{JSON.stringify(snap)}</pre>
    <CopySuggestionsPanel client={{ businessName: 'Bright Smile Dental' }} onPick={(field, value) => setPicked(field + '=' + value)} />
    <div data-testid="picked">{picked}</div>
  </div>;
}
const app = view === 'handoff' ? <Handoff /> : view === 'receive' ? <Receive /> : <div style={{ position: 'absolute', inset: 0 }}><SmartSalesPage key={q.get('customer') || 'cust-A'} customerId={q.get('customer') || 'cust-A'} initialSearch={q.get('deeplink') || ''} onOpenApiSettings={() => { (window as any).__apiSettingsOpened = true; }} onUpgrade={() => { (window as any).__upgrade = true; }} /></div>;
createRoot(document.getElementById('root')!).render(app);
`);
fs.writeFileSync(path.join(out, 'noop.js'), 'export const useAuth=()=>({isLoaded:true,isSignedIn:true,userId:"harness"}); export const useUser=()=>({isLoaded:true,isSignedIn:true,user:{id:"harness"}}); export const useClerk=()=>({}); export const SignedIn=({children})=>children; export const SignedOut=()=>null;');
await build({
  entryPoints: [path.join(out, 'entry.tsx')], bundle: true, outfile: path.join(out, 'app.js'), format: 'esm', platform: 'browser', target: 'es2022',
  jsx: 'automatic', nodePaths: [path.join(root, 'node_modules')], plugins: [shims], logLevel: 'warning', sourcemap: false,
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS': '"0"', 'process.env.NEXT_PUBLIC_SMARTSALES_URL': '""' },
  loader: { '.js': 'jsx', '.css': 'empty' }, alias: { '@clerk/nextjs': path.join(out, 'noop.js') },
});
fs.writeFileSync(path.join(out, 'in.css'), '@tailwind base;@tailwind components;@tailwind utilities;:root{--primary:#d9ff00}');
execFileSync('npx', ['tailwindcss', '-c', path.join(root, 'tailwind.config.js'), '-i', path.join(out, 'in.css'), '-o', path.join(out, 'out.css'), '--content', path.join(root, 'src/components/SmartSales/**/*.{ts,tsx}') + ',' + path.join(root, 'src/apps/smartsales/**/*.tsx') + ',' + path.join(root, 'src/shared/personalization/guided/CopySuggestionsPanel.tsx')], { cwd: root, stdio: 'inherit' });
// The studio theme (variables, @font-face) is a plain CSS import in the app (esbuild ignores it here), so append it, and serve its self-hosted fonts.
fs.appendFileSync(path.join(out, 'out.css'), '\n' + fs.readFileSync(path.join(root, 'src/components/SmartSales/smartsales-theme.css'), 'utf8'));
fs.cpSync(path.join(root, 'public/fonts/smartsales'), path.join(out, 'fonts/smartsales'), { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="out.css"></head><body style="margin:0;background:#050505"><div id="root"></div><script type="module" src="app.js"></script></body></html>');
console.log('harness built in', out);
