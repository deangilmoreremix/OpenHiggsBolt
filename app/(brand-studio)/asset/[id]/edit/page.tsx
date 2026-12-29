'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { panels, buttons, semantic, optionStyle } from '@/shared/styles/designTokens';
import { findPlatform } from '@/src/lib/brandStudio/platforms';
import { studio, store, loadBrand, normalizeConcept, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { POSITIONS, SIZES, ALIGNS, defaultLayout, positionStyle, type Layout, type BlockKey } from '@/src/lib/brandStudio/layout';
import { fontOptions, defaultFontFamily, paletteSwatches, blockStyle, animateHref, HEX_PLACEHOLDER } from '@/src/lib/brandStudio/ui';

const BLOCKS: { key: BlockKey; label: string }[] = [
  { key: 'headline', label: 'Headline' },
  { key: 'body', label: 'Body' },
  { key: 'cta', label: 'CTA' },
];

export default function AssetEditPage() {
  const params = useParams();
  const hasKey = useHasMuapiKey();
  const [asset, setAsset] = useState<any>(null);
  const [brand, setBrand] = useState<any>(null);
  const [concept, setConcept] = useState<any>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [active, setActive] = useState<BlockKey>('headline');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    (async () => {
      try {
        const a = await store.get('asset', String(params.id));
        setAsset(a);
        setImageUrl(a.image_url || '');
        const b = a.brand_id ? await loadBrand(a.brand_id).catch(() => null) : null;
        setBrand(b);
        const fontFamily = defaultFontFamily(b?.fonts);
        const base = defaultLayout(a.headline || '', a.body || '', a.cta || '', fontFamily, b?.primaryColors?.[0]);
        const saved = a.canvas_data?.layout;
        setLayout(saved ? { headline: { ...base.headline, ...saved.headline }, body: { ...base.body, ...saved.body }, cta: { ...base.cta, ...saved.cta } } : base);
        if (a.campaign_id) {
          const c = await store.get('campaign', a.campaign_id).catch(() => null);
          if (c) setConcept(normalizeConcept((c.concepts || [])[a.concept_index] || {}));
        }
      } catch (e: any) { setError(e.message); }
      setLoading(false);
    })();
  }, [params.id]);

  const patch = (key: BlockKey, p: Record<string, unknown>) => setLayout((l) => (l ? { ...l, [key]: { ...l[key], ...p } } : l));

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name); setError(null);
    try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  // The new picture is saved straight away (as upstream does); text and layout still wait for Save.
  const persistImage = async (url: string) => {
    setImageUrl(url);
    await store.update('asset', String(params.id), { image_url: url });
  };

  const regenerate = (noText: boolean) => run(noText ? 'clean' : 'swap', async () => {
    if (!brand || !concept) throw new Error('Brand or concept not available for this asset.');
    const r = await studio('regenerate-image', { brand, concept, platform: asset.platform, headline: layout?.headline.text || '', noText });
    await persistImage(r.imageUrl);
  });

  const upload = (file: File) => run('upload', async () => {
    const data: string = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
    const r = await studio('upload', { data, filename: file.name, contentType: file.type || 'image/png' });
    await persistImage(r.url);
  });

  const save = () => run('save', async () => {
    if (!layout) return;
    await store.update('asset', String(params.id), {
      headline: layout.headline.text, body: layout.body.text, cta: layout.cta.text, image_url: imageUrl,
      canvas_data: { ...(asset?.canvas_data || {}), layout },
    });
    setSaved(true);
  });

  if (loading || !layout) {
    return (
      <div className="flex items-center justify-center py-24" style={{ color: error ? semantic.error : semantic.textSecondary }}>
        {error || <Loader2 size={24} className="animate-spin" />}
      </div>
    );
  }

  const platform = findPlatform(asset?.platform || '');
  const block = layout[active];
  const swatches = paletteSwatches(brand?.primaryColors, brand?.secondaryColors);
  const bgSwatches = paletteSwatches(brand?.primaryColors, brand?.secondaryColors, true);
  const disabled = !!busy;
  const topBtn = 'px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 disabled:opacity-50';

  return (
    <div className="p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          {asset?.campaign_id
            ? <Link href={`/campaign/${asset.campaign_id}`} className="text-sm" style={{ color: semantic.textSecondary }}>← Back to campaign</Link>
            : <Link href="/brand-studio" className="text-sm" style={{ color: semantic.textSecondary }}>← Back to campaign</Link>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-action="swap" disabled={!hasKey || disabled} onClick={() => regenerate(false)} className={topBtn} style={buttons.ghost}>
              {busy === 'swap' ? 'Regenerating…' : 'Swap image'}
            </button>
            <button type="button" data-action="clean" title="Generate a clean background with no baked-in text" disabled={!hasKey || disabled} onClick={() => regenerate(true)} className={topBtn} style={buttons.ghost}>
              {busy === 'clean' ? 'Regenerating…' : 'Clean background'}
            </button>
            <label className={topBtn} style={{ ...buttons.ghost, cursor: !hasKey || disabled ? 'not-allowed' : 'pointer', opacity: !hasKey || disabled ? 0.5 : 1 }}>
              {busy === 'upload' ? 'Uploading…' : 'Upload image'}
              <input data-action="upload" type="file" accept="image/*" hidden disabled={!hasKey || disabled} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
            </label>
            {imageUrl && <Link href={animateHref(imageUrl, 'asset', String(params.id))} className={topBtn} style={buttons.ghost}>Animate →</Link>}
            <button type="button" data-action="save" onClick={save} disabled={disabled} className="px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50" style={buttons.primary}>
              {busy === 'save' ? 'Saving…' : 'Save'}
            </button>
            <span data-status className="text-xs" style={{ color: error ? semantic.error : saved ? semantic.success : semantic.textMuted }}>
              {error || (saved ? 'Saved' : 'Edit, then save.')}
            </span>
          </div>
        </div>
        {!hasKey && <p className="mb-3 text-xs" style={{ color: semantic.textMuted }}>Add your MuAPI key in Settings to swap, clean or upload images.</p>}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
          <div>
            <div data-preview className="relative mx-auto w-full overflow-hidden rounded-xl" style={{ aspectRatio: `${platform.width} / ${platform.height}`, maxHeight: '75vh', background: 'var(--bg-card)', containerType: 'inline-size' }}>
              {imageUrl && <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-2 p-[5%]">
                {POSITIONS.map((pos) => (
                  <div key={pos} className="flex flex-col gap-1.5" style={positionStyle(pos)}>
                    {BLOCKS.filter((b) => layout[b.key].position === pos && layout[b.key].text).map((b) => (
                      <span key={b.key} data-block={b.key} onClick={() => setActive(b.key)} style={blockStyle(b.key, layout[b.key], active === b.key)}>
                        {layout[b.key].text}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-2 text-center text-xs" style={{ color: semantic.textMuted }}>{platform.label} · {platform.width}×{platform.height}</p>
          </div>

          <aside className="space-y-4">
            <div className="flex gap-2">
              {BLOCKS.map((b) => (
                <button key={b.key} data-tab={b.key} onClick={() => setActive(b.key)} className="flex-1 rounded-lg px-3 py-2 text-sm font-medium" style={optionStyle(active === b.key)}>{b.label}</button>
              ))}
            </div>
            <div className="rounded-xl p-4 space-y-3" style={panels.glass}>
              <Label>Text</Label>
              <textarea data-field="text" value={block.text} onChange={(e) => patch(active, { text: e.target.value })} rows={2} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
              <Label>Position</Label>
              <div className="grid grid-cols-3 gap-1">
                {POSITIONS.map((p) => (
                  <button key={p} data-pos={p} onClick={() => patch(active, { position: p })} className="rounded px-1 py-1.5 text-[10px]" style={optionStyle(block.position === p)}>{p.replace('-', ' ')}</button>
                ))}
              </div>
              <Label>Size</Label>
              <div className="flex gap-1">
                {SIZES.map((s) => <button key={s} onClick={() => patch(active, { size: s })} className="flex-1 rounded px-2 py-1.5 text-xs capitalize" style={optionStyle(block.size === s)}>{s}</button>)}
              </div>
              <Label>Align</Label>
              <div className="flex gap-1">
                {ALIGNS.map((a) => <button key={a} onClick={() => patch(active, { align: a })} className="flex-1 rounded px-2 py-1.5 text-xs capitalize" style={optionStyle(block.align === a)}>{a}</button>)}
              </div>
              <Label>Color</Label>
              <ColorPicker value={block.color} swatches={swatches} onChange={(v) => patch(active, { color: v })} />
              <Label>Background</Label>
              <ColorPicker value={block.bg || ''} swatches={bgSwatches} placeholder="(none)" onChange={(v) => patch(active, { bg: v.trim() || null })} />
              <Label>Font</Label>
              <select data-field="font" value={block.fontFamily} onChange={(e) => patch(active, { fontFamily: e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={panels.card}>
                {fontOptions(brand?.fonts, block.fontFamily).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>{children}</label>;
}

/** Palette swatches (empty value = "none"), a native colour input and a free hex text input. */
function ColorPicker({ value, swatches, onChange, placeholder = HEX_PLACEHOLDER }: { value: string; swatches: string[]; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((c) => (
          <button key={c || 'none'} type="button" data-swatch={c || 'none'} title={c || 'none'} aria-label={c || 'none'} onClick={() => onChange(c)}
            className="h-6 w-6 rounded-full"
            style={{
              background: c ? c : `linear-gradient(135deg, transparent 45%, ${semantic.error} 45%, ${semantic.error} 55%, transparent 55%)`,
              border: `2px solid ${c.toLowerCase() === value.toLowerCase() ? 'var(--color-primary)' : 'var(--border-color)'}`,
            }} />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value)} className="h-8 w-12 rounded border-0 bg-transparent p-1 cursor-pointer" />
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="flex-1 rounded px-2 py-1 text-xs font-mono outline-none" style={panels.card} />
      </div>
    </div>
  );
}
