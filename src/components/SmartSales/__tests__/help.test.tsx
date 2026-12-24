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

describe('SmartSales hover help: every part of the studio', () => {
  it('covers the numbered and dated labels by shape', () => {
    expect(smartSalesHelp('Module 3: Prospect research that produces an angle')?.name).toBe('Open lesson');
    expect(smartSalesHelp('Beginner · 2/8')?.name).toBe('Track');
    expect(smartSalesHelp('Evidence (3)')?.name).toBe('Evidence');
    expect(smartSalesHelp('Dec 21, 2026 · Dentists · 27')?.name).toBe('Choose a call');
    expect(smartSalesHelp('12/21/2026, 1:32:24 PM · Dentists · 27/100')?.name).toBe('Choose a call');
  });

  it('covers the hosted workspace, settings, progress and microphone controls', () => {
    for (const l of ['Start Advanced AI', 'Check connection', 'Use my SmartVideo OpenAI key for Advanced AI', 'Remove from Advanced AI', 'Download PDF report',
      'Download transcript (.txt)', 'Noise suppression', 'Echo cancellation', 'Auto gain', 'All screens', 'Show studio menu', 'Fullscreen', 'Reset filters', 'Leave call', 'Speak your reply']) {
      expect(smartSalesHelp(l), l).not.toBeNull();
    }
  });

  it('tags library filters, model choices and quiz answers by where they sit', () => {
    const el = document.createElement('div');
    el.innerHTML = '<button data-practice-filter="objection">It is too expensive.</button><button data-practice-filter="stage">Closing</button>'
      + '<label><input type="radio" name="llm-model"><span>SmolLM2 135M</span></label><section data-section="knowledge-check"><button>Ask one short question</button></section>'
      + '<button>Totally unrelated</button>';
    expect(annotateSmartSalesHelp(el)).toBe(4);
    expect((el.querySelector('[data-practice-filter="objection"]') as HTMLElement).dataset.helpName).toBe('Filter by objection');
    expect((el.querySelector('input[name="llm-model"]') as HTMLElement).dataset.helpName).toBe('Choose a model');
    expect((el.querySelector('[data-section="knowledge-check"] button') as HTMLElement).dataset.helpName).toBe('Choose this answer');
  });
});
