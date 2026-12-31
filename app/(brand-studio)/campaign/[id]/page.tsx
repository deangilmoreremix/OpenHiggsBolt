'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { buttons, semantic } from '@/shared/styles/designTokens';
import { goalLabel } from '@/src/lib/brandStudio/goals';
import { store, loadBrand, normalizeConcept, useHasMuapiKey } from '@/src/lib/brandStudio/client';
import { groupAssetsByConcept } from '@/src/lib/brandStudio/ui';
import { ConceptCard } from '@/src/components/brandStudio/ConceptCard';
import { ContentPlanPanel } from '@/src/components/bizintel/content/ContentPlanPanel';
import { profileFromBrand } from '@/src/lib/bizintel/content/profileFromBrand';

export default function CampaignPage() {
  const params = useParams();
  const hasKey = useHasMuapiKey();
  const [campaign, setCampaign] = useState<any>(null);
  const [brand, setBrand] = useState<any>(null);
  const [assets, setAssets] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);

  const concepts = useMemo(() => (campaign?.concepts || []).map(normalizeConcept), [campaign]);
  const grouped = useMemo(() => groupAssetsByConcept(assets), [assets]);

  useEffect(() => {
    if (!params.id) return;
    store.get('campaign', String(params.id))
      .then(async (found) => {
        setCampaign(found);
        if (found.brand_id) setBrand(await loadBrand(found.brand_id).catch(() => null));
      })
      .catch((err) => setError(err.message));
    // Oldest first, so newly generated assets append after the existing ones.
    store.list('asset', { campaign_id: String(params.id) }).then((rows) => setAssets([...rows].reverse())).catch(() => {});
  }, [params.id]);

  if (!campaign) {
    return (
      <div className="flex items-center justify-center py-24" style={{ color: error ? semantic.error : semantic.textSecondary }}>
        {error ? error : <Loader2 size={24} className="animate-spin" />}
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs uppercase tracking-wider" style={{ color: semantic.textMuted }}>Campaign</p>
            <h1 className="text-3xl font-semibold">{goalLabel(campaign.goal)}</h1>
            {brand && (
              <p className="mt-1 text-sm" style={{ color: semantic.textSecondary }}>
                For <Link href={`/brand/${brand.id}`} className="font-medium underline" style={{ color: semantic.textPrimary }}>{brand.brandName || brand.url}</Link>
                {campaign.direction ? ` — “${campaign.direction}”` : ''}
              </p>
            )}
          </div>
          {campaign.brand_id && (
            <Link href={`/brand/${campaign.brand_id}/campaigns/new`} className="rounded-lg px-4 py-2 text-sm font-medium" style={buttons.ghost}>New campaign</Link>
          )}
        </div>

        {brand && (
          <div className="mb-8">
            <button type="button" onClick={() => setPlanOpen((v) => !v)} aria-expanded={planOpen} className="px-4 py-2 rounded-lg text-sm" style={{ background: 'transparent', border: '1px solid var(--color-primary)', color: 'var(--color-primary)' }}>
              Content plan (suggestions)
            </button>
            {planOpen && <div className="mt-4"><ContentPlanPanel profile={profileFromBrand(brand)} accent="var(--color-primary)" /></div>}
          </div>
        )}

        {concepts.length === 0 ? (
          <p className="text-sm" style={{ color: semantic.textSecondary }}>No concepts were saved for this campaign. Try regenerating.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {concepts.map((c: any, i: number) => (
              <ConceptCard key={i} concept={c} index={i} brand={brand} campaign={campaign} assets={grouped[i] || []} hasKey={hasKey}
                onAsset={(row) => setAssets((prev) => [...prev, row])} />
            ))}
          </div>
        )}
        {error && <p className="mt-3 text-sm" style={{ color: semantic.error }}>{error}</p>}
      </div>
    </div>
  );
}
