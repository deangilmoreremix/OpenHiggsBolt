'use client';

import { useEffect, useState } from 'react';

/**
 * True once the page has finished loading and the browser is idle, and only
 * when the visitor has not asked for reduced motion (they get the still image).
 * The background loop waits for this, so it never competes with the headline,
 * buttons and scripts during the first load; its poster shows first.
 */
export default function useHeroVideoReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const idle = window.requestIdleCallback ?? ((cb) => window.setTimeout(cb, 200));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    let idleId = 0;
    let done = false;
    // The preference is checked again when the idle callback fires, so turning on
    // reduced motion while it is queued never adds the sources (autoPlay would start them).
    const onIdle = () => {
      idleId = 0;
      if (mq?.matches) return;
      done = true;
      setReady(true);
    };
    const go = () => {
      if (!idleId && !done) idleId = idle(onIdle, { timeout: 1500 });
    };
    const start = () => {
      if (done || mq?.matches) return;
      if (document.readyState === 'complete') go();
      else window.addEventListener('load', go, { once: true });
    };
    // Turning reduced motion off later starts the loop (still after load and idle).
    const onPreference = () => {
      if (!mq.matches) start();
      else if (idleId) {
        cancelIdle(idleId);
        idleId = 0;
      }
    };
    start();
    mq?.addEventListener?.('change', onPreference);
    return () => {
      window.removeEventListener('load', go);
      if (idleId) cancelIdle(idleId);
      mq?.removeEventListener?.('change', onPreference);
    };
  }, []);
  return ready;
}
