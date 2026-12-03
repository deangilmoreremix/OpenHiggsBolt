'use client';

import { useState, useEffect } from 'react';
import { Save, Loader2, Check, Plus, X, Camera, Sparkles } from 'lucide-react';
import { panels, buttons, semantic } from '@/shared/styles/designTokens';
import { useBrandNav } from '../nav';
import { useBrandCtx } from '../brandContext';
import { PromptComposer, PromptFooter, PromptControls, PromptAction } from '../components/prompt';
import Canvas from '../components/Canvas';
import ModeBar from '../components/ModeBar';
import { store } from '@/src/lib/brandStudio/client';
import { goalLabel } from '@/src/lib/brandStudio/goals';
import PersonalizeVideoAction from '@/components/PersonalizeVideoAction';
import type { StudioPersonalizeOptions } from '@/shared/personalization/studioEntry';

type Brand = {
  id: string;
  url: string;
  brand_name: string;
  industry: string;
  tagline: string;
  value_proposition: string;
  target_audience: string;
  tone_of_voice: string;
  brand_personality: string;
  key_messages: string;
  primary_colors: string;
  secondary_colors: string;
  fonts: string;
  imagery_style: string;
  layout_style: string;
  logo_url: string;
  screenshot_url: string;
};

export default function BrandDnaView() {
  const nav = useBrandNav();
  const { refreshBrands } = useBrandCtx();
  const onBrandSaved = refreshBrands;
  const params = { id: nav.route.id };
  const [brand, setBrand] = useState<Brand | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);

  const [form, setForm] = useState({
    brand_name: '',
    industry: '',
    tagline: '',
    value_proposition: '',
    target_audience: '',
    tone_of_voice: [] as string[],
    brand_personality: [] as string[],
    key_messages: [] as string[],
    primary_colors: [] as string[],
    secondary_colors: [] as string[],
    fonts: [] as string[],
    imagery_style: '',
    layout_style: '',
    logo_url: '',
  });

  useEffect(() => {
    if (!params.id) return;
    setLoading(true);
    fetch(`/api/brand?id=${params.id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setBrand(data);
        setForm({
          brand_name: data.brand_name || '',
          industry: data.industry || '',
          tagline: data.tagline || '',
          value_proposition: data.value_proposition || '',
          target_audience: data.target_audience || '',
          tone_of_voice: (data.tone_of_voice || '').split(',').map((s) => s.trim()).filter(Boolean),
          brand_personality: (data.brand_personality || '').split(',').map((s) => s.trim()).filter(Boolean),
          key_messages: (data.key_messages || '').split(',').map((s) => s.trim()).filter(Boolean),
          primary_colors: (data.primary_colors || '').split(',').map((s) => s.trim()).filter(Boolean),
          secondary_colors: (data.secondary_colors || '').split(',').map((s) => s.trim()).filter(Boolean),
          fonts: (data.fonts || '').split(',').map((s) => s.trim()).filter(Boolean),
          imagery_style: data.imagery_style || '',
          layout_style: data.layout_style || '',
          logo_url: data.logo_url || '',
        });
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [params.id]);

  useEffect(() => {
    if (params.id) store.list('campaign', { brand_id: String(params.id) }).then(setCampaigns).catch(() => {});
  }, [params.id]);

  const update = (field: string, value: any) => setForm((prev) => ({ ...prev, [field]: value }));

  // ── Shared Personalization hand-off ──────────────────────────────────────
  // The provider is mounted ONCE by StandaloneShell (DemoPersonalizeProvider), so this
  // page only builds the hand-off payload and renders the trigger. The brand
  // screenshot is Brand Studio's own media; the trigger appears only when
  // there is one (PersonalizeStep renders nothing without `media.url`).
  const studioPersonalizeOptions: StudioPersonalizeOptions | null = brand?.screenshot_url
    ? {
        originStudio: 'brand-studio',
        studioProjectId: `${params.id} : ${brand.url || form.brand_name || 'brand'} : ${String(brand.screenshot_url).split('/').pop()}`,
        title: `${form.brand_name || 'Untitled Brand'} Brand DNA`,
        category: 'brand-studio',
        media: {
          mediaType: 'image',
          url: brand.screenshot_url,
          poster: null,
          aspectRatio: '16:9',
        },
        prompt: { text: form.tagline || form.value_proposition || brand.tagline || '' },
      }
    : null;

  const save = async () => {
    if (!params.id) return;
    setSaving(true);
    setError(null);
    try {
      const body = {
        ...form,
        tone_of_voice: form.tone_of_voice.join(', '),
        brand_personality: form.brand_personality.join(', '),
        key_messages: form.key_messages.join(', '),
        primary_colors: form.primary_colors.join(', '),
        secondary_colors: form.secondary_colors.join(', '),
        fonts: form.fonts.join(', '),
      };
      const res = await fetch(`/api/brand?id=${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setBrand(data);
      onBrandSaved?.();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Canvas composer={false}>
        <div className="flex items-center justify-center py-24" style={{ color: semantic.textSecondary }}>
          <Loader2 size={24} className="animate-spin" />
        </div>
      </Canvas>
    );
  }

  if (!brand) {
    return (
      <Canvas composer={false}>
        <div className="p-6" style={{ color: semantic.error }}>
          {error || 'Brand not found'}
        </div>
      </Canvas>
    );
  }

  return (
    <>
    <Canvas>
    <div className="p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {form.primary_colors[0] && (
              <div className="w-6 h-6 rounded-full border border-white/10" style={{ background: form.primary_colors[0] }} />
            )}
            <div>
              <p className="text-xs uppercase tracking-wider" style={{ color: semantic.textMuted }}>Brand DNA</p>
              <h1 className="text-2xl font-semibold">{form.brand_name || 'Untitled Brand'}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button data-help="new campaign" onClick={() => nav.go('new-campaign', params.id)} className="rounded-lg px-4 py-2 text-sm font-medium" style={buttons.ghost}>
              <Sparkles size={14} className="mr-1.5 inline" />
              New Campaign
            </button>
            <button data-help="brand photoshoot" onClick={() => nav.go('photo', undefined, { brand_id: String(params.id) })} className="rounded-lg px-4 py-2 text-sm font-medium" style={buttons.ghost}>
              <Camera size={14} className="mr-1.5 inline" />
              Photo Studio
            </button>
            {studioPersonalizeOptions && (
              <PersonalizeVideoAction options={studioPersonalizeOptions} className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-white/70 hover:text-white hover:border-primary/60 transition-colors">
                Personalize
              </PersonalizeVideoAction>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg text-sm" style={{ background: semantic.errorBg, border: `1px solid ${semantic.errorBorder}`, color: semantic.error }}>{error}</div>
        )}

        {brand.screenshot_url && (
          <div className="mb-8 w-full h-48 rounded-xl overflow-hidden">
            <img src={brand.screenshot_url} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            <section className="rounded-xl p-6" style={panels.glass}>
              <h2 className="text-base font-semibold mb-4">Core Identity</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Field label="Brand Name" value={form.brand_name} onChange={(v) => update('brand_name', v)} />
                <Field label="Industry" value={form.industry} onChange={(v) => update('industry', v)} />
                <Field label="Tagline" value={form.tagline} onChange={(v) => update('tagline', v)} />
              </div>
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>Value Proposition</label>
                <textarea data-help="brand dna field" aria-label="value proposition" value={form.value_proposition} onChange={(e) => update('value_proposition', e.target.value)} rows={3} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
              </div>
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>Target Audience</label>
                <textarea data-help="brand dna field" aria-label="target audience" value={form.target_audience} onChange={(e) => update('target_audience', e.target.value)} rows={2} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
              </div>
            </section>

            <section className="rounded-xl p-6" style={panels.glass}>
              <h2 className="text-base font-semibold mb-4">Voice & Personality</h2>
              <div className="grid grid-cols-1 xl:grid-cols-3 md:grid-cols-2 gap-6">
                <ChipEditor label="Tone of Voice" values={form.tone_of_voice} onChange={(v) => update('tone_of_voice', v)} />
                <ChipEditor label="Personality" values={form.brand_personality} onChange={(v) => update('brand_personality', v)} />
                <ChipEditor label="Key Messages" values={form.key_messages} onChange={(v) => update('key_messages', v)} />
              </div>
            </section>
          </div>

          <div className="space-y-8">
            <section className="rounded-xl p-6" style={panels.glass}>
              <h2 className="text-base font-semibold mb-4">Colors</h2>
              <ColorList label="Primary" values={form.primary_colors} onChange={(v) => update('primary_colors', v)} />
              <ColorList label="Secondary" values={form.secondary_colors} onChange={(v) => update('secondary_colors', v)} />
            </section>

            <section className="rounded-xl p-6" style={panels.glass}>
              <ChipEditor label="Fonts" values={form.fonts} onChange={(v) => update('fonts', v)} />
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>Imagery Style</label>
                <input data-help="brand dna field" aria-label="Imagery style" value={form.imagery_style} onChange={(e) => update('imagery_style', e.target.value)} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
              </div>
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>Layout Style</label>
                <input data-help="brand dna field" aria-label="Layout style" data-field="layout_style" value={form.layout_style} onChange={(e) => update('layout_style', e.target.value)} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
              </div>
              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>Logo URL</label>
                <input data-field="logo_url" data-help="brand logo url" value={form.logo_url} onChange={(e) => update('logo_url', e.target.value)} placeholder="https://…/logo.png" className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
                <p className="mt-1 text-[11px]" style={{ color: semantic.textMuted }}>PNG, JPG or WebP logos are used as a reference when generating creatives; SVG logos are shown but skipped.</p>
                {form.logo_url && <img src={form.logo_url} alt="logo" className="mt-3 max-h-24 object-contain" />}
              </div>
            </section>
          </div>
        </div>

        {campaigns.length > 0 && (
          <section className="mt-8 rounded-xl p-6" style={panels.glass}>
            <h2 className="text-base font-semibold mb-4">Past Campaigns</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {campaigns.map((c) => (
                <button key={c.id} data-help="campaign concept" onClick={() => nav.go('campaign', c.id)} className="rounded-lg p-4 block text-left" style={panels.card}>
                  <p className="font-medium">{goalLabel(c.goal)}</p>
                  <p className="text-xs mt-1" style={{ color: semantic.textMuted }}>{(c.concepts || []).length} concepts · {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}</p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
    </Canvas>
    <PromptComposer>
      <PromptFooter className="!border-t-0 !pt-0">
        <PromptControls><ModeBar /></PromptControls>
        <PromptAction data-help="save brand dna" onClick={save} disabled={saving}>
          {saving ? <Loader2 size={16} className="animate-spin" /> : saved ? <Check size={16} /> : <Save size={16} />}
          {saved ? 'Saved' : 'Save Brand DNA'}
        </PromptAction>
      </PromptFooter>
    </PromptComposer>
    </>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: semantic.textLabel }}>{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} data-help="brand dna field" className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
    </div>
  );
}

function ChipEditor({ label, values, onChange }: { label: string; values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setDraft('');
  };
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: semantic.textLabel }}>{label}</label>
      <div className="flex flex-wrap gap-2 mb-3">
        {values.map((v, i) => (
          <span key={`${v}-${i}`} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs" style={buttons.inactivePill}>
            {v}
            <button data-help="remove item" aria-label="Remove" onClick={() => onChange(values.filter((_, j) => j !== i))} style={{ color: semantic.textMuted }}><X size={12} /></button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Add..." aria-label={`Add ${label}`} data-help="add item" className="min-w-0 flex-1 rounded-lg px-3 py-1.5 text-sm outline-none" style={panels.card} />
        <button data-help="add item" aria-label="Add" onClick={add} className="px-3 py-1.5 rounded-lg" style={buttons.ghost}><Plus size={16} /></button>
      </div>
    </div>
  );
}

function ColorList({ label, values, onChange }: { label: string; values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('#');
  const add = () => {
    const v = draft.trim();
    if (!/^#[0-9a-f]{6}$/i.test(v)) return;
    if (values.includes(v)) return;
    onChange([...values, v]);
    setDraft('#');
  };
  return (
    <div className="mb-4">
      <label className="block text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: semantic.textLabel }}>{label}</label>
      <div className="flex flex-wrap gap-2 mb-2">
        {values.map((c, i) => (
          <div key={`${c}-${i}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5" style={panels.card}>
            <input type="color" data-help="brand colors" aria-label="Pick colour" value={c} onChange={(e) => onChange(values.map((x, j) => j === i ? e.target.value : x))} className="h-6 w-6 rounded border-0 bg-transparent p-0 cursor-pointer" />
            <span className="text-xs font-mono">{c}</span>
            <button data-help="remove item" aria-label="Remove" onClick={() => onChange(values.filter((_, j) => j !== i))} style={{ color: semantic.textMuted }}><X size={12} /></button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input type="color" data-help="brand colors" aria-label="Pick colour" value={draft} onChange={(e) => setDraft(e.target.value)} className="h-9 w-12 rounded cursor-pointer border-0 bg-transparent p-1" style={panels.card} />
        <input data-help="brand colors" aria-label="Hex colour" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} className="min-w-0 flex-1 rounded-lg px-3 py-1.5 text-sm font-mono outline-none" style={panels.card} />
        <button data-help="add item" aria-label="Add" onClick={add} className="px-3 py-1.5 rounded-lg" style={buttons.ghost}><Plus size={16} /></button>
      </div>
    </div>
  );
}
