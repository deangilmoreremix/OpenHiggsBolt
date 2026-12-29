// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { useStudioFocus } from '../studioFocus';

const shiftF = (target = document.body, extra = {}) => act(() => { fireEvent.keyDown(target, { code: 'KeyF', shiftKey: true, ...extra }); });

describe('full-screen studio mode', () => {
  beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; });
  afterEach(cleanup);

  it('hides the menu by default inside a studio', () => {
    const { result } = renderHook(() => useStudioFocus('image'));
    expect(result.current).toMatchObject({ focusRoute: true, hidden: true });
  });

  it.each(['apps', 'library', 'go-ai-viral', 'muapi-studio'])('keeps the menu on the %s page', (tab) => {
    const { result } = renderHook(() => useStudioFocus(tab));
    expect(result.current).toMatchObject({ focusRoute: false, hidden: false });
  });

  it('never goes full screen when disabled (embedded landing demo)', () => {
    const { result } = renderHook(() => useStudioFocus('image', false));
    expect(result.current.hidden).toBe(false);
  });

  it('remembers the choice', () => {
    const first = renderHook(() => useStudioFocus('image'));
    act(() => first.result.current.toggle());
    expect(first.result.current.hidden).toBe(false);
    expect(localStorage.getItem('sv:studioFocus')).toBe('off');
    first.unmount();
    expect(renderHook(() => useStudioFocus('video')).result.current.hidden).toBe(false);
  });

  it('toggles with Shift+F, but not while typing, in a modal, or with Ctrl', () => {
    const { result } = renderHook(() => useStudioFocus('image'));
    shiftF();
    expect(result.current.hidden).toBe(false);
    const box = document.body.appendChild(document.createElement('textarea'));
    shiftF(box);
    shiftF(document.body, { ctrlKey: true });
    const dialog = document.body.appendChild(document.createElement('div'));
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    shiftF();
    expect(result.current.hidden).toBe(false);
  });
});
