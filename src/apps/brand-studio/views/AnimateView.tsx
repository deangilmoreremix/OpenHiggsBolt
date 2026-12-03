'use client';

import { useState, useEffect, useRef } from 'react';
import { Film, Loader2, Upload, Layers } from 'lucide-react';
import {
  PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction, PromptDurationIcon, PromptQualityIcon,
  promptMediaButtonClassName, PROMPT_MEDIA_PREVIEW_CLASS,
} from '../components/prompt';
import { studio, store, waitForVideo, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { DURATION_RANGE, RESOLUTIONS, SOURCE_PROMPTS, type SourceType } from '@/src/lib/brandStudio/animate';
import { useBrandNav } from '../nav';
import { useBrandCtx } from '../brandContext';
import BrandHero from '../components/BrandHero';
import Canvas from '../components/Canvas';
import ModeBar from '../components/ModeBar';
import PopoverSelect from '../components/PopoverSelect';

const SOURCES: { id: SourceType; label: string }[] = [
  { id: 'asset', label: 'Campaign asset' },
  { id: 'photoshoot', label: 'Photoshoot' },
  { id: 'image', label: 'Upload / URL' },
];

const DURATIONS = Array.from({ length: DURATION_RANGE.max - DURATION_RANGE.min + 1 }, (_, i) => DURATION_RANGE.min + i);

export default function AnimateView() {
  const nav = useBrandNav();
  const { gen } = useBrandCtx();
  const fileRef = useRef<HTMLInputElement>(null);
  const hasKey = useHasMuapiKey();
  const [source, setSource] = useState<SourceType>('asset');
  const [assets, setAssets] = useState<any[]>([]);
  const [shoots, setShoots] = useState<any[]>([]);
  const [animations, setAnimations] = useState<any[]>([]);
  const [selected, setSelected] = useState<{ url: string; brandId?: string; id?: string } | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [prompt, setPrompt] = useState<string>(SOURCE_PROMPTS.asset);
  const [duration, setDuration] = useState<number>(DURATION_RANGE.default);
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]>('480p');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [video, setVideo] = useState<string | null>(null);

  const chooseSource = (s: string) => { setSource(s as SourceType); setPrompt(SOURCE_PROMPTS[s as SourceType]); setSelected(null); };

  useEffect(() => {
    (async () => {
      const [a, p, v] = await Promise.all([
        store.list('asset').catch(() => []), store.list('photoshoot').catch(() => []), store.list('animation').catch(() => []),
      ]);
      setAssets(a); setShoots(p); setAnimations(v);
      const assetId = nav.route.query?.asset_id, shootId = nav.route.query?.photoshoot_id;
      const hitA = assetId && a.find((x: any) => x.id === assetId);
      const hitP = shootId && p.find((x: any) => x.id === shootId);
      if (hitA) { setSource('asset'); setPrompt(SOURCE_PROMPTS.asset); setSelected({ url: hitA.image_url, brandId: hitA.brand_id, id: hitA.id }); }
      else if (hitP) { setSource('photoshoot'); setPrompt(SOURCE_PROMPTS.photoshoot); setSelected({ url: hitP.image_url, brandId: hitP.brand_id, id: hitP.id }); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- presets are read once on entry
  }, []);

  const upload = async (file: File) => {
    setBusy(true); setError(null);
    try {
      const data: string = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
      setImageUrl((await studio('upload', { data, filename: file.name, contentType: file.type || 'image/png' })).url);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const sourceUrl = source === 'image' ? imageUrl : selected?.url || '';

  const animate = async () => {
    if (!sourceUrl || busy) return;
    setBusy(true); setError(null); setVideo(null);
    gen.start();
    try {
      const { requestId } = await studio('animate', { sourceUrl, prompt, duration, resolution });
      const url = await waitForVideo(requestId);
      setVideo(url);
      gen.complete({ url });
      // The table has no request_id column, so the row is written once the video exists.
      const row = await store.create('animation', {
        brand_id: selected?.brandId, source_image_url: sourceUrl, source_type: source === 'image' ? 'upload' : source,
        source_id: selected?.id, prompt, resolution, duration, video_url: url,
      }).catch(() => null);
      if (row) setAnimations((l) => [row, ...l]);
    } catch (e: any) { setError(e.message); gen.error(e.message); } finally { gen.end(); setBusy(false); }
  };

  const list = source === 'asset' ? assets : shoots;
  const finished = animations.filter((a) => a.video_url);
  const empty = !video && finished.length === 0 && (source === 'image' ? !imageUrl : list.length === 0);

  return (
    <>
      <Canvas>
        {empty ? (
          <BrandHero title="Animate" subtitle="Turn a campaign asset or photoshoot into a short motion clip. Pick a source, describe the motion, and animate." />
        ) : (
          <div className="p-4 sm:p-6 space-y-8">
            {source !== 'image' && (
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">{source === 'asset' ? 'Campaign assets' : 'Photoshoots'}</h3>
                <div className="grid grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                  {list.length === 0 && <p className="col-span-full text-sm text-white/40">Nothing here yet — generate some in {source === 'asset' ? 'Campaign' : 'Photo'} mode first.</p>}
                  {list.map((x) => (
                    <button key={x.id} data-help="animate pick" aria-label="Pick source" onClick={() => setSelected({ url: x.image_url, brandId: x.brand_id, id: x.id })} className={`aspect-square overflow-hidden rounded-xl border ${selected?.url === x.image_url ? 'border-[#22d3ee]/70' : 'border-white/10'}`}>
                      <img src={x.image_url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {video && <video src={video} controls autoPlay loop className="max-h-96 rounded-2xl mx-auto" />}
            {finished.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">History</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {finished.map((a) => (
                    <div key={a.id} className="rounded-2xl overflow-hidden border border-white/10 bg-[#0a0a0a]">
                      <video src={a.video_url} controls className="w-full" />
                      <p className="p-3 text-xs text-white/50">{a.duration}s · {a.resolution}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Canvas>

      <PromptComposer>
        <div className="flex flex-col gap-3">
          {error && <div role="alert" data-animate-error className="text-xs text-red-400">{error}</div>}
          {!hasKey && <div className="text-xs text-white/40">Add your MuAPI key in Settings to animate.</div>}
          <div className="flex items-start gap-2.5">
            {source === 'image' && (
              <>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={!hasKey || busy} aria-label="Upload image" data-help="animate upload" className={promptMediaButtonClassName({ active: !!imageUrl, className: 'disabled:opacity-40' })}>
                  {imageUrl ? <img src={imageUrl} alt="" className={`${PROMPT_MEDIA_PREVIEW_CLASS} object-cover`} /> : <Upload size={16} className="opacity-60" />}
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
              </>
            )}
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <PromptTextarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe the motion…" aria-label="Motion prompt" data-help="motion prompt" data-field="prompt" />
              {source === 'image' && (
                <input type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="…or paste an image URL" aria-label="Image URL" data-help="animate image url" className="w-full bg-transparent text-xs text-white/60 placeholder:text-white/20 focus:outline-none" />
              )}
            </div>
          </div>
          <PromptFooter>
            <PromptControls>
              <ModeBar />
              <PopoverSelect compact title="Source" help="animate source" icon={<Layers size={14} className="opacity-60" />} label={SOURCES.find((s) => s.id === source)?.label || 'Source'} value={source}
                onChange={chooseSource} options={SOURCES.map((s) => ({ value: s.id, label: s.label }))} />
              <PopoverSelect compact title="Duration" help="duration" icon={<PromptDurationIcon />} label={`${duration}s`} value={String(duration)}
                onChange={(v) => setDuration(Number(v))} options={DURATIONS.map((d) => ({ value: String(d), label: `${d}s` }))} />
              <PopoverSelect compact title="Resolution" help="resolution" icon={<PromptQualityIcon />} label={resolution} value={resolution}
                onChange={(v) => setResolution(v as (typeof RESOLUTIONS)[number])} options={RESOLUTIONS.map((r) => ({ value: r, label: r }))} />
            </PromptControls>
            <PromptAction data-help="animate run" data-action="animate" onClick={animate} disabled={busy || !sourceUrl || !hasKey}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Film size={16} />}
              Animate
            </PromptAction>
          </PromptFooter>
        </div>
      </PromptComposer>
    </>
  );
}
