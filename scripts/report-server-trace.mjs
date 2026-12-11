// Prints how big the Next.js server trace is and what it is made of, so a Netlify "request body too large" failure on
// ___netlify-server-handler shows its cause in the build log. Diagnostic only: it never fails the build.
// Reads every .next/server/**/*.nft.json (the files the Netlify plugin copies into the handler).
import fs from 'node:fs';
import path from 'node:path';

try {
  const root = process.cwd();
  const serverDir = path.join(root, '.next', 'server');
  const traceFiles = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.nft.json')) traceFiles.push(p);
    }
  };
  if (!fs.existsSync(serverDir)) {
    console.log('[trace-report] no .next/server, skipping');
    process.exit(0);
  }
  walk(serverDir);
  const seen = new Map();
  for (const tf of traceFiles) {
    const dir = path.dirname(tf);
    for (const rel of JSON.parse(fs.readFileSync(tf, 'utf8')).files || []) {
      const abs = path.resolve(dir, rel);
      if (!seen.has(abs)) {
        let size = 0;
        try { const st = fs.statSync(abs); size = st.isFile() ? st.size : 0; } catch {}
        seen.set(abs, size);
      }
    }
  }
  const groups = new Map();
  const outside = new Map();
  let total = 0;
  for (const [abs, size] of seen) {
    total += size;
    const rel = path.relative(root, abs).split(path.sep);
    let key;
    if (rel[0] === 'node_modules' || rel.includes('node_modules')) {
      const i = rel.lastIndexOf('node_modules');
      const scope = rel[i + 1]?.startsWith('@') ? `${rel[i + 1]}/${rel[i + 2]}` : rel[i + 1];
      key = `node_modules/${scope}`;
    } else key = rel.slice(0, 2).join('/');
    groups.set(key, (groups.get(key) || 0) + size);
    if (rel[0] === 'public') outside.set('public', (outside.get('public') || 0) + size);
  }
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  console.log(`[trace-report] ${traceFiles.length} trace files, ${seen.size} unique files, ${mb(total)} uncompressed`);
  if (outside.has('public')) console.log(`[trace-report] WARNING: ${mb(outside.get('public'))} of public/ is in the server trace`);
  for (const [k, v] of [...groups].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`[trace-report] ${mb(v).padStart(10)}  ${k}`);
} catch (err) {
  console.log('[trace-report] failed (ignored):', err && err.message);
}
