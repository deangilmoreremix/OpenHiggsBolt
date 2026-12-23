import { soundCredits } from './freesound';
import { isFootage } from './footage';
/**
 * "Download Remotion project": the finished film as a Remotion project the person can open, edit and
 * render on their own computer (upstream video-shotcraft hands over the project source with the MP4).
 * The zip holds the film's project JSON, the code that plays it (the same files the app runs, published
 * at build time as /motion-studio/sources/runtime.json), a Root that registers it, and a package.json
 * pinned to the app's Remotion version.
 */
import type { ProjectData } from '../types';
import { makeZip, type ZipEntry } from './zip';

export interface FilmRuntime {
  entry: string;
  files: Record<string, string>;
  deps: Record<string, string>;
}

/**
 * The project with every app file it points at (sounds, textures, previews under /motion-studio/) made
 * absolute on this site, so it plays outside the app. `blob:` media exists only in this browser tab and
 * is counted, so the README can say it must be added again.
 */
export function portableProject(project: ProjectData, origin: string): { project: ProjectData; localOnly: number } {
  let localOnly = 0;
  const base = origin.replace(/\/+$/, '');
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') {
      if (/^\/?motion-studio\//.test(v)) return `${base}/${v.replace(/^\/+/, '')}`;
      if (v.startsWith('blob:')) localOnly++;
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const { run: _run, ...rest } = project as ProjectData & { run?: unknown };
  return { project: walk(rest) as ProjectData, localOnly };
}

/**
 * The app's own files (sample textures, sounds) are loaded with Remotion's `staticFile('motion-studio/…')`,
 * which points at the project's public/ folder. In the download those calls go through `appFile`, which
 * loads them from this site instead; any other file still comes from public/.
 */
export function routeStaticFiles(path: string, text: string): string {
  if (!/\bstaticFile\b/.test(text)) return text;
  let used = false;
  let out = text.replace(/import\s*\{([^}]*)\}\s*from\s*(['"])remotion\2\s*;?/g, (whole, names: string) => {
    const list = names.split(',').map((n) => n.trim()).filter(Boolean);
    if (!list.includes('staticFile')) return whole;
    used = true;
    const rest = list.filter((n) => n !== 'staticFile');
    return rest.length ? `import { ${rest.join(', ')} } from 'remotion';` : '';
  });
  if (!used) return text;
  const depth = path.split('/').length - 2; // src/a/b/file.tsx -> ../../appFile
  const rel = depth > 0 ? '../'.repeat(depth) : './';
  out = out.replace(/\bstaticFile\(/g, 'appFile(');
  return `import { appFile } from '${rel}appFile';\n${out}`;
}

const appFileModule = (origin: string) => `import { staticFile } from 'remotion';

/** The site the film was made on: its own files (sample textures, sounds) are loaded from there. */
export const APP_ORIGIN = ${JSON.stringify(origin)};

export const appFile = (file: string): string => {
  const p = file.replace(/^\\/+/, '');
  return p.startsWith('motion-studio/') ? \`\${APP_ORIGIN}/\${p}\` : staticFile(p);
};
`;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'film';

export function remotionProjectFiles(project: ProjectData, runtime: FilmRuntime, opts: { origin: string; title?: string }): { entries: ZipEntry[]; localOnly: number } {
  const { project: film, localOnly } = portableProject(project, opts.origin);
  const name = slug(opts.title ?? 'motion-director-film');
  const main = `./${runtime.entry.replace(/^src\//, '').replace(/\.tsx?$/, '')}`;
  const pkg = {
    name,
    private: true,
    version: '1.0.0',
    scripts: {
      studio: 'remotion studio src/index.ts',
      render: `remotion render src/index.ts Film out/${name}.mp4`,
      typecheck: 'tsc --noEmit',
    },
    dependencies: { ...runtime.deps, '@remotion/cli': runtime.deps.remotion },
    devDependencies: { '@types/react': '^19.0.0', ...(runtime.deps.typescript ? {} : { typescript: '^5.6.0' }) },
  };
  const tsconfig = {
    compilerOptions: {
      target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: false,
      skipLibCheck: true, resolveJsonModule: true, esModuleInterop: true, allowSyntheticDefaultImports: true, noEmit: true, lib: ['DOM', 'DOM.Iterable', 'ES2022'],
    },
    include: ['src'],
  };
  const root = `import React from 'react';
import { Composition } from 'remotion';
import { MainComposition } from '${main}';
import project from './film.json';

const film = project as unknown as React.ComponentProps<typeof MainComposition>['project'];
const end = Math.max(2, ...film.tracks.flatMap((t) => t.clips.map((c) => c.start + c.duration)));

export const Root: React.FC = () => (
  <Composition id="Film" component={MainComposition} durationInFrames={end} fps={film.fps} width={film.width} height={film.height} defaultProps={{ project: film }} />
);
`;
  const index = `import { registerRoot } from 'remotion';
import { Root } from './Root';

registerRoot(Root);
`;
  // Stock B-roll clips carry their Pexels credit; the README lists them (Pexels does not require it, but it is honest).
  // Freesound sound effects (upstream sfx-sourcing) carry their source and licence; the README credits each.
  const sounds = soundCredits(project);
  const credits = [...new Set(project.tracks.flatMap((t) => t.clips).map((c) => (isFootage(c.cardId) && typeof c.props?.credit === 'string' ? c.props.credit : '')).filter(Boolean))];
  const readme = `# ${opts.title ?? 'Motion Director film'}

The film made in Motion Director, as a Remotion project.

\`\`\`
npm install
npm run studio    # preview and edit in Remotion Studio
npm run render    # render out/${name}.mp4
\`\`\`

- \`src/film.json\` is the film: tracks, clips, timing, text, colours and sound cues. Edit it, or the props in Remotion Studio.
- \`src/apps/motion-director/\` is the code that plays it (the shot recipes, brand scenes, seams and the timeline), the same code the app runs.
- Site pictures, sounds and textures are loaded from their web addresses, so rendering needs an internet connection.
${credits.length ? `\n## Stock footage\n\n${credits.map((c) => `- ${c}`).join('\n')}\n\n` : ''}${sounds.length ? `\n## Sounds\n\nSound effects from Freesound:\n\n${sounds.map((c) => `- ${c}`).join('\n')}\n\n` : ''}${localOnly ? `- ${localOnly} media file${localOnly === 1 ? '' : 's'} you added from your computer only existed in the browser tab (\`blob:\` addresses in film.json). Put the file${localOnly === 1 ? '' : 's'} in \`public/\` and change ${localOnly === 1 ? 'its address' : 'their addresses'} to the file name.\n` : ''}`;
  const entries: ZipEntry[] = [
    { path: `${name}/package.json`, data: `${JSON.stringify(pkg, null, 2)}\n` },
    { path: `${name}/tsconfig.json`, data: `${JSON.stringify(tsconfig, null, 2)}\n` },
    { path: `${name}/README.md`, data: readme },
    { path: `${name}/src/index.ts`, data: index },
    { path: `${name}/src/Root.tsx`, data: root },
    { path: `${name}/src/film.json`, data: `${JSON.stringify(film, null, 1)}\n` },
    { path: `${name}/src/appFile.ts`, data: appFileModule(opts.origin.replace(/\/+$/, '')) },
    ...Object.entries(runtime.files).sort(([a], [b]) => a.localeCompare(b)).map(([p, text]) => ({ path: `${name}/${p}`, data: routeStaticFiles(p, text) })),
  ];
  return { entries, localOnly };
}

/** Fetches the runtime once per page and builds the zip. */
let runtimeCache: Promise<FilmRuntime> | null = null;
export async function remotionProjectZip(project: ProjectData, opts: { origin?: string; title?: string; fetcher?: typeof fetch } = {}): Promise<{ zip: Uint8Array; filename: string; localOnly: number }> {
  const origin = opts.origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const get = opts.fetcher ?? fetch;
  if (!runtimeCache || opts.fetcher) {
    runtimeCache = get('/motion-studio/sources/runtime.json').then(async (r) => {
      if (!r.ok) throw new Error(`the project code is not available (${r.status})`);
      return (await r.json()) as FilmRuntime;
    });
    runtimeCache.catch(() => { runtimeCache = null; });
  }
  const runtime = await runtimeCache;
  const { entries, localOnly } = remotionProjectFiles(project, runtime, { origin, title: opts.title });
  return { zip: await makeZip(entries), filename: `${slug(opts.title ?? 'motion-director-film')}-remotion.zip`, localOnly };
}
