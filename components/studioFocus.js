'use client';
import { useCallback, useEffect, useState } from 'react';

// Full-screen studio mode (same behaviour as smartvid.app): inside a working studio the side menu and the top
// bar are hidden by default. The "Menu" button or Shift+F brings them back, and the choice is remembered.
const STORAGE_KEY = 'sv:studioFocus'; // 'off' = the user wants the menu and top bar in studios

// Pages for browsing rather than making keep the menu. GO AI Studio is where people compare model prices before
// picking a studio, so it keeps the menu too.
const BROWSE_TABS = new Set(['apps', 'library', 'go-ai-viral', 'muapi-studio']);

const savedChoice = () => {
  try { return localStorage.getItem(STORAGE_KEY) !== 'off'; } catch { return true; }
};

const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function useStudioFocus(activeTab, enabled = true) {
  const [fullScreen, setFullScreen] = useState(savedChoice);
  const focusRoute = enabled && !BROWSE_TABS.has(activeTab);

  const toggle = useCallback(() => {
    setFullScreen((current) => {
      try { localStorage.setItem(STORAGE_KEY, current ? 'off' : 'on'); } catch { /* storage blocked: the choice lasts for this visit */ }
      return !current;
    });
  }, []);

  useEffect(() => {
    if (!focusRoute) return undefined;
    const onKeyDown = (e) => {
      if (e.code !== 'KeyF' || e.repeat || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTyping(e.target) || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      toggle();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [focusRoute, toggle]);

  return { focusRoute, hidden: focusRoute && fullScreen, toggle };
}
