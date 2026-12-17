// src/components/notifications/NotificationTestButton.jsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '@/components/NotificationProvider';
import { setBadge } from './BadgeManager';
import { isSupported, requestPermission } from '@/lib/notifications/pushManager';

/**
 * "Test notification" button.
 *
 * - Requests notification permission.
 * - Shows a browser notification via the Notifications API.
 * - Creates an in-app notification via emitNotification.
 * - Updates the app badge via the Badging API.
 * - Plays a short beep via the Web Audio API (skipped when silent).
 * - Vibrates via the Vibration API.
 * Disabled when push is not supported or permission is denied.
 */

export default function NotificationTestButton() {
  const {
    settings,
    emitNotification,
  } = useNotification();
  const supported = isSupported();
  const [permission, setPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof Notification !== 'undefined') {
      setPermission(Notification.permission);
    }
  }, []);

  const playBeep = useCallback(() => {
    if (settings?.silent === true) return;
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctor();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {
      // Audio is best-effort.
    }
  }, [settings?.silent]);

  const handleClick = useCallback(async () => {
    if (!supported) return;
    const state = await requestPermission();
    setPermission(state);
    if (state !== 'granted') return;
    setBusy(true);
    try {
      new Notification('SmartVideo GO', {
        body: 'This is a test notification',
        icon: '/favicon.svg',
        tag: 'smartvideo-test-notification',
      });
      await emitNotification({
        type: 'test',
        category: 'system',
        title: 'Test notification',
        summary: 'This is a test notification',
        priority: 'normal',
      });
      setBadge(1);
      playBeep();
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
      }
    } finally {
      setBusy(false);
    }
  }, [supported, emitNotification, playBeep]);

  const disabled = !supported || permission === 'denied' || busy;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-white/10 bg-white/5 text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed transition"
    >
      {busy ? 'Testing…' : 'Test notification'}
    </button>
  );
}
