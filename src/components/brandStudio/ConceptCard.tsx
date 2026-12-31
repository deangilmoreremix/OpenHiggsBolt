'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { panels, buttons, semantic } from '@/shared/styles/designTokens';
import { STUDIO_PLATFORMS } from '@/src/lib/brandStudio/platforms';
import { studio, store } from '@/src/lib/brandStudio/client';
import { defaultPlatformSelection, runPool, truncate, CAMPAIGN_CONCURRENCY } from '@/src/lib/brandStudio/ui';

export type PlatformStatus = { state: 'queued' | 'running' | 'done' | 'error'; error?: string };

const ROWS: [string, string][] = [['Hook', 'hook'], ['Key message', 'key_message'], ['CTA', 'cta'], ['Tone', 'tone_notes'], ['Visual', 'visual_direction']];

export function statusText(s: PlatformStatus): string {
  return s.state === 'running' ? 'rendering…' : s.state === 'error' ? `error — ${truncate(s.error, 80)}` : s.state;
}

export function AssetThumb({ asset }: { asset: any }) {
  const label = STUDIO_PLATFORMS.find((p) => p.id === asset.platform)?.label || asset.platform;
  return (
    <Link href={`/asset/${asset.id}/edit`} data-asset={asset.id} className="block overflow-hidden rounded-lg" style={panels.card}>
      {asset.image_url ? <img src={asset.image_url} alt={asset.headline || ''} className="aspect-video w-full object-cover" /> : <div className="aspect-video w-full" style={{ background: 'var(--bg-card)' }} />}
      <div className="p-3">
        <p className="text-[10px] uppercase tracking-wide" style={{ color: semantic.textMuted }}>{label}</p>
        <p className="mt-1 text-sm font-semibold">{asset.headline}</p>
        <p className="text-xs" style={{ color: semantic.textSecondary }}>{asset.cta}</p>
        <p className="mt-1 text-xs" style={{ color: 'var(--color-primary)' }}>Edit →</p>
      </div>
    </Link>
  );
}

export function ConceptCard({ concept, index, brand, campaign, assets, hasKey, onAsset }: {
  concept: any; index: number; brand: any; campaign: any; assets: any[]; hasKey: boolean; onAsset: (row: any) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(defaultPlatformSelection(concept.recommended_platforms)));
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<Record<string, PlatformStatus>>({});

  const toggle = (id: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const generate = async () => {
    const queue = STUDIO_PLATFORMS.filter((p) => selected.has(p.id)).map((p) => p.id);
    if (!queue.length || !brand) return;
    setRunning(true);
    setStatus(Object.fromEntries(queue.map((id) => [id, { state: 'queued' } as PlatformStatus])));
    const set = (id: string, s: PlatformStatus) => setStatus((prev) => ({ ...prev, [id]: s }));
    await runPool(queue, CAMPAIGN_CONCURRENCY, async (platform) => {
      set(platform, { state: 'running' });
      try {
        const a = await studio('asset', { brand, concept, platform });
        const row = await store.create('asset', {
          brand_id: campaign.brand_id, campaign_id: campaign.id, platform: a.platform, concept_index: index,
          headline: a.headline, body: a.body, cta: a.cta, image_url: a.imageUrl,
        });
        onAsset(row);
        set(platform, { state: 'done' });
      } catch (e: any) {
        set(platform, { state: 'error', error: String(e?.message ?? e) });
      }
    });
    setRunning(false);
  };

  const entries = Object.entries(status);
  const showProgress = entries.some(([, s]) => s.state !== 'done');

  return (
    <div data-concept={index} className="space-y-3 rounded-xl p-5" style={panels.card}>
      <div>
        <h2 className="text-lg font-semibold">{concept.title}</h2>
        {concept.theme && <p className="text-sm" style={{ color: semantic.textSecondary }}>{concept.theme}</p>}
      </div>
      <dl className="space-y-1 text-sm">
        {ROWS.filter(([, k]) => concept[k]).map(([label, k]) => (
          <div key={k} className="flex gap-2"><dt className="w-24 shrink-0" style={{ color: semantic.textMuted }}>{label}</dt><dd>{concept[k]}</dd></div>
        ))}
      </dl>

      {assets.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Generated assets ({assets.length})</p>
          <div className="grid grid-cols-2 gap-3">{assets.map((a) => <AssetThumb key={a.id} asset={a} />)}</div>
        </div>
      )}

      <button type="button" data-action="toggle-platforms" onClick={() => setOpen((v) => !v)} className="rounded-lg px-4 py-2 text-sm font-medium" style={buttons.ghost}>
        {open ? 'Hide platforms' : 'Generate assets →'}
      </button>

      {open && (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Platforms</p>
          <div className="space-y-1">
            {STUDIO_PLATFORMS.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm" style={{ color: selected.has(p.id) ? semantic.textPrimary : semantic.textMuted }}>
                <input type="checkbox" checked={selected.has(p.id)} disabled={running} onChange={() => toggle(p.id)} />
                {p.label}
              </label>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs" style={{ color: semantic.textMuted }}>{selected.size} selected</span>
            <button type="button" data-action="generate" onClick={generate} disabled={running || selected.size === 0 || !hasKey || !brand} className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50" style={buttons.primary}>
              {running && <Loader2 size={14} className="animate-spin" />}
              {running ? 'Generating…' : `Generate ${selected.size}`}
            </button>
          </div>
          {!hasKey && <p className="text-xs" style={{ color: semantic.error }}>Add your MuAPI key in Settings to generate assets.</p>}
          {showProgress && (
            <div className="space-y-1 text-xs">
              {entries.map(([id, s]) => (
                <div key={id} data-progress={id} className="flex justify-between" style={{ color: s.state === 'error' ? semantic.error : s.state === 'done' ? semantic.success : s.state === 'running' ? semantic.textPrimary : semantic.textMuted }}>
                  <span>{STUDIO_PLATFORMS.find((p) => p.id === id)?.label}</span><span>{statusText(s)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
