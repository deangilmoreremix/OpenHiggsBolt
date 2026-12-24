import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf-8');

describe('GO AI Studio tab', () => {
  const shell = read('components/StandaloneShell.js');

  it('is a studio tab with its own URL slug and the GO AI Studio label', () => {
    expect(shell).toMatch(/\{ id: 'muapi-studio', label: 'GO AI Studio' \}/);
    expect(shell).toContain("'go-ai-studio': 'muapi-studio'");
    expect(shell).toContain("const TAB_SLUG = { 'muapi-studio': 'go-ai-studio' };");
    expect(read('next.config.mjs')).toContain("source: '/studio/muapi-studio', destination: '/studio/go-ai-studio'");
    expect(read('components/studioMenuGroups.js')).toContain("'muapi-studio': 'GO AI Studio'");
  });

  it('has no old name in the generated help files', () => {
    for (const f of ['src/data/studioSteps.json', 'src/data/helpIndex.json']) {
      expect(read(f)).not.toContain('Studio (Muapi)');
    }
  });

  it('mounts lazily (no SSR) with the signed-in user key and the app key modal', () => {
    expect(shell).toContain("dynamic(() => import('../src/apps/go-ai-studio/GoAiStudioPanel'), { ssr: false })");
    expect(shell).toMatch(/activeTab === 'muapi-studio' && <GoAiStudioPanel apiKey=\{apiKey\} renderPersonalizeAction=\{renderPersonalizeAction\} onRequestApiKey=\{\(\) => \(apiKey \? setShowSettings\(true\) : setShowApiKeyPopup\(true\)\)\} \/>/);
  });

  it('talks to MuAPI only through the same-origin /api/v1 proxy', () => {
    const client = read('src/apps/go-ai-studio/svStudio/muapiClient.ts');
    expect(client).toContain("'/api/v1/models'");
    expect(client).toContain('/api/v1/predictions/');
    expect(client).toContain("headers.set('x-api-key'");
    expect(client).not.toMatch(/api\.muapi\.ai/);
  });

  it('no longer loads the vendored prebuilt bundle', () => {
    for (const f of ['src/apps/go-ai-studio/GoAiStudioPanel.jsx', 'src/apps/go-ai-studio/GoAiStudio.tsx', 'components/StandaloneShell.js']) {
      expect(read(f)).not.toContain('packages/muapi-studio');
    }
  });

  it('leaves dependency manifests and the frozen lockfile alone', () => {
    expect(read('pnpm-workspace.yaml')).not.toContain('go-ai-studio');
    expect(read('package.json')).not.toContain('"go-ai-studio"');
  });
});
