'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { panels, buttons, semantic, optionStyle } from '@/shared/styles/designTokens';
import { studio, store, waitForVideo, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { DURATIONS, DEFAULT_DURATION, RESOLUTIONS } from '@/src/lib/brandStudio/animate';
import { ANIMATE_DEFAULTS, parseAnimateQuery, truncate, type AnimateSource } from '@/src/lib/brandStudio/ui';

export const dynamic = 'force-dynamic';

const FRAME_NOTE = 'The video aspect ratio matches the source image. For 9:16 stories, upload or pick a 9:16 frame.';

type Render = { id: string; sourceImageUrl: string; sourceType: string; duration: number; resolution: string; prompt: string; videoUrl: string | null; status: 'running' | 'done' | 'error'; error?: string };

const toRender = (r: any): Render => ({
  id: r.id, sourceImageUrl: r.source_image_url, sourceType: r.source_type, duration: r.duration, resolution: r.resolution, prompt: r.prompt,
  videoUrl: r.video_url || null, status: r.video_url ? 'done' : 'error',
});

export default function AnimatePage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const hasKey = useHasMuapiKey();
  const [imageUrl, setImageUrl] = useState('');
  const [sourceType, setSourceType] = useState<AnimateSource>('upload');
  const [sourceId, setSourceId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [prompt, setPrompt] = useState<string>(ANIMATE_DEFAULTS.upload);
  const [duration, setDuration] = useState<number>(DEFAULT_DURATION);
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]>('720p');
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renders, setRenders] = useState<Render[]>([]);
  const [pickFrom, setPickFrom] = useState<'asset' | 'photoshoot' | null>(null);
  const [pickable, setPickable] = useState<any[]>([]);

  // Query params are read after mount (not during render) so hydration matches.
  useEffect(() => {
    const q = parseAnimateQuery(window.location.search);
    if (q.image) setImageUrl(q.image);
    setSourceType(q.sourceType); setSourceId(q.sourceId); setBrandId(q.brandId);
    setPrompt(ANIMATE_DEFAULTS[q.sourceType]);
    store.list('animation').then((rows) => setRenders(rows.slice(0, 24).map(toRender))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!pickFrom) return;
    store.list(pickFrom).then(setPickable).catch(() => setPickable([]));
  }, [pickFrom]);

  const upload = async (file: File) => {
    setUploading(true); setError(null);
    try {
      const data: string = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
      setImageUrl((await studio('upload', { data, filename: file.name, contentType: file.type || 'image/png' })).url);
      // A replacement frame is a plain upload: drop the id/type of whatever the page was opened with.
      setSourceType('upload'); setSourceId('');
    } catch (e: any) { setError(e.message); } finally { setUploading(false); }
  };

  const pick = (x: any, type: 'asset' | 'photoshoot') => {
    setImageUrl(x.image_url); setSourceType(type); setSourceId(x.id); setBrandId(x.brand_id || '');
  };

  const animate = async () => {
    if (!imageUrl || !prompt.trim() || generating) return;
    setGenerating(true); setError(null);
    const tmpId = `tmp-${Date.now()}`;
    const base: Render = { id: tmpId, sourceImageUrl: imageUrl, sourceType, duration, resolution, prompt, videoUrl: null, status: 'running' };
    setRenders((l) => [base, ...l]);
    const update = (r: Partial<Render>) => setRenders((l) => l.map((x) => (x.id === tmpId ? { ...x, ...r } : x)));
    try {
      const { requestId } = await studio('animate', { sourceUrl: imageUrl, prompt, duration, resolution });
      const url = await waitForVideo(requestId);
      // The table has no request_id column, so the row is written once the video exists.
      const row = await store.create('animation', {
        brand_id: brandId || undefined, source_image_url: imageUrl, source_type: sourceType,
        source_id: sourceId || undefined, prompt, resolution, duration, video_url: url,
      }).catch(() => null);
      update({ id: row?.id || tmpId, videoUrl: url, status: 'done' });
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      update({ status: 'error', error: msg });
      setError(msg);
    } finally { setGenerating(false); }
  };

  const defaultBtn = (t: AnimateSource) => (
    <button key={t} type="button" data-default={t} onClick={() => setPrompt(ANIMATE_DEFAULTS[t])} className="rounded-lg px-3 py-1.5 text-xs" style={buttons.ghost}>Use default ({t})</button>
  );

  return (
    <div className="p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider" style={{ color: semantic.textMuted }}>Animate</p>
            <h1 className="text-2xl font-bold">Image to short video</h1>
            <p className="mt-1 text-sm" style={{ color: semantic.textSecondary }}>seedance-lite-i2v · 5s / 10s · 480p / 720p / 1080p</p>
          </div>
          <Link href="/brand-studio" className="text-sm" style={{ color: semantic.textSecondary }}>← Home</Link>
        </div>

        <section className="space-y-3 rounded-xl p-4" style={panels.glass}>
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Source frame</p>
          <div className="flex h-48 w-48 items-center justify-center overflow-hidden rounded-lg text-xs" style={{ ...panels.card, color: semantic.textMuted }}>
            {imageUrl ? <img src={imageUrl} alt="Source frame" className="h-full w-full object-contain" /> : 'No frame'}
          </div>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={!hasKey || uploading} className="rounded-lg px-4 py-2 text-sm disabled:opacity-50" style={buttons.ghost}>
            {uploading ? 'Uploading…' : imageUrl ? 'Replace' : 'Upload frame'}
          </button>
          <input ref={fileRef} data-field="frame-file" type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
          <p className="text-xs" style={{ color: semantic.textMuted }}>{FRAME_NOTE}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: semantic.textMuted }}>Or pick one of your own:</span>
            {(['asset', 'photoshoot'] as const).map((t) => (
              <button key={t} type="button" data-pick={t} onClick={() => setPickFrom(pickFrom === t ? null : t)} className="rounded-lg px-3 py-1.5" style={optionStyle(pickFrom === t)}>{t === 'asset' ? 'Campaign assets' : 'Photoshoots'}</button>
            ))}
          </div>
          {pickFrom && (
            <div className="grid grid-cols-4 gap-2 md:grid-cols-6">
              {pickable.filter((x) => x.image_url).length === 0 && <p className="col-span-full text-xs" style={{ color: semantic.textMuted }}>Nothing here yet.</p>}
              {pickable.filter((x) => x.image_url).map((x) => (
                <button key={x.id} type="button" onClick={() => pick(x, pickFrom)} className="aspect-square overflow-hidden rounded-lg" style={imageUrl === x.image_url ? buttons.activePill : buttons.inactivePill}>
                  <img src={x.image_url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4 rounded-xl p-4" style={panels.glass}>
          <label htmlFor="motion-prompt" className="block text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Motion prompt</label>
          <textarea id="motion-prompt" data-field="prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} className="w-full rounded-lg px-3 py-2 outline-none" style={panels.card} />
          <div className="flex flex-wrap gap-2">{(['asset', 'photoshoot', 'upload'] as const).map(defaultBtn)}</div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-1" data-field="duration">
              <span className="mr-2 text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Duration</span>
              {DURATIONS.map((d) => <button key={d} type="button" data-duration={d} onClick={() => setDuration(d)} className="rounded px-3 py-1.5 text-xs" style={optionStyle(duration === d)}>{d}s</button>)}
            </div>
            <div className="flex items-center gap-1">
              <span className="mr-2 text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Resolution</span>
              {RESOLUTIONS.map((r) => <button key={r} type="button" data-resolution={r} onClick={() => setResolution(r)} className="rounded px-3 py-1.5 text-xs" style={optionStyle(resolution === r)}>{r}</button>)}
            </div>
          </div>
          <p className="text-xs" style={{ color: semantic.textMuted }}>MuAPI's seedance-lite-i2v only accepts 5 or 10 second clips, so the duration is a choice of two (upstream offers 3–12s).</p>
        </section>

        {!hasKey && <p className="text-sm" style={{ color: semantic.error }}>Add your MuAPI key in Settings to animate.</p>}
        <button type="button" data-action="animate" onClick={animate} disabled={generating || !imageUrl || !prompt.trim() || !hasKey} className="flex items-center gap-2 rounded-lg px-6 py-2.5 font-semibold disabled:opacity-50" style={buttons.primary}>
          {generating && <Loader2 size={16} className="animate-spin" />}
          {generating ? 'Rendering…' : 'Animate'}
        </button>
        {error && <div data-animate-error className="rounded-lg p-3 text-sm" style={{ background: semantic.errorBg, border: `1px solid ${semantic.errorBorder}`, color: semantic.error }}>{error}</div>}

        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Renders</h2>
          {renders.length === 0 ? (
            <p className="text-sm" style={{ color: semantic.textMuted }}>No animations yet. Pick a frame above and animate it.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {renders.map((r) => (
                <div key={r.id} data-render={r.status} className="overflow-hidden rounded-xl" style={panels.card}>
                  {r.status === 'done' && r.videoUrl ? (
                    <video src={r.videoUrl} poster={r.sourceImageUrl} controls loop muted playsInline className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="relative aspect-square w-full">
                      <img src={r.sourceImageUrl} alt="" className="h-full w-full object-cover" style={{ opacity: 0.6 }} />
                      <span className="absolute inset-0 flex items-center justify-center text-xs" style={{ color: r.status === 'error' ? semantic.error : semantic.textPrimary }}>{r.status === 'running' ? 'rendering…' : 'error'}</span>
                    </div>
                  )}
                  <div className="space-y-1 p-3 text-xs">
                    <p style={{ color: semantic.textSecondary }}>{r.sourceType} · {r.duration}s · {r.resolution}</p>
                    <p style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.prompt}</p>
                    {r.status === 'error' && r.error && <p style={{ color: semantic.error }}>{truncate(r.error, 100)}</p>}
                    {r.status === 'done' && r.videoUrl && <a href={r.videoUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)' }}>Open ↗</a>}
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
