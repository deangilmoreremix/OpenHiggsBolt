import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  TAB_GROUPS,
  HIDDEN_FROM_MENU,
  TAB_BADGES,
  TAB_DESCRIPTIONS,
  TAB_LABELS,
  groupItemIds,
  groupIdForTab,
} from '../components/studioMenuGroups';

const shell = fs.readFileSync(path.resolve(process.cwd(), 'components/StandaloneShell.js'), 'utf8');
const tabsBlock = shell.slice(shell.indexOf('const TABS = ['), shell.indexOf('];', shell.indexOf('const TABS = [')));
const TAB_LABELS_IN_SHELL = Object.fromEntries([...tabsBlock.matchAll(/\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
const TAB_IDS = [...tabsBlock.matchAll(/\{\s*id:\s*'([^']+)'/g)].map((m) => m[1]);

describe('header studio menu groups', () => {
  it('reads the 34 studio tabs from the shell', () => {
    expect(TAB_IDS).toHaveLength(34);
  });

  it('puts every studio tab in exactly one group, except the ones hidden on purpose', () => {
    const all = TAB_GROUPS.flatMap(groupItemIds);
    expect([...all].sort()).toEqual(TAB_IDS.filter((id) => !HIDDEN_FROM_MENU.includes(id)).sort());
    expect(new Set(all).size).toBe(all.length);
  });

  it('only lists real tabs (no modals or buttons turned into tabs)', () => {
    for (const id of TAB_GROUPS.flatMap(groupItemIds)) expect(TAB_IDS).toContain(id);
    for (const id of ['social-publishing', 'video-pages', 'skills']) {
      expect(TAB_GROUPS.flatMap(groupItemIds)).not.toContain(id);
    }
  });

  it('never leads a group with an upgrade-only studio', () => {
    for (const group of TAB_GROUPS) {
      const ids = groupItemIds(group);
      if (ids.length > 1) expect(TAB_BADGES[ids[0]]).not.toBe('Upgrade');
    }
  });

  it('starts with GO AI Studio, so prices can be checked first, then follows the way a video gets made', () => {
    expect(TAB_GROUPS.map((g) => g.label)).toEqual(['Start here: check prices', 'Plan', 'Images', 'Video', 'Voice & Audio', 'Ready-Made Formats', 'Edit', 'Sell & Outreach', 'Automate']);
    const items = Object.fromEntries(TAB_GROUPS.map((g) => [g.id, groupItemIds(g)]));
    expect(items).toEqual({
      start: ['muapi-studio'],
      plan: ['brand-studio', 'storyboard', 'design-agent', 'go-ai-viral'],
      images: ['image', 'ai-influencer', 'layers', 'thumbnail-studio'],
      video: ['video', 'cinema', 'vfx-studio', 'motion-director', 'motion-control', 'recast'],
      audio: ['lipsync', 'audio', 'voice'],
      formats: ['marketing', 'zackd', 'microdrama'],
      edit: ['edit', 'clipping', 'smartchat', 'smartdownloader'],
      sell: ['smartreports', 'video-outreach', 'smartwarmupai', 'agentsdr', 'smartsales', 'smartsocial'],
      automate: ['workflows', 'agents', 'apps'],
    });
    expect(groupIdForTab('muapi-studio')).toBe('start');
  });

  it('tags the bonus studios', () => {
    for (const id of ['smartsales', 'smartreports', 'smartchat', 'smartdownloader', 'muapi-studio']) expect(TAB_BADGES[id], id).toBe('Bonus');
  });

  it('describes every studio', () => {
    for (const id of TAB_GROUPS.flatMap(groupItemIds)) expect(TAB_DESCRIPTIONS[id]).toBeTruthy();
  });

  it('keeps Motion Director in the menu and Vibe Motion / Motion Studio out of it', () => {
    const all = TAB_GROUPS.flatMap(groupItemIds);
    expect(all).toContain('motion-director');
    expect(all).toContain('motion-control');
    expect(all).not.toContain('vibe-motion');
    expect(all).not.toContain('motion-studio');
  });

  it('uses the same studio names in the landing menu and the signed-in tab bar', () => {
    for (const id of TAB_GROUPS.flatMap(groupItemIds)) {
      expect(TAB_LABELS[id], id).toBe(TAB_LABELS_IN_SHELL[id]);
    }
  });

  it('shows the studios in the side menu, not in a header row, without a per-studio guide link', () => {
    expect(shell).toContain('<StudioSidebar');
    expect(shell).not.toContain('TAB_GROUPS.map');
    expect(shell).not.toContain('StudioMenu');
    expect(shell).not.toContain('getStudioGuide');
  });
});
