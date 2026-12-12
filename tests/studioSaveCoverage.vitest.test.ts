import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SAVES_TO_LIBRARY, SAVES_ELSEWHERE, NO_MEDIA_OUTPUT } from '../src/lib/studioSaveCoverage.js';

const root = process.cwd();
const shell = fs.readFileSync(path.join(root, 'components/StandaloneShell.js'), 'utf8');
const tabsBlock = shell.slice(shell.indexOf('const TABS = ['), shell.indexOf('];', shell.indexOf('const TABS = [')));
const TAB_IDS = [...tabsBlock.matchAll(/\{\s*id:\s*'([^']+)'/g)].map((m) => m[1]);
const persistentBlock = shell.slice(shell.indexOf('const PERSISTENT_STUDIO_TABS = ['), shell.indexOf('];', shell.indexOf('const PERSISTENT_STUDIO_TABS = [')));
const PERSISTENT = [...persistentBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]);

describe('every studio has a place for its finished results', () => {
  const registered = [...Object.keys(SAVES_TO_LIBRARY), ...Object.keys(SAVES_ELSEWHERE), ...Object.keys(NO_MEDIA_OUTPUT)];

  it('accounts for every tab exactly once', () => {
    const all = [...PERSISTENT, ...registered];
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...TAB_IDS].sort());
  });

  it('saves every persistent studio\'s completion to the account from the shell', () => {
    const hook = shell.slice(shell.indexOf('onGenerationComplete: (data)'));
    expect(hook.slice(0, 400)).toContain('saveCompletedToAccount(tabId, data)');
  });

  it('has the save call in each file that says it saves to the Library', () => {
    for (const [tab, file] of Object.entries(SAVES_TO_LIBRARY)) {
      expect(fs.readFileSync(path.join(root, file as string), 'utf8'), tab).toContain("saveCompletedToAccount('" + tab + "'");
    }
  });
});
