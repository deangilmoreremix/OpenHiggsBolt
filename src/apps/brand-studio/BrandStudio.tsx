'use client';

/**
 * Brand Studio — an in-shell studio (tab inside StandaloneShell), like the others.
 *
 * Brand Studio used to be its own route group with its own header and sidebar.
 * The shell now owns the header, balance, Settings, API key and the single
 * DemoPersonalizeProvider; this component only renders the studio body:
 *   a studio sub-header (brand picker + tools) and the active view.
 * All Brand Studio logic (src/lib/brandStudio/*, /api/brand-studio) is unchanged.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Palette, Plus, Camera, Film } from 'lucide-react';
import { semantic, tabStyle, iconBadge, appWrapper } from '@/shared/styles/designTokens';
import { store } from '@/src/lib/brandStudio/client';
import { BrandNavProvider, useBrandNav, type BrandView } from './nav';
import NewBrandView from './views/NewBrandView';
import BrandDnaView from './views/BrandDnaView';
import NewCampaignView from './views/NewCampaignView';
import CampaignView from './views/CampaignView';
import AssetEditorView from './views/AssetEditorView';
import PhotoView from './views/PhotoView';
import AnimateView from './views/AnimateView';

type BrandStudioProps = {
  apiKey?: string;
  onGenerationStart?: () => void;
  onGenerationEnd?: () => void;
  onGenerationComplete?: (...args: unknown[]) => void;
  onGenerationError?: (...args: unknown[]) => void;
  [prop: string]: unknown;
};

type BrandRow = { id: string; brand_name?: string; url?: string; primary_colors?: string };

const brandLabel = (b: BrandRow) => b.brand_name || b.url || 'Untitled brand';

// Brand-scoped views — the brand picker stays highlighted while inside them.
const BRAND_SCOPED: BrandView[] = ['brand', 'new-campaign'];

function StudioBody({ apiKey }: { apiKey?: string }) {
  const nav = useBrandNav();
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const lastBrandId = useRef<string | undefined>(undefined);

  const refreshBrands = useCallback(() => {
    store.list<BrandRow>('brand').then(setBrands).catch(() => {});
  }, []);
  useEffect(refreshBrands, [refreshBrands, apiKey]);

  const { route } = nav;
  if (BRAND_SCOPED.includes(route.view)) lastBrandId.current = route.id;
  const activeBrandId = BRAND_SCOPED.includes(route.view) ? route.id : undefined;

  const tab = (label: string, icon: React.ReactNode, active: boolean, onClick: () => void, key?: string) => (
    <button
      key={key ?? label}
      onClick={onClick}
      className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition hover:text-white"
      style={tabStyle(active)}
    >
      {icon}
      <span className="max-w-[10rem] truncate">{label}</span>
    </button>
  );

  return (
    <div className="flex h-full min-h-0 flex-col text-white" style={appWrapper}>
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b px-4 py-2" style={{ borderColor: 'var(--border-color)' }}>
        <div className="mr-2 flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-lg" style={iconBadge}>
            <Palette size={15} />
          </div>
          <span className="hidden text-sm font-bold tracking-tight sm:block">Brand Studio</span>
        </div>
        {tab('New Brand', <Plus size={13} />, route.view === 'new-brand', () => nav.go('new-brand'))}
        {brands.map((b) =>
          tab(
            brandLabel(b),
            b.primary_colors ? (
              <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/10" style={{ background: b.primary_colors.split(',')[0] }} />
            ) : (
              <Palette size={12} />
            ),
            activeBrandId === b.id,
            () => nav.go('brand', b.id),
            b.id
          )
        )}
        <span className="mx-1 h-4 w-px shrink-0" style={{ background: 'var(--border-color)' }} />
        {tab('Photo Studio', <Camera size={13} />, route.view === 'photo', () => nav.go('photo', undefined, lastBrandId.current ? { brand_id: lastBrandId.current } : undefined))}
        {tab('Animate', <Film size={13} />, route.view === 'animate', () => nav.go('animate'))}
      </div>
      {BRAND_SCOPED.includes(route.view) && (
        <div className="flex shrink-0 gap-1 border-b px-4 py-1.5" style={{ borderColor: 'var(--border-color)' }}>
          {tab('Brand DNA', null, route.view === 'brand', () => nav.go('brand', route.id), 'dna')}
          {tab('New Campaign', null, route.view === 'new-campaign', () => nav.go('new-campaign', route.id), 'camp')}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto" style={{ color: semantic.textPrimary }}>
        {route.view === 'new-brand' && <NewBrandView onBrandCreated={refreshBrands} />}
        {/* key: remount per id so each brand/campaign/asset loads fresh */}
        {route.view === 'brand' && <BrandDnaView key={route.id} onBrandSaved={refreshBrands} />}
        {route.view === 'new-campaign' && <NewCampaignView key={route.id} />}
        {route.view === 'campaign' && <CampaignView key={route.id} />}
        {route.view === 'asset' && <AssetEditorView key={route.id} />}
        {route.view === 'photo' && <PhotoView />}
        {route.view === 'animate' && <AnimateView />}
      </div>
    </div>
  );
}

export default function BrandStudio({ apiKey }: BrandStudioProps) {
  // Bridge the shell's API key to the Brand Studio client (getMuapiKey reads
  // window.__MUAPI_KEY__ first). Set during render so child effects see it.
  if (typeof window !== 'undefined' && apiKey) (window as any).__MUAPI_KEY__ = apiKey;

  return (
    <BrandNavProvider>
      <StudioBody apiKey={apiKey} />
    </BrandNavProvider>
  );
}
