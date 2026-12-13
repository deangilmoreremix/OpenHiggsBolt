'use client';
import { useCallback, useEffect, useState } from 'react';
import { useClerk } from '@clerk/nextjs';
import { supabase } from '@/lib/supabase';
import { useNotification } from '@/components/NotificationProvider';
import { CATEGORY_LABELS } from './NotificationCenter';
import { BellOff, Check, Clock, Mail, Settings2, X } from 'lucide-react';

const CATEGORIES = Object.keys(CATEGORY_LABELS);

export default function NotificationSettings({ onClose }) {
  const { user } = useClerk();
  const { settings } = useNotification();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings) {
      setDraft({
        in_app: true,
        push: true,
        email: true,
        quiet_hours: false,
        dnd_until: '',
        categories: Object.fromEntries(CATEGORIES.map((cat) => [cat, true])),
      });
      return;
    }
    let categories = {};
    const enabled = settings.enabled_categories;
    if (Array.isArray(enabled)) {
      categories = Object.fromEntries(enabled.map((cat) => [cat, true]));
    } else if (enabled && typeof enabled === 'object') {
      categories = { ...enabled };
    }
    CATEGORIES.forEach((cat) => {
      if (!(cat in categories)) categories[cat] = true;
    });
    setDraft({
      in_app: Boolean(settings.in_app),
      push: Boolean(settings.push),
      email: Boolean(settings.email),
      quiet_hours: Boolean(settings.quiet_hours),
      dnd_until: settings.dnd_until || '',
      categories,
    });
  }, [settings]);

  const toggle = (key) => {
    setDraft((prev) => (prev ? { ...prev, [key]: !prev[key] } : null));
  };

  const toggleCategory = (cat) => {
    setDraft((prev) => (prev ? { ...prev, categories: { ...prev.categories, [cat]: !prev.categories[cat] } } : null));
  };

  const handleSave = useCallback(async () => {
    if (!user || !draft) return;
    setSaving(true);
    try {
      const payload = {
        in_app: draft.in_app,
        push: draft.push,
        email: draft.email,
        quiet_hours: draft.quiet_hours,
        dnd_until: draft.dnd_until || null,
        enabled_categories: draft.categories,
      };
      if (settings) {
        await supabase.from('retarget_preferences').update(payload).eq('clerk_user_id', user.id);
      } else {
        await supabase.from('retarget_preferences').insert({ clerk_user_id: user.id, ...payload });
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch {
      // Settings write is best-effort; preferences remain in the draft state.
    } finally {
      setSaving(false);
    }
  }, [user, settings, draft]);

  if (!draft) return null;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.04]">
        <button
          onClick={onClose}
          className="flex items-center gap-2 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[12px] font-medium text-white/80 hover:bg-white/10 hover:text-white transition-colors"
        >
          <X size={16} />
          <span className="hidden sm:inline">Back</span>
        </button>
        <h2 className="font-semibold text-white">Notification Settings</h2>
        <div className="hidden" />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        <p className="text-[12px] text-white/50">
          Choose what you&rsquo;re notified about and when. Changes are saved to your account.
        </p>

        <section className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-lg border border-white/[0.06] bg-white/4">
            <div className="flex items-center gap-2.5">
              <BellOff size={18} className="text-white/50" />
              <div>
                <div className="text-sm font-semibold text-white">In-app notifications</div>
                <div className="text-[11px] text-white/40">Show notifications in the app</div>
              </div>
            </div>
            <button
              role="switch"
              aria-checked={draft.in_app}
              onClick={() => toggle('in_app')}
              className={`relative flex h-5 w-9 shrink-0 items-center rounded-full border border-white/20 p-0.5 transition-colors ${
                draft.in_app ? 'bg-[#22d3ee] border-[#22d3ee]' : 'bg-white/5'
              }`}
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${draft.in_app ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </button>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg border border-white/[0.06] bg-white/4">
            <div className="flex items-center gap-2.5">
              <Bell size={18} className="text-white/50" />
              <div>
                <div className="text-sm font-semibold text-white">Push notifications</div>
                <div className="text-[11px] text-white/40">Push alerts to your devices</div>
              </div>
            </div>
            <button
              role="switch"
              aria-checked={draft.push}
              onClick={() => toggle('push')}
              className={`relative flex h-5 w-9 shrink-0 items-center rounded-full border border-white/20 p-0.5 transition-colors ${
                draft.push ? 'bg-[#22d3ee] border-[#22d3ee]' : 'bg-white/5'
              }`}
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${draft.push ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </button>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg border border-white/[0.06] bg-white/4">
            <div className="flex items-center gap-2.5">
              <Mail size={18} className="text-white/50" />
              <div>
                <div className="text-sm font-semibold text-white">Email notifications</div>
                <div className="text-[11px] text-white/40">Email alerts and digests</div>
              </div>
            </div>
            <button
              role="switch"
              aria-checked={draft.email}
              onClick={() => toggle('email')}
              className={`relative flex h-5 w-9 shrink-0 items-center rounded-full border border-white/20 p-0.5 transition-colors ${
                draft.email ? 'bg-[#22d3ee] border-[#22d3ee]' : 'bg-white/5'
              }`}
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${draft.email ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-lg border border-white/[0.06] bg-white/4">
            <div className="flex items-center gap-2.5">
              <Clock size={18} className="text-white/50" />
              <div>
                <div className="text-sm font-semibold text-white">Quiet hours</div>
                <div className="text-[11px] text-white/40">Do not disturb until a set time</div>
              </div>
            </div>
            <button
              role="switch"
              aria-checked={draft.quiet_hours}
              onClick={() => toggle('quiet_hours')}
              className={`relative flex h-5 w-9 shrink-0 items-center rounded-full border border-white/20 p-0.5 transition-colors ${
                draft.quiet_hours ? 'bg-[#22d3ee] border-[#22d3ee]' : 'bg-white/5'
              }`}
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform ${draft.quiet_hours ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </button>
          </div>
          {draft.quiet_hours && (
            <div className="p-3 rounded-lg border border-white/[0.06] bg-white/4">
              <label className="block text-[11px] font-bold uppercase tracking-tighter text-white/40 mb-2">
                Do not disturb until
              </label>
              <input
                type="datetime-local"
                value={draft.dnd_until ? draft.dnd_until.slice(0, 16) : ''}
                onChange={(e) => setDraft((prev) => (prev ? { ...prev, dnd_until: e.target.value } : null))}
                className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-[12px] text-white placeholder:text-white/30 focus:outline-none focus:border-[#22d3ee] disabled:opacity-60"
                disabled={!draft.quiet_hours}
              />
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Settings2 size={16} className="text-white/50" />
              <div className="text-sm font-semibold text-white">Categories</div>
            </div>
            <button
              onClick={() => setDraft((prev) => (prev ? { ...prev, categories: Object.fromEntries(CATEGORIES.map((cat) => [cat, true])) } : null))}
              className="text-[11px] font-medium text-[#22d3ee] hover:text-[#67e8f9] transition-colors"
            >
              Enable all
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {CATEGORIES.map((cat) => {
              const enabled = draft.categories[cat] !== false;
              const tint = {
                leads: 'text-cyan-400',
                hot_prospects: 'text-purple-400',
                video_engagement: 'text-cyan-400',
                personalization: 'text-purple-400',
                video_production: 'text-cyan-400',
                image_production: 'text-cyan-400',
                social: 'text-purple-400',
                email_outreach: 'text-cyan-400',
                analytics: 'text-purple-400',
                workflows: 'text-cyan-400',
                account: 'text-purple-400',
                system: 'text-red-400',
              }[cat];
              return (
                <label
                  key={cat}
                  className="flex items-center justify-between p-2 rounded-md border border-white/[0.06] bg-white/4 cursor-pointer hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className={`text-sm ${enabled ? 'text-white' : 'text-white/40'}`}>{CATEGORY_LABELS[cat]}</span>
                    {enabled && <span className="h-[9px] w-[9px] rounded-full bg-white/20" />}
                  </div>
                  <button
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleCategory(cat)}
                    className={`relative flex h-4 w-7 shrink-0 items-center rounded-full border border-white/20 p-0.5 transition-colors ${
                      enabled ? 'bg-[#22d3ee] border-[#22d3ee]' : 'bg-white/5'
                    }`}
                  >
                    <span className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transform transition-transform ${enabled ? 'translate-x-3' : 'translate-x-0.5'}`} />
                  </button>
                </label>
              );
            })}
          </div>
        </section>
      </div>

      <div className="border-t border-white/[0.04] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {saved && (
          <div className="flex items-center gap-2 text-xs text-[#22d3ee]">
            <Check size={14} /> Saved
          </div>
        )}
        <div className="flex gap-2 flex-1 sm:flex-1">
          <button
            disabled={saving}
            onClick={handleSave}
            className={`flex-1 h-10 rounded-md border border-white/10 bg-white/5 text-sm font-semibold text-white/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
              saving ? 'bg-white/[0.02]' : 'hover:bg-white/10 hover:text-white'
            }`}
          >
            {saving ? 'Saving&hellip;' : 'Save changes'}
          </button>
          <button
            onClick={onClose}
            className="h-10 px-4 rounded-md border border-white/10 bg-white/5 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
