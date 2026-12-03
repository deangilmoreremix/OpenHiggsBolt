'use client';

import { useState, useEffect } from 'react';
import { Globe, Loader2, Check } from 'lucide-react';
import { PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction } from '../components/prompt';
import { useSmartVideoAccess, ENTITLEMENTS } from '@/access/SmartVideoAccessProvider';
import { studio, store, getMuapiKey, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { useBrandNav } from '../nav';
import { useBrandCtx } from '../brandContext';
import BrandHero from '../components/BrandHero';
import Canvas from '../components/Canvas';
import ModeBar from '../components/ModeBar';

const STEPS = ['Fetching website...', 'Analyzing brand identity...', 'Saving brand DNA...'];

export default function NewBrandView() {
  const nav = useBrandNav();
  const { refreshBrands, setActiveBrandId, gen } = useBrandCtx();
  const { requireEntitlement } = useSmartVideoAccess();
  const hasKey = useHasMuapiKey();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(-1);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const raw = url.trim();
    if (!raw || loading) return;
    const target = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    requireEntitlement(
      ENTITLEMENTS.SMARTVIDEO_GO,
      async () => {
        setLoading(true);
        setError(null);
        setStep(0);
        gen.start();
        try {
          // Open-Pomelli pipeline when the user has a MuAPI key; the original OpenAI analyzer otherwise.
          let data: any;
          if (getMuapiKey()) {
            const site = await studio('scrape', { url: target }).catch(() => null);
            const dna = await studio('analyze', { url: target, site });
            data = await store.create('brand', dna);
          } else {
            const res = await fetch('/api/brands', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: target }),
            });
            data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to analyze brand');
          }
          gen.complete({ url: data?.screenshot_url || null });
          refreshBrands();
          setActiveBrandId(data.id);
          nav.go('brand', data.id);
        } catch (err: any) {
          setError(err.message);
          gen.error(err.message);
        } finally {
          gen.end();
          setLoading(false);
          setStep(-1);
        }
      },
      () => setError('Payment required to analyze brands')
    );
  };

  useEffect(() => {
    if (!loading) return;
    const timers = [setTimeout(() => setStep(0), 400), setTimeout(() => setStep(1), 1800), setTimeout(() => setStep(2), 3200)];
    return () => timers.forEach(clearTimeout);
  }, [loading]);

  return (
    <>
      <Canvas>
        <BrandHero subtitle="Paste any website URL and Brand Studio extracts its Brand DNA, then generates on-brand campaigns, platform creatives and product photography." />
      </Canvas>

      <PromptComposer>
        <div className="flex flex-col gap-3">
          {loading && (
            <div className="space-y-1.5" role="status">
              {STEPS.map((s, i) => (
                <div key={s} className="flex items-center gap-2 text-xs text-white/60">
                  {i < step ? <Check size={13} className="text-[#22d3ee]" /> : i === step ? <Loader2 size={13} className="animate-spin" /> : <span className="h-3 w-3 rounded-full border border-white/30" />}
                  <span className={i <= step ? 'text-white' : 'text-white/30'}>{s}</span>
                </div>
              ))}
            </div>
          )}
          {error && <div role="alert" className="text-xs text-red-400">{error}</div>}
          {!hasKey && <div className="text-xs text-white/40">Add your MuAPI key in Settings to use the full Brand Studio pipeline.</div>}
          <PromptTextarea
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder="Paste your website URL, e.g. your-brand.com"
            disabled={loading}
            aria-label="Website URL" data-help="brand website url"
          />
          <PromptFooter>
            <PromptControls><ModeBar /></PromptControls>
            <PromptAction data-help="analyze brand" onClick={submit} disabled={loading || !url.trim()}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Globe size={16} />}
              Analyze
            </PromptAction>
          </PromptFooter>
        </div>
      </PromptComposer>
    </>
  );
}
