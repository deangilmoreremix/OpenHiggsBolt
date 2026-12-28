// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import StudioSidebar, { STUDIO_ICONS } from '../StudioSidebar';
import { TAB_GROUPS, groupItemIds } from '../studioMenuGroups';

const menu = (props = {}) => render(<StudioSidebar activeTab="image" onSelect={() => {}} {...props} />);
const item = (id) => document.querySelector(`[data-tab="${id}"]`);
const aside = () => document.querySelector('aside');

describe('studio side menu', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it('lists every menu studio once, in order, each with an icon', () => {
    menu();
    const ids = TAB_GROUPS.flatMap(groupItemIds);
    expect([...document.querySelectorAll('[data-tab]')].map((el) => el.dataset.tab)).toEqual(ids);
    expect(ids.filter((id) => !STUDIO_ICONS[id])).toEqual([]);
  });

  it('opens a studio and marks the open one', () => {
    const onSelect = vi.fn();
    menu({ onSelect });
    fireEvent.click(item('video'));
    expect(onSelect).toHaveBeenCalledWith('video');
    expect(item('image').getAttribute('aria-current')).toBe('page');
  });

  it('starts narrow, widens, and remembers it', () => {
    menu();
    expect(aside().style.width).toBe('76px');
    fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
    expect(aside().style.width).toBe('232px');
    cleanup();
    menu();
    expect(aside().style.width).toBe('232px');
  });

  it('keeps words whole in the narrow menu', () => {
    menu();
    const text = (id) => item(id).querySelector('span').textContent;
    expect(aside().style.width).toBe('76px');
    expect(text('smartdownloader')).toBe('Smart\u200bDownloader');
    expect(text('agentsdr')).toBe('Smart\u200bAgent\u200bSDR');
    expect(item('smartdownloader').getAttribute('aria-label')).toBe('SmartDownloader');
    expect(screen.getByText('Start here')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
    expect(text('smartdownloader')).toBe('SmartDownloader');
    expect(screen.getByText('Start here: check prices')).toBeTruthy();
  });

  it('folds a group and remembers it, but keeps the open studio visible', () => {
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Plan' }));
    expect(item('storyboard')).toBeNull();
    cleanup();
    menu();
    expect(item('storyboard')).toBeNull();
    cleanup();
    menu({ activeTab: 'storyboard' });
    expect(item('storyboard')).not.toBeNull();
  });

  it('shows Library only when asked, and Academy as a link', () => {
    menu();
    expect(item('library')).toBeNull();
    expect(screen.getByRole('link', { name: 'Academy' }).getAttribute('href')).toBe('/academy');
    cleanup();
    menu({ showLibrary: true });
    expect(item('library')).not.toBeNull();
  });

  it('is wide in the phone drawer and closes after a pick or a backdrop tap', () => {
    const onCloseMobile = vi.fn();
    menu({ mobileOpen: true, onCloseMobile });
    expect(aside().style.width).toBe('232px');
    fireEvent.click(item('video'));
    fireEvent.click(screen.getByTestId('studio-menu-backdrop'));
    expect(onCloseMobile).toHaveBeenCalledTimes(2);
  });

  it('works when storage is blocked', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
    expect(aside().style.width).toBe('232px');
    get.mockRestore();
    set.mockRestore();
  });
});
