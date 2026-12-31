'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { panels, buttons, semantic } from '@/shared/styles/designTokens';
import Link from 'next/link';
import { store } from '@/src/lib/brandStudio/client';
import { rowToBrand, splitCsv } from '@/src/lib/brandStudio/brandRows';
import { ChipEditor, LinesEditor, SwatchEditor, FieldLabel } from '@/src/components/brandStudio/editors';
import { goalLabel } from '@/src/lib/brandStudio/goals';
import { PersonalizeToolbarAction } from '@/components/PersonalizeVideoAction';
import { VideoPageButton } from '@/components/VideoPageStep';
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

type Form = {
  brand_name: string; industry: string; tagline: string; value_proposition: string; target_audience: string;
  tone_of_voice: string[]; brand_personality: string[]; key_messages: string[]; primary_colors: string[]; secondary_colors: string[]; fonts: string[];
  imagery_style: string; layout_style: string; logo_url: string;
};

const EMPTY_FORM: Form = {
  brand_name: '', industry: '', tagline: '', value_proposition: '', target_audience: '',
  tone_of_voice: [], brand_personality: [], key_messages: [], primary_colors: [], secondary_colors: [], fonts: [],
  imagery_style: '', layout_style: '', logo_url: '',
};

const formFromRow = (d: any): Form => ({
  brand_name: d.brand_name || '', industry: d.industry || '', tagline: d.tagline || '',
  value_proposition: d.value_proposition || '', target_audience: d.target_audience || '',
  tone_of_voice: splitCsv(d.tone_of_voice), brand_personality: splitCsv(d.brand_personality), key_messages: splitCsv(d.key_messages),
  primary_colors: splitCsv(d.primary_colors), secondary_colors: splitCsv(d.secondary_colors), fonts: splitCsv(d.fonts),
  imagery_style: d.imagery_style || '', layout_style: d.layout_style || '', logo_url: d.logo_url || '',
});

export default function BrandPage() {
  const params = useParams();
  const id = String(params.id || '');
  const [brand, setBrand] = useState<Brand | null>(null);
  const [source, setSource] = useState<'store' | 'legacy'>('store');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [form, setForm] = useState<Form>(EMPTY_FORM);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    (async () => {
      try {
        // Brands created with a MuAPI key live in the owner-scoped store; older ones in the in-memory /api/brand.
        let row: any = await store.get('brand', id).catch(() => null);
        if (row) setSource('store');
        else {
          const r = await fetch(`/api/brand?id=${id}`);
          row = await r.json();
          if (!r.ok || row.error) throw new Error(row.error?.message || row.error || 'Brand not found');
          setSource('legacy');
        }
        setBrand(row);
        setForm(formFromRow(row));
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    if (id) store.list('campaign', { brand_id: id }).then((rows) => setCampaigns(rows.slice(0, 10))).catch(() => {});
  }, [id]);

  const update = <K extends keyof Form>(field: K, value: Form[K]) => setForm((prev) => ({ ...prev, [field]: value }));

  // The Personalization provider is mounted once in app/(brand-studio)/layout.tsx; this page only builds the hand-off payload.
  const studioPersonalizeOptions: StudioPersonalizeOptions = {
    originStudio: 'brand-studio',
    studioProjectId: `${id} : ${brand?.url || form.brand_name || 'brand'} : ${String(brand?.screenshot_url || 'no-screenshot').split('/').pop()}`,
    title: `${form.brand_name || 'Untitled Brand'} Brand DNA`,
    category: 'brand-studio',
    media: { mediaType: 'image', url: brand?.screenshot_url || null, poster: null, aspectRatio: '16:9' },
    prompt: { text: form.tagline || form.value_proposition || brand?.tagline || '' },
  };

  const save = async () => {
    if (!id) return;
    setSaving(true);
    setError(null);
    try {
      if (source === 'store') {
        const current = rowToBrand(await store.get('brand', id));
        const next = await store.update('brand', id, {
          ...current,
          brandName: form.brand_name, industry: form.industry, tagline: form.tagline, valueProposition: form.value_proposition,
          targetAudience: form.target_audience, toneOfVoice: form.tone_of_voice, brandPersonality: form.brand_personality,
          keyMessages: form.key_messages, primaryColors: form.primary_colors, secondaryColors: form.secondary_colors, fonts: form.fonts,
          imageryStyle: form.imagery_style, layoutStyle: form.layout_style, logoUrl: form.logo_url,
        });
        setBrand(next);
      } else {
        const res = await fetch(`/api/brand?id=${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            tone_of_voice: form.tone_of_voice.join(', '), brand_personality: form.brand_personality.join(', '), key_messages: form.key_messages.join(', '),
            primary_colors: form.primary_colors.join(', '), secondary_colors: form.secondary_colors.join(', '), fonts: form.fonts.join(', '),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Save failed');
        setBrand(data);
      }
      setSaved(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24" style={{ color: semantic.textSecondary }}>
        <Loader2 size={24} className="animate-spin" />
      </div>
    );
  }

  if (!brand) {
    return (
      <div className="p-6" style={{ color: semantic.error }}>
        {error || 'Brand not found'}
      </div>
    );
  }

  const status = error ? { text: error, color: semantic.error } : saved ? { text: 'Saved', color: semantic.success } : { text: 'Edit any field, then save.', color: semantic.textMuted };
  const text = (label: string, field: 'brand_name' | 'industry' | 'tagline' | 'imagery_style' | 'layout_style' | 'logo_url') => (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <input data-field={field} value={form[field]} onChange={(e) => update(field, e.target.value)} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
    </div>
  );
  const area = (label: string, field: 'value_proposition' | 'target_audience') => (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <textarea data-field={field} value={form[field]} onChange={(e) => update(field, e.target.value)} rows={2} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
    </div>
  );

  return (
    <div className="p-6 pb-28">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {form.logo_url && <img src={form.logo_url} alt="logo" className="h-12 w-12 rounded-lg object-contain" style={{ background: '#ffffff' }} />}
            <div>
              <h1 className="text-2xl font-semibold">{form.brand_name || brand.url}</h1>
              <p className="text-sm" style={{ color: semantic.textMuted }}>{brand.url}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PersonalizeToolbarAction options={studioPersonalizeOptions} className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-white/70 hover:text-white hover:border-primary/60 transition-colors">
              Personalize
            </PersonalizeToolbarAction>
            <VideoPageButton mediaUrl={brand?.screenshot_url} title={`${form.brand_name || 'Untitled Brand'} Brand DNA`} studio="brand-studio" className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-white/70 hover:text-white hover:border-primary/60 transition-colors" />
            <Link href="/brand-studio" className="text-sm" style={{ color: semantic.textSecondary }}>← New</Link>
          </div>
        </div>

        <section className="rounded-xl p-6 space-y-4" style={panels.glass}>
          <h2 className="text-base font-semibold">Identity</h2>
          {text('Brand name', 'brand_name')}
          {text('Industry', 'industry')}
          {text('Tagline', 'tagline')}
          {area('Value proposition', 'value_proposition')}
          {area('Target audience', 'target_audience')}
          {text('Imagery style', 'imagery_style')}
          {text('Layout style', 'layout_style')}
          {text('Logo URL', 'logo_url')}
        </section>

        <section className="rounded-xl p-6 space-y-6" style={panels.glass}>
          <h2 className="text-base font-semibold">Voice</h2>
          <ChipEditor label="Tone of voice" values={form.tone_of_voice} onChange={(v) => update('tone_of_voice', v)} />
          <ChipEditor label="Brand personality" values={form.brand_personality} onChange={(v) => update('brand_personality', v)} />
        </section>

        <section className="rounded-xl p-6" style={panels.glass}>
          <h2 className="text-base font-semibold mb-4">Key messages</h2>
          <LinesEditor label="Key messages" values={form.key_messages} onChange={(v) => update('key_messages', v)} />
        </section>

        <section className="rounded-xl p-6" style={panels.glass}>
          <h2 className="text-base font-semibold mb-4">Palette</h2>
          <SwatchEditor label="Primary" values={form.primary_colors} onChange={(v) => update('primary_colors', v)} />
          <SwatchEditor label="Secondary" values={form.secondary_colors} onChange={(v) => update('secondary_colors', v)} />
        </section>

        <section className="rounded-xl p-6" style={panels.glass}>
          <h2 className="text-base font-semibold mb-4">Fonts</h2>
          <ChipEditor label="Detected fonts" values={form.fonts} onChange={(v) => update('fonts', v)} />
        </section>

        {brand.screenshot_url && (
          <section className="rounded-xl p-6" style={panels.glass}>
            <h2 className="text-base font-semibold mb-4">Screenshot</h2>
            <img src={brand.screenshot_url} alt="site" className="w-full rounded-lg" />
          </section>
        )}

        {campaigns.length > 0 && (
          <section className="rounded-xl p-6" style={panels.glass}>
            <h2 className="text-base font-semibold mb-4">Past campaigns</h2>
            <div className="space-y-2">
              {campaigns.map((c) => (
                <Link key={c.id} href={`/campaign/${c.id}`} className="flex items-center justify-between gap-4 rounded-lg px-4 py-3 text-sm" style={panels.card}>
                  <span>{goalLabel(c.goal)}{c.direction ? ` — ${c.direction}` : ''}</span>
                  <span className="text-xs" style={{ color: semantic.textMuted }}>{c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 px-6 py-3" style={{ ...panels.subHeader, background: 'var(--bg-panel)' }}>
        <span data-status className="text-sm" style={{ color: status.color }}>{status.text}</span>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} disabled={saving} className="rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50" style={buttons.primary}>
            {saving ? 'Saving…' : 'Save DNA'}
          </button>
          <Link href={`/brand/${id}/photo-studio`} className="rounded-lg px-4 py-2 text-sm font-medium" style={buttons.ghost}>Photo Studio →</Link>
          <Link href={`/brand/${id}/campaigns/new`} className="rounded-lg px-4 py-2 text-sm font-medium" style={buttons.ghost}>Generate campaign →</Link>
        </div>
      </div>
    </div>
  );
}
