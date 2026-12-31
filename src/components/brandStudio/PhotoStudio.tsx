'use client';

import { useState, useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { panels, buttons, semantic, optionStyle } from '@/shared/styles/designTokens';
import { PHOTO_CATEGORIES, findPhotoStyle } from '@/src/lib/brandStudio/photoPresets';
import { studio, store, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { rowToBrand } from '@/src/lib/brandStudio/brandRows';
import { isUsableImageRef } from '@/src/lib/brandStudio/imageRefs';
import { photoKey, photoGenerateLabel, runPool, truncate, animateHref, PHOTO_CONCURRENCY } from '@/src/lib/brandStudio/ui';

const ASPECTS = ['1:1', '4:5', '16:9', '9:16'];
const RESOLUTIONS = ['1k', '2k', '4k'];
const DIRECTION_PLACEHOLDER = "Optional direction (e.g. 'autumn tones, single product, no humans')";

type Shot = { id: string; imageUrl: string | null; styleLabel: string; category: string; status: 'done' | 'running' | 'error'; error?: string };

const toShot = (r: any): Shot => ({ id: r.id, imageUrl: r.image_url || null, styleLabel: r.style || '', category: r.category || '', status: 'done' });

export type PhotoStudioExtras = { brandId: string; mediaUrl: string | null; label: string; styleText: string; categoryId: string };

/**
 * Open-Pomelli's Photo Studio. `brandId` scopes it to one brand (results are that brand's shots); without it the page
 * shows brand-less shots and offers an optional brand picker.
 */
export function PhotoStudio({ brandId: scopedBrandId, guard, extras }: {
  brandId?: string;
  guard?: (run: () => void) => void;
  extras?: (ctx: PhotoStudioExtras) => ReactNode;
}) {
  const scoped = !!scopedBrandId;
  const hasKey = useHasMuapiKey();
  const fileRef = useRef<HTMLInputElement>(null);
  const tmp = useRef(0);
  const [brandRows, setBrandRows] = useState<any[]>([]);
  const [brandId, setBrandId] = useState(scopedBrandId || '');
  const [categoryId, setCategoryId] = useState(PHOTO_CATEGORIES[0].id);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [aspect, setAspect] = useState('');
  const [resolution, setResolution] = useState('2k');
  const [direction, setDirection] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [running, setRunning] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shots, setShots] = useState<Shot[]>([]);

  const brand = brandRows.find((b) => b.id === brandId);
  const category = PHOTO_CATEGORIES.find((c) => c.id === categoryId)!;

  useEffect(() => {
    store.list('brand').then(setBrandRows).catch(() => {});
    if (!scoped) {
      const q = new URLSearchParams(window.location.search).get('brand_id');
      if (q) setBrandId(q);
    }
  }, [scoped]);

  useEffect(() => {
    store.list('photoshoot', brandId ? { brand_id: brandId } : {})
      .then((rows) => setShots((brandId ? rows : rows.filter((r: any) => !r.brand_id)).slice(0, 24).map(toShot)))
      .catch(() => {});
  }, [brandId]);

  const toggle = (key: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  const upload = async (file: File) => {
    setUploading(true); setError(null);
    try {
      const data: string = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
      setProductUrl((await studio('upload', { data, filename: file.name, contentType: file.type || 'image/png' })).url);
    } catch (e: any) { setError(e.message); } finally { setUploading(false); }
  };

  const generate = () => {
    if (!productUrl || selected.size === 0 || running) return;
    (guard || ((run) => run()))(async () => {
      setRunning(true); setError(null);
      const brandObj = brand ? rowToBrand(brand) : null;
      const keys = Array.from(selected);
      await runPool(keys, PHOTO_CONCURRENCY, async (key) => {
        const [catId, styleId] = key.split('/');
        const found = findPhotoStyle(catId, styleId);
        if (!found) return;
        const id = `tmp-${++tmp.current}`;
        setShots((prev) => [{ id, imageUrl: null, styleLabel: found.style.label, category: found.category.id, status: 'running' }, ...prev]);
        const swap = (next: Shot) => setShots((prev) => prev.map((s) => (s.id === id ? next : s)));
        try {
          const photo = await studio('photo', { productImageUrl: productUrl, logoUrl: brandObj?.logoUrl, brand: brandObj, category: catId, style: styleId, direction: direction.trim() || undefined, resolution, aspect: aspect || undefined });
          const saved = await store.create('photoshoot', { brand_id: brandId || undefined, style: photo.styleLabel, category: photo.category, product_url: productUrl, image_url: photo.imageUrl }).catch(() => null);
          swap({ id: saved?.id || id, imageUrl: photo.imageUrl, styleLabel: photo.styleLabel, category: found.category.id, status: 'done' });
        } catch (e: any) {
          swap({ id, imageUrl: null, styleLabel: found.style.label, category: found.category.id, status: 'error', error: String(e?.message ?? e) });
        }
      });
      setSelected(new Set());
      setRunning(false);
    });
  };

  const siteImages: string[] = (brand ? rowToBrand(brand).siteImages ?? [] : []).filter(isUsableImageRef).slice(0, 12);
  const latest = shots.find((s) => s.status === 'done' && s.imageUrl);
  const ctx: PhotoStudioExtras = { brandId, mediaUrl: latest?.imageUrl || null, label: latest?.styleLabel || 'Generated photo', styleText: latest?.styleLabel || '', categoryId };
  const brandName = brand ? (brand.brand_name || brand.url) : '';

  return (
    <div className="p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider" style={{ color: semantic.textMuted }}>Photo Studio</p>
            <h1 className="text-2xl font-bold">Product photography</h1>
            {brandId && brandName && <p className="mt-1 text-sm" style={{ color: semantic.textSecondary }}>Brand context: {brandName}</p>}
          </div>
          <div className="flex items-center gap-3">
            {!scoped && (
              <select data-help="photo brand" aria-label="Brand" value={brandId} onChange={(e) => setBrandId(e.target.value)} className="rounded-lg px-3 py-2 text-sm outline-none" style={panels.card}>
                <option value="">No brand</option>
                {brandRows.map((b) => <option key={b.id} value={b.id}>{b.brand_name || b.url}</option>)}
              </select>
            )}
            <Link href="/brand-studio" className="text-sm" style={{ color: semantic.textSecondary }}>← Home</Link>
          </div>
        </div>

        <section className="rounded-xl p-4 space-y-3" style={panels.glass}>
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Product image</p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-lg text-xs" style={{ ...panels.card, color: semantic.textMuted }}>
              {productUrl ? <img src={productUrl} alt="Product" className="h-full w-full object-contain" /> : 'No product image'}
            </div>
            <div className="space-y-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={!hasKey || uploading} className="rounded-lg px-4 py-2 text-sm disabled:opacity-50" style={buttons.ghost}>
                {uploading ? 'Uploading…' : productUrl ? 'Replace' : 'Upload product'}
              </button>
              <input ref={fileRef} data-field="product-file" type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
              <input type="url" value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="…or paste an image URL" className="block w-72 rounded-lg px-3 py-1.5 text-sm outline-none" style={panels.card} />
            </div>
          </div>
          {siteImages.length > 0 && (
            <div>
              <p className="mb-2 text-xs" style={{ color: semantic.textMuted }}>Or pick an image found on the brand's site</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {siteImages.map((u) => (
                  <button key={u} type="button" onClick={() => setProductUrl(u)} className="h-16 w-16 shrink-0 overflow-hidden rounded-lg" style={productUrl === u ? buttons.activePill : buttons.inactivePill}>
                    <img src={u} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && <p className="text-sm" style={{ color: semantic.error }}>{error}</p>}
        </section>

        <section>
          <div className="mb-2 flex flex-wrap gap-2">
            {PHOTO_CATEGORIES.map((c) => (
              <button key={c.id} type="button" data-help="photo category" data-category={c.id} onClick={() => setCategoryId(c.id)} className="rounded-lg px-4 py-2 text-sm font-medium transition" style={optionStyle(categoryId === c.id)}>{c.label}</button>
            ))}
          </div>
          <p className="mb-3 text-xs" style={{ color: semantic.textMuted }}>{category.description}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {category.styles.map((s) => {
              const key = photoKey(category.id, s.id);
              return (
                <button key={s.id} type="button" data-style={s.id} aria-pressed={selected.has(key)} data-help-name={s.label} data-help-text={s.prompt} onClick={() => toggle(key)} className="rounded-lg p-3 text-left transition" style={optionStyle(selected.has(key))}>
                  <span className="block text-sm font-semibold">{s.label}</span>
                  <span className="mt-1 block text-xs opacity-70" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{s.prompt}</span>
                  <span className="mt-1 block text-[10px] uppercase opacity-60">{s.aspect}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <textarea value={direction} onChange={(e) => setDirection(e.target.value)} rows={2} placeholder={DIRECTION_PLACEHOLDER} className="w-full rounded-lg px-3 py-2 text-sm outline-none" style={panels.card} />
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Resolution</span>
              {RESOLUTIONS.map((r) => <button key={r} type="button" data-resolution={r} onClick={() => setResolution(r)} className="rounded px-3 py-1.5 text-xs" style={optionStyle(resolution === r)}>{r}</button>)}
            </div>
            <label className="text-xs" style={{ color: semantic.textLabel }}>Aspect
              <select value={aspect} onChange={(e) => setAspect(e.target.value)} className="ml-2 rounded-lg px-2 py-1.5 outline-none" style={panels.card}>
                <option value="">Per style</option>
                {ASPECTS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
          </div>
          {!hasKey && <p className="text-sm" style={{ color: semantic.error }}>Add your MuAPI key in Settings to generate.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" data-action="generate" onClick={generate} disabled={running || !productUrl || selected.size === 0 || !hasKey} className="flex items-center gap-2 rounded-lg px-6 py-2.5 font-semibold disabled:opacity-50" style={buttons.primary}>
              {running && <Loader2 size={16} className="animate-spin" />}
              {photoGenerateLabel(!!productUrl, selected.size, running)}
            </button>
            {extras?.(ctx)}
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Results</h2>
          {shots.length === 0 ? (
            <p className="text-sm" style={{ color: semantic.textMuted }}>No shots yet. Upload a product and pick a style.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {shots.map((s) => (
                <div key={s.id} data-shot={s.id} data-status={s.status} className="overflow-hidden rounded-xl" style={panels.card}>
                  {s.status === 'done' && s.imageUrl ? (
                    <a href={s.imageUrl} target="_blank" rel="noreferrer"><img src={s.imageUrl} alt={s.styleLabel} className="aspect-square w-full object-cover" /></a>
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center p-3 text-center text-xs" style={{ color: s.status === 'error' ? semantic.error : semantic.textMuted }}>
                      {s.status === 'running' ? 'rendering…' : <span>error<br />{truncate(s.error, 100)}</span>}
                    </div>
                  )}
                  <div className="p-3 text-xs">
                    <p className="text-sm font-medium">{s.styleLabel}</p>
                    <p style={{ color: semantic.textSecondary }}>{s.category}</p>
                    {s.status === 'done' && s.imageUrl && !s.id.startsWith('tmp-') && (
                      <Link href={animateHref(s.imageUrl, 'photoshoot', s.id)} className="mt-1 inline-block" style={{ color: 'var(--color-primary)' }}>Animate →</Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
