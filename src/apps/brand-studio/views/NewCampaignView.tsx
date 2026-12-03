'use client';

import { useState } from 'react';
import { Sparkles, Loader2, Target } from 'lucide-react';
import { PromptComposer, PromptTextarea, PromptFooter, PromptControls, PromptAction } from '../components/prompt';
import { STUDIO_GOALS } from '@/src/lib/brandStudio/goals';
import { studio, store, loadBrand, getMuapiKey } from '@/src/lib/brandStudio/client';
import { useBrandNav } from '../nav';
import { useBrandCtx, brandLabel } from '../brandContext';
import BrandHero from '../components/BrandHero';
import Canvas from '../components/Canvas';
import ModeBar from '../components/ModeBar';
import PopoverSelect from '../components/PopoverSelect';

export default function NewCampaignView() {
  const nav = useBrandNav();
  const { brands, gen } = useBrandCtx();
  const brandId = nav.route.id;
  const brand = brands.find((b) => b.id === brandId);
  const [goal, setGoal] = useState('');
  const [direction, setDirection] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (!goal || !brandId || loading) return;
    setLoading(true);
    setError(null);
    gen.start();
    try {
      let id: string;
      if (getMuapiKey()) {
        const b = await loadBrand(String(brandId));
        const concepts = await studio('concepts', { brand: b, goal, direction });
        const campaign = await store.create('campaign', { brand_id: brandId, goal, direction, concepts });
        id = campaign.id;
      } else {
        const res = await fetch('/api/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brand_id: brandId, goal: goal.replace(/-/g, '_'), direction }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed');
        id = data.id;
      }
      gen.complete();
      nav.go('campaign', id);
    } catch (err: any) {
      setError(err.message);
      gen.error(err.message);
    } finally {
      gen.end();
      setLoading(false);
    }
  };

  const selected = STUDIO_GOALS.find((g) => g.value === goal);

  return (
    <>
      <Canvas>
        <BrandHero
          title="Campaigns"
          subtitle={`Pick a goal${brand ? ` for ${brandLabel(brand)}` : ''}, add optional creative direction, and Brand Studio drafts four on-brand concepts.`}
        />
      </Canvas>

      <PromptComposer>
        <div className="flex flex-col gap-3">
          {error && <div role="alert" className="text-xs text-red-400">{error}</div>}
          <PromptTextarea
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            placeholder="Optional creative direction…"
            disabled={loading}
            aria-label="Creative direction" data-help="creative direction"
          />
          <PromptFooter>
            <PromptControls>
              <ModeBar />
              <PopoverSelect
                title="Campaign goal"
                help="campaign goal"
                icon={<Target size={14} className="opacity-60" />}
                label={selected?.label || 'Choose a goal'}
                value={goal}
                onChange={setGoal}
                options={STUDIO_GOALS.map((g) => ({ value: g.value, label: g.label, description: g.description }))}
              />
            </PromptControls>
            <PromptAction data-help="generate concepts" onClick={generate} disabled={!goal || loading}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Generate 4 concepts
            </PromptAction>
          </PromptFooter>
        </div>
      </PromptComposer>
    </>
  );
}
