'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { panels, buttons, semantic } from '@/shared/styles/designTokens';
import { STUDIO_GOALS } from '@/src/lib/brandStudio/goals';
import { studio, store, loadBrand, getMuapiKey } from '@/src/lib/brandStudio/client';

export default function NewCampaignPage() {
  const router = useRouter();
  const params = useParams();
  const [goal, setGoal] = useState<string>('product-launch');
  const [brandName, setBrandName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [direction, setDirection] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!params.id) return;
    const id = String(params.id);
    loadBrand(id).then((b) => setBrandName(b.brandName || b.url || ''))
      .catch(() => fetch(`/api/brand?id=${id}`).then((r) => r.json()).then((b) => setBrandName(b.brand_name || b.url || '')).catch(() => {}));
  }, [params.id]);

  const generate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!goal || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      let id: string;
      if (getMuapiKey()) {
        const brand = await loadBrand(String(params.id));
        const concepts = await studio('concepts', { brand, goal, direction: direction.trim() });
        const campaign = await store.create('campaign', { brand_id: params.id, goal, direction: direction.trim() || null, concepts });
        id = campaign.id;
      } else {
        const res = await fetch('/api/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brand_id: params.id, goal: goal.replace(/-/g, '_'), direction: direction.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed');
        id = data.id;
      }
      router.push(`/campaign/${id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <form onSubmit={generate} className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold">New campaign</h1>
        <p className="mt-1 text-sm" style={{ color: semantic.textSecondary }}>For {brandName || '…'}</p>
        <Link href={`/brand/${params.id}`} className="mb-6 mt-2 inline-block text-sm" style={{ color: semantic.textSecondary }}>← Back to DNA</Link>

        <fieldset className="mb-6">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Goal</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {STUDIO_GOALS.map((g) => (
              <label key={g.value} className="cursor-pointer rounded-xl p-5 text-left transition" style={goal === g.value ? { ...buttons.activePill } : panels.card}>
                <input type="radio" name="goal" value={g.value} checked={goal === g.value} onChange={() => setGoal(g.value)} className="sr-only" />
                <p className="font-semibold">{g.label}</p>
                <p className="mt-1 text-sm" style={{ color: semantic.textSecondary }}>{g.description}</p>
              </label>
            ))}
          </div>
        </fieldset>

        <label htmlFor="direction" className="mb-2 block text-xs font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Custom direction (optional)</label>
        <textarea
          id="direction"
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
          placeholder="e.g. focus on the new pricing tier, target indie devs, summer angle"
          rows={3}
          className="mb-6 w-full rounded-lg px-4 py-3 outline-none"
          style={panels.card}
        />
        {error && <div className="mb-4 rounded-lg p-3 text-sm" style={{ background: semantic.errorBg, border: `1px solid ${semantic.errorBorder}`, color: semantic.error }}>{error}</div>}
        <button type="submit" disabled={!goal || loading} className="rounded-lg px-6 py-3 font-semibold disabled:opacity-50" style={buttons.primary}>
          {loading ? 'Generating concepts…' : 'Generate 4 concepts'}
        </button>
      </form>
    </div>
  );
}
