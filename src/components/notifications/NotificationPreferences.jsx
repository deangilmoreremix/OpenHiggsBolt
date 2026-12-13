// src/components/notifications/NotificationPreferences.jsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useClerk } from '@clerk/nextjs';
import { useNotification } from '@/components/NotificationProvider';
import { supabase } from '@/lib/supabase';

const SOUNDS = [
  { value: 'chime', label: 'Chime' },
  { value: 'beep', label: 'Beep' },
  { value: 'none', label: 'None' },
];

/**
 * Notification preferences UI.
 *
 * Maps to retarget_preferences fields:
 *   silent, high_priority_only, dnd_until, quiet_hours {start, end}, sound, volume.
 * Reads from NotificationProvider settings; writes via supabase upsert.
 */

export default function NotificationPreferences() {
  const { user } = useClerk();
  const { settings, setSettings } = useNotification();
  const userId = user ? user.id : null;
  const prefs = settings || {};
  const [saving, setSaving] = useState(false);

  const [values, setValues] = useState({
    silent: Boolean(prefs.silent),
    highPriorityOnly: Boolean(prefs.high_priority_only),
    dnd: Boolean(prefs.dnd_until),
    quietStart: (prefs.quiet_hours && prefs.quiet_hours.start) || '',
    quietEnd: (prefs.quiet_hours && prefs.quiet_hours.end) || '',
    sound: prefs.sound || 'chime',
    volume: prefs.volume != null ? Number(prefs.volume) : 0.5,
  });

  useEffect(() => {
    if (!settings) return;
    setValues({
      silent: Boolean(prefs.silent),
      highPriorityOnly: Boolean(prefs.high_priority_only),
      dnd: Boolean(prefs.dnd_until),
      quietStart: (prefs.quiet_hours && prefs.quiet_hours.start) || '',
      quietEnd: (prefs.quiet_hours && prefs.quiet_hours.end) || '',
      sound: prefs.sound || 'chime',
      volume: prefs.volume != null ? Number(prefs.volume) : 0.5,
    });
  }, [settings, prefs]);

  const save = useCallback(async () => {
    if (!userId) return;
    const {
      silent, highPriorityOnly, dnd, quietStart, quietEnd, sound, volume,
    } = values;
    const quiet_hours = quietStart && quietEnd ? { start: quietStart, end: quietEnd } : null;
    const dnd_until = dnd ? new Date().toISOString() : null;
    const next = {
      ...prefs,
      clerk_user_id: userId,
      silent,
      high_priority_only: highPriorityOnly,
      dnd_until,
      quiet_hours,
      sound,
      volume,
    };
    setSaving(true);
    try {
      const { error } = await supabase
        .from('retarget_preferences')
        .upsert(next, { onConflict: 'clerk_user_id' });
      if (error) throw error;
      setSettings(next);
    } finally {
      setSaving(false);
    }
  }, [userId, prefs, values, setSettings]);

  return (
    <section className="rounded-lg border border-white/10 bg-white/5 p-4 text-white">
      <h3 className="text-sm font-semibold mb-3">Notification preferences</h3>
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input
            type="checkbox"
            checked={values.silent}
            onChange={(e) => setValues({ ...values, silent: e.target.checked })}
            className="rounded border-white/30 bg-white/5 text-white accent-cyan-400"
          />
          Silent mode
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input
            type="checkbox"
            checked={values.highPriorityOnly}
            onChange={(e) =>
              setValues({ ...values, highPriorityOnly: e.target.checked })
            }
            className="rounded border-white/30 bg-white/5 text-white accent-cyan-400"
          />
          High-priority only
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input
            type="checkbox"
            checked={values.dnd}
            onChange={(e) => setValues({ ...values, dnd: e.target.checked })}
            className="rounded border-white/30 bg-white/5 text-white accent-cyan-400"
          />
          Do Not Disturb
        </label>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span>Quiet hours start</span>
            <input
              type="time"
              value={values.quietStart}
              onChange={(e) =>
                setValues({ ...values, quietStart: e.target.value })
              }
              className="rounded border border-white/20 bg-white/5 text-white px-2 py-1"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Quiet hours end</span>
            <input
              type="time"
              value={values.quietEnd}
              onChange={(e) => setValues({ ...values, quietEnd: e.target.value })}
              className="rounded border border-white/20 bg-white/5 text-white px-2 py-1"
            />
          </label>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm">Sound</label>
          <select
            value={values.sound}
            onChange={(e) =>
              setValues({ ...values, sound: e.target.value })
            }
            className="rounded border border-white/20 bg-white/5 text-white px-2 py-1"
          >
            {SOUNDS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm">
            Volume <span className="text-white/60">({Math.round(values.volume * 100)}%)</span>
          </label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={values.volume}
            onChange={(e) =>
              setValues({ ...values, volume: Number(e.target.value) })
            }
            className="accent-cyan-400"
          />
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="px-4 py-2 rounded-md bg-cyan-400 text-black font-bold hover:bg-cyan-300 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save preferences'}
        </button>
      </div>
    </section>
  );
}
