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
  it('reads the 32 studio tabs from the shell', () => {
    expect(TAB_IDS).toHaveLength(32);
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

  it('keeps Images and Video as separate steps and Lip Sync only under Video', () => {
    const labels = TAB_GROUPS.map((g) => g.label);
    expect(labels).toEqual(['Plan', 'Images', 'Video & Audio', 'Finish', 'Automate']);
    expect(groupIdForTab('image')).toBe('images');
    expect(groupIdForTab('video')).toBe('video');
    expect(groupIdForTab('lipsync')).toBe('video');
    // Audio Studio follows the performance studios, inside Video & Audio.
    const video = groupItemIds(TAB_GROUPS.find((g) => g.id === 'video'));
    expect(video.indexOf('audio')).toBe(video.indexOf('lipsync') + 1);
    // Edit, Publish and Marketing & Outreach studios are all in Finish, in section order.
    const finish = groupItemIds(TAB_GROUPS.find((g) => g.id === 'finish'));
    expect(finish).toEqual(['smartdownloader', 'clipping', 'edit', 'smartchat', 'thumbnail-studio', 'smartwarmupai', 'video-outreach', 'smartreports', 'agentsdr', 'smartsales']);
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
