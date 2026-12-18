// @vitest-environment jsdom
import React, { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { annotateSmartSalesHelp, smartSalesHelp } from '../smartSalesHelp';
import { useSmartSalesHelp } from '../useSmartSalesHelp';

const Harness = () => {
  const ref = useRef<HTMLDivElement>(null);
  useSmartSalesHelp(ref);
  return (
    <div ref={ref} className="ss-theme">
      <button type="button">Start call</button>
      <button type="button">Totally unknown</button>
      <label><span>Difficulty</span><select><option>Easy</option></select></label>
    </div>
  );
};

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('SmartSales hover help', () => {
  it('looks copy up by label, ignoring case, spacing and a trailing ellipsis', () => {
    expect(smartSalesHelp('  START   call… ')?.name).toBe('Start call');
    expect(smartSalesHelp('Totally unknown')).toBeNull();
  });

  it('tags known controls and leaves unknown ones alone', () => {
    const el = document.createElement('div');
    el.innerHTML = '<button>Start call</button><button>Nope</button><label><span>Difficulty</span><select></select></label>';
    expect(annotateSmartSalesHelp(el)).toBe(2);
    expect(el.querySelector('select')?.dataset.helpName).toBe('Difficulty');
    expect(el.querySelectorAll('[data-help-text]').length).toBe(2);
  });

  it('shows a card on hover, hides it on leave and on Escape, and shows on keyboard focus', () => {
    vi.useFakeTimers();
    const { getByText, container } = render(<Harness />);
    const root = container.firstElementChild as HTMLElement;
    const card = () => root.querySelector<HTMLElement>('[role="tooltip"]')!;
    const btn = getByText('Start call');
    expect(card().hidden).toBe(true);
    fireEvent.pointerOver(btn, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(400); });
    expect(card().hidden).toBe(false);
    expect(card().textContent).toContain('Begin the practice call');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(card().hidden).toBe(true);
    fireEvent.focusIn(btn);
    expect(card().hidden).toBe(false);
    fireEvent.focusOut(btn);
    expect(card().hidden).toBe(true);
  });

  it('never shows on touch, nor for a control with no copy', () => {
    vi.useFakeTimers();
    const { getByText, container } = render(<Harness />);
    const card = container.querySelector<HTMLElement>('[role="tooltip"]')!;
    fireEvent.pointerOver(getByText('Start call'), { pointerType: 'touch' });
    act(() => { vi.advanceTimersByTime(600); });
    expect(card.hidden).toBe(true);
    fireEvent.pointerOver(getByText('Totally unknown'), { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(600); });
    expect(card.hidden).toBe(true);
  });

  it('removes its card when unmounted', () => {
    const { unmount } = render(<Harness />);
    unmount();
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
