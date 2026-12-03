'use client';

import { useState, useEffect, useRef } from 'react';
import { Upload, Download, Loader2, Film, Camera, LayoutGrid, Sparkles, Image as ImageIcon } from 'lucide-react';
import {
  PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction, PromptAspectRatioIcon, PromptQualityIcon,
  promptMediaButtonClassName, PROMPT_MEDIA_PREVIEW_CLASS,
} from '../components/prompt';
import { useSmartVideoAccess, ENTITLEMENTS } from '@/access/SmartVideoAccessProvider';
import PersonalizeVideoAction from '@/components/PersonalizeVideoAction';
import type { StudioPersonalizeOptions } from '@/shared/personalization/studioEntry';
import { PHOTO_CATEGORIES, findPhotoStyle } from '@/src/lib/brandStudio/photoPresets';
import { studio, store, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { rowToBrand } from '@/src/lib/brandStudio/brandRows';
import { isUsableImageRef } from '@/src/lib/brandStudio/imageRefs';
import { useBrandNav } from '../nav';
import { useBrandCtx } from '../brandContext';
import BrandHero from '../components/BrandHero';
import Canvas from '../components/Canvas';
import ModeBar from '../components/ModeBar';
import PopoverSelect from '../components/PopoverSelect';

const ASPECTS = ['1:1', '4:5', '16:9', '9:16'];
const RESOLUTIONS = ['1k', '2k', '4k'];

export default function PhotoView() {
  const nav = useBrandNav();
  const { activeBrandId, setActiveBrandId, gen } = useBrandCtx();
  const { requireEntitlement } = useSmartVideoAccess();
  const hasKey = useHasMuapiKey();
  const fileRef = useRef<HTMLInputElement>(null);
  const [brandRows, setBrandRows] = useState<any[]>([]);
  const [categoryId, setCategoryId] = useState(PHOTO_CATEGORIES[0].id);
  const [styleId, setStyleId] = useState('');
  const [aspect, setAspect] = useState('');
  const [resolution, setResolution] = useState('2k');
  const [direction, setDirection] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);

  const brandId = activeBrandId ?? '';
  const brand = brandRows.find((b) => b.id === brandId);
  const category = PHOTO_CATEGORIES.find((c) => c.id === categoryId)!;
  const found = styleId ? findPhotoStyle(categoryId, styleId) : null;

  useEffect(() => {
    store.list('brand').then(setBrandRows).catch(() => {});
  }, []);

  useEffect(() => {
    const preset = nav.route.query?.brand_id;
    if (preset) setActiveBrandId(preset);
  }, [nav.route.query?.brand_id, setActiveBrandId]);

  useEffect(() => {
    setResult(null);
    store.list('photoshoot', brandId ? { brand_id: brandId } : {}).then((rows) => setHistory(brandId ? rows : rows.filter((r: any) => !r.brand_id))).catch(() => {});
  }, [brandId]);

  const upload = async (file: File) => {
    setUploading(true); setError(null);
    try {
      const data: string = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
      const r = await studio('upload', { data, filename: file.name, contentType: file.type || 'image/png' });
      setProductUrl(r.url);
    } catch (e: any) { setError(e.message); } finally { setUploading(false); }
  };

  const generate = () => {
    if (!styleId || !productUrl || loading) return;
    requireEntitlement(ENTITLEMENTS.SMARTVIDEO_GO, async () => {
      setLoading(true); setResult(null); setError(null);
      gen.start();
      try {
        const brandObj = brand ? rowToBrand(brand) : null;
        const photo = await studio('photo', { productImageUrl: productUrl, logoUrl: brandObj?.logoUrl, brand: brandObj, category: categoryId, style: styleId, direction, resolution, aspect: aspect || undefined });
        const saved = await store.create('photoshoot', { brand_id: brandId || undefined, style: photo.styleLabel, category: photo.category, product_url: productUrl, image_url: photo.imageUrl }).catch(() => null);
        setResult({ ...photo, id: saved?.id });
        if (saved) setHistory((h) => [saved, ...h]);
        gen.complete({ url: photo.imageUrl });
      } catch (err: any) { setError(err.message); gen.error(err.message); } finally { gen.end(); setLoading(false); }
    });
  };

  const siteImages: string[] = (brand ? rowToBrand(brand).siteImages ?? [] : []).filter(isUsableImageRef).slice(0, 12);

  const sourceMediaUrl = result?.imageUrl || history[0]?.image_url || null;
  const sourceLabel = result ? result.styleLabel : (history[0]?.style || 'Generated photo');
  const studioPersonalizeOptions: StudioPersonalizeOptions | null = sourceMediaUrl
    ? {
        originStudio: 'photo-studio',
        studioProjectId: `${brandId || 'no-brand'} : ${categoryId} : ${sourceMediaUrl.split('/').pop()}`,
        title: sourceLabel,
        category: 'photo-studio',
        media: { mediaType: 'image', url: sourceMediaUrl, poster: null, aspectRatio: '1:1' },
        prompt: { text: found?.style.label || sourceLabel },
      }
    : null;

  const hasResults = !!result || history.length > 0;

  return (
    <>
      <Canvas>
        {!hasResults ? (
          <BrandHero title="Photo Studio" subtitle={`Place your product in 30 studio-grade scenes — ${PHOTO_CATEGORIES.length} categories × 5 styles. Add a product photo, pick a look, and shoot.`} />
        ) : (
          <div className="p-4 sm:p-6">
            {result && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 mb-8">
                <h3 className="text-lg font-semibold mb-4">{result.styleLabel} · {result.category}</h3>
                <img src={result.imageUrl} alt={result.styleLabel} className="max-h-96 mx-auto rounded-xl" />
                <div className="mt-4 flex flex-wrap gap-2 justify-center">
                  <a href={result.imageUrl} target="_blank" rel="noreferrer" className="px-4 py-2 rounded-full border border-white/10 text-sm font-medium flex items-center gap-2 hover:bg-white/5"><Download size={14} /> Open</a>
                  {result.id && <button data-help="animate photoshoot" onClick={() => nav.go('animate', undefined, { photoshoot_id: String(result.id) })} className="px-4 py-2 rounded-full border border-white/10 text-sm font-medium flex items-center gap-2 hover:bg-white/5"><Film size={14} /> Animate</button>}
                  {studioPersonalizeOptions && (
                    <PersonalizeVideoAction options={studioPersonalizeOptions} className="px-4 py-2 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 text-sm font-bold text-white/70 hover:text-white hover:border-primary/60 transition-colors">
                      Personalize
                    </PersonalizeVideoAction>
                  )}
                </div>
              </div>
            )}
            {history.length > 0 && (
              <>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">Recent photoshoots</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {history.map((h) => (
                    <div key={h.id} className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
                      {h.image_url && <img src={h.image_url} alt={h.style} className="w-full aspect-square object-cover" />}
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{h.style}</p>
                          <p className="text-xs text-white/50 truncate">{h.category}</p>
                        </div>
                        <button data-help="animate photoshoot" onClick={() => nav.go('animate', undefined, { photoshoot_id: String(h.id) })} className="text-xs flex items-center gap-1 text-[#22d3ee] shrink-0"><Film size={12} /> Animate</button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </Canvas>

      <PromptComposer>
        <div className="flex flex-col gap-3">
          {error && <div role="alert" className="text-xs text-red-400">{error}</div>}
          {!hasKey && <div className="text-xs text-white/40">Add your MuAPI key in Settings to generate.</div>}
          <div className="flex items-start gap-2.5">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={!hasKey || uploading} aria-label="Upload product photo" data-help="product photo" className={promptMediaButtonClassName({ active: !!productUrl, className: 'disabled:opacity-40' })}>
              {uploading ? <Loader2 size={16} className="animate-spin" /> : productUrl ? <img src={productUrl} alt="" className={`${PROMPT_MEDIA_PREVIEW_CLASS} object-cover`} /> : <Upload size={16} className="opacity-60" />}
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <PromptTextarea value={direction} onChange={(e) => setDirection(e.target.value)} placeholder="Extra direction (optional) — then pick a look and shoot" aria-label="Extra direction" data-help="photo direction" />
              <input type="url" value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="…or paste a product image URL" aria-label="Product image URL" data-help="product image url" className="w-full bg-transparent text-xs text-white/60 placeholder:text-white/20 focus:outline-none" />
            </div>
          </div>
          {siteImages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
              <span className="text-[11px] text-white/30 shrink-0 flex items-center gap-1"><ImageIcon size={12} /> From site</span>
              {siteImages.map((u) => (
                <button key={u} data-help="site image" aria-label="Use site image" onClick={() => setProductUrl(u)} className={`h-10 w-10 shrink-0 overflow-hidden rounded-full border ${productUrl === u ? 'border-[#22d3ee]/60' : 'border-white/10'}`}>
                  <img src={u} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <PromptFooter>
            <PromptControls>
              <ModeBar />
              <PopoverSelect compact title="Category" help="photo category" icon={<LayoutGrid size={14} className="opacity-60" />} label={category.label} value={categoryId}
                onChange={(v) => { setCategoryId(v); setStyleId(''); setAspect(''); }}
                options={PHOTO_CATEGORIES.map((c) => ({ value: c.id, label: c.label, description: c.description }))} />
              <PopoverSelect compact title="Style" help="photo style" icon={<Sparkles size={14} className="opacity-60" />} label={found?.style.label || 'Choose style'} value={styleId}
                onChange={(v) => { setStyleId(v); setAspect(''); }}
                options={category.styles.map((s) => ({ value: s.id, label: s.label, description: s.aspect }))} />
              <PopoverSelect compact title="Aspect ratio" help="aspect ratio" icon={<PromptAspectRatioIcon />} label={aspect || found?.style.aspect || 'Aspect'} value={aspect}
                onChange={setAspect} options={ASPECTS.map((a) => ({ value: a, label: a }))} />
              <PopoverSelect compact title="Resolution" help="resolution" icon={<PromptQualityIcon />} label={resolution.toUpperCase()} value={resolution}
                onChange={setResolution} options={RESOLUTIONS.map((r) => ({ value: r, label: r.toUpperCase() }))} />
            </PromptControls>
            <PromptAction data-help="shoot" onClick={generate} disabled={loading || !styleId || !productUrl || !hasKey}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
              Shoot
            </PromptAction>
          </PromptFooter>
        </div>
      </PromptComposer>
    </>
  );
}
