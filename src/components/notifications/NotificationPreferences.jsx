// src/components/notifications/NotificationPreferences.jsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useNotification } from '@/components/NotificationProvider';
import { supabase } from '@/lib/supabase';
import { CATEGORY_LABELS } from './NotificationCenter';

const CATEGORIES = Object.keys(CATEGORY_LABELS);

/**
 * Notification preferences UI.
 *
 * Persists to retarget_preferences (clerk_user_id, dnd_until, quiet_hours,
 * enabled_categories, in_app, email, push). Unknown/legacy fields are not written.
 */
export default function NotificationPreferences() {
  const { settings, refreshSettings, userId } = useNotification();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [values, setValues] = useState({
    in_app: true,
    push: false,
    email: false,
    dndUntil: '',
    quietStart: '',
    quietEnd: '',
    categories: Object.fromEntries(CATEGORIES.map((c) => [c, true])),
  });

  useEffect(() => {
    if (!settings) return;
    const qh = settings.quiet_hours && typeof settings.quiet_hours === 'object' ? settings.quiet_hours : {};
    let categories = {};
    const enabled = settings.enabled_categories;
    if (Array.isArray(enabled)) categories = Object.fromEntries(enabled.map((c) => [c, true]));
    else if (enabled && typeof enabled === 'object') categories = { ...enabled };
    CATEGORIES.forEach((c) => { if (!(c in categories)) categories[c] = true; });
    setValues({
      in_app: settings.in_app !== false,
      push: Boolean(settings.push),
      email: Boolean(settings.email),
      dndUntil: settings.dnd_until ? String(settings.dnd_until).slice(0, 16) : '',
      quietStart: qh.start || '',
      quietEnd: qh.end || '',
      categories,
    });
  }, [settings]);

  const save = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const clerkUserId = userId || settings?.clerk_user_id || null;
      if (!clerkUserId) throw new Error('Sign in to save notification preferences.');
      const quiet_hours = values.quietStart && values.quietEnd
        ? { start: values.quietStart, end: values.quietEnd }
        : null;
      const payload = {
        clerk_user_id: clerkUserId,
        in_app: Boolean(values.in_app),
        push: Boolean(values.push),
        email: Boolean(values.email),
        dnd_until: values.dndUntil ? new Date(values.dndUntil).toISOString() : null,
        quiet_hours,
        enabled_categories: values.categories,
      };
      const { error: upsertError } = await supabase
        .from('retarget_preferences')
        .upsert(payload, { onConflict: 'clerk_user_id' });
      if (upsertError) throw upsertError;
      if (typeof refreshSettings === 'function') await refreshSettings();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  }, [values, settings, refreshSettings, userId]);

  return (
    <section className="rounded-lg border border-white/10 bg-white/5 p-4 text-white">
      <h3 className="text-sm font-semibold mb-3">Notification preferences</h3>
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input type="checkbox" checked={values.in_app} onChange={(e) => setValues({ ...values, in_app: e.target.checked })} className="rounded border-white/30 bg-white/5 text-white accent-cyan-400" />
          In-app notifications
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input type="checkbox" checked={values.push} onChange={(e) => setValues({ ...values, push: e.target.checked })} className="rounded border-white/30 bg-white/5 text-white accent-cyan-400" />
          Push notifications
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
          <input type="checkbox" checked={values.email} onChange={(e) => setValues({ ...values, email: e.target.checked })} className="rounded border-white/30 bg-white/5 text-white accent-cyan-400" />
          Email notifications
        </label>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span>Quiet hours start</span>
            <input type="time" value={values.quietStart} onChange={(e) => setValues({ ...values, quietStart: e.target.value })} className="rounded border border-white/20 bg-white/5 text-white px-2 py-1" />
          </label>
          <label className="flex flex-col gap-1">
            <span>Quiet hours end</span>
            <input type="time" value={values.quietEnd} onChange={(e) => setValues({ ...values, quietEnd: e.target.value })} className="rounded border border-white/20 bg-white/5 text-white px-2 py-1" />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span>Do not disturb until</span>
          <input type="datetime-local" value={values.dndUntil} onChange={(e) => setValues({ ...values, dndUntil: e.target.value })} className="rounded border border-white/20 bg-white/5 text-white px-2 py-1" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          {CATEGORIES.map((cat) => (
            <label key={cat} className="flex items-center gap-2 text-xs cursor-pointer select-none">
              <input type="checkbox" checked={values.categories[cat] !== false} onChange={(e) => setValues({ ...values, categories: { ...values.categories, [cat]: e.target.checked } })} className="rounded border-white/30 bg-white/5 text-white accent-cyan-400" />
              {CATEGORY_LABELS[cat]}
            </label>
          ))}
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
        <button type="button" onClick={save} disabled={saving} className="px-4 py-2 rounded-md bg-[#22d3ee] text-black font-bold hover:bg-[#e5ff33] disabled:opacity-50">
          {saving ? 'Saving…' : 'Save preferences'}
        </button>
      </div>
    </section>
  );
}
