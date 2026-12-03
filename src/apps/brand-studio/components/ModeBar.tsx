'use client';

import { Palette, Plus } from 'lucide-react';
import { PromptSegmentedControl, PromptSegmentOption } from './prompt';
import { useBrandNav, type BrandView } from '../nav';
import { useBrandCtx, brandLabel } from '../brandContext';
import PopoverSelect from './PopoverSelect';

type Mode = 'brand' | 'campaign' | 'photo' | 'animate';

const modeOf = (view: BrandView): Mode =>
  view === 'photo' ? 'photo'
    : view === 'animate' ? 'animate'
      : view === 'new-campaign' || view === 'campaign' || view === 'asset' ? 'campaign'
        : 'brand';

const MODES: { id: Mode; label: string }[] = [
  { id: 'brand', label: 'Brand' },
  { id: 'campaign', label: 'Campaign' },
  { id: 'photo', label: 'Photo' },
  { id: 'animate', label: 'Animate' },
];

/** Studio-local navigation that lives inside the prompt bar: mode switch + brand picker. */
export default function ModeBar() {
  const nav = useBrandNav();
  const { brands, activeBrandId, setActiveBrandId } = useBrandCtx();
  const mode = modeOf(nav.route.view);
  const active = brands.find((b) => b.id === activeBrandId);
  const brandless = mode === 'photo' || mode === 'animate';

  const select = (m: Mode) => {
    if (m === 'brand') activeBrandId ? nav.go('brand', activeBrandId) : nav.go('new-brand');
    else if (m === 'campaign') activeBrandId && nav.go('new-campaign', activeBrandId);
    else if (m === 'photo') nav.go('photo', undefined, activeBrandId ? { brand_id: activeBrandId } : undefined);
    else nav.go('animate');
  };

  const pickBrand = (id: string) => {
    if (!id) {
      setActiveBrandId(null);
      if (!brandless) nav.go('new-brand');
      return;
    }
    setActiveBrandId(id);
    if (mode === 'brand') nav.go('brand', id);
    else if (mode === 'campaign') nav.go('new-campaign', id);
  };

  return (
    <>
      <PromptSegmentedControl>
        {MODES.map((m) => (
          <PromptSegmentOption
            key={m.id}
            data-help={`${m.id} mode`}
            selected={mode === m.id}
            disabled={m.id === 'campaign' && !activeBrandId}
            className="disabled:opacity-30 disabled:cursor-not-allowed"
            onClick={() => select(m.id)}
          >
            {m.label}
          </PromptSegmentOption>
        ))}
      </PromptSegmentedControl>
      <PopoverSelect
        compact
        title="Brand"
        help="brand picker"
        icon={active?.primary_colors
          ? <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/10" style={{ background: active.primary_colors.split(',')[0] }} />
          : <Palette size={14} className="opacity-60" />}
        label={active ? brandLabel(active) : brandless ? 'No brand' : 'New brand'}
        value={activeBrandId ?? ''}
        onChange={pickBrand}
        options={[
          { value: '', label: brandless ? 'No brand' : 'New brand', description: brandless ? undefined : 'Analyze a website' },
          ...brands.map((b) => ({ value: b.id, label: brandLabel(b), description: b.url })),
        ]}
      />
      {!brands.length && mode === 'brand' && !activeBrandId && (
        <span className="hidden items-center gap-1 text-[11px] text-white/30 sm:flex"><Plus size={12} /> your brands appear here</span>
      )}
    </>
  );
}
