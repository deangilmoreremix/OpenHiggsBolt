'use client';

/**
 * Brand Studio — an in-shell studio (tab inside StandaloneShell), built like the
 * other studios: full-screen root, a scrolling results canvas, a hero empty state
 * and ONE floating PromptComposer. The shell owns the header, balance, Settings,
 * API key and the single DemoPersonalizeProvider. All Brand Studio logic
 * (src/lib/brandStudio/*, /api/brand-studio) is unchanged.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { store } from '@/src/lib/brandStudio/client';
import { BrandNavProvider, useBrandNav } from './nav';
import { BrandCtx, type BrandRow, type GenerationHooks } from './brandContext';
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
  onGenerationComplete?: (data?: { url?: string | null }) => void;
  onGenerationError?: (message: unknown) => void;
  [prop: string]: unknown;
};

function StudioBody({ apiKey, gen }: { apiKey?: string; gen: GenerationHooks }) {
  const nav = useBrandNav();
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [activeBrandId, setActiveBrandId] = useState<string | null>(null);

  const refreshBrands = useCallback(() => {
    store.list<BrandRow>('brand').then(setBrands).catch(() => {});
  }, []);
  useEffect(refreshBrands, [refreshBrands, apiKey]);

  const { route } = nav;
  // Brand-scoped views know which brand is active.
  useEffect(() => {
    if ((route.view === 'brand' || route.view === 'new-campaign') && route.id) setActiveBrandId(route.id);
  }, [route.view, route.id]);

  const ctx = useMemo(
    () => ({ brands, refreshBrands, activeBrandId, setActiveBrandId, gen }),
    [brands, refreshBrands, activeBrandId, gen]
  );

  return (
    <BrandCtx.Provider value={ctx}>
      <div className="w-full h-full flex flex-col items-center justify-center bg-app-bg relative overflow-hidden">
        {route.view === 'new-brand' && <NewBrandView />}
        {/* key: remount per id so each brand/campaign/asset loads fresh */}
        {route.view === 'brand' && <BrandDnaView key={route.id} />}
        {route.view === 'new-campaign' && <NewCampaignView key={route.id} />}
        {route.view === 'campaign' && <CampaignView key={route.id} />}
        {route.view === 'asset' && <AssetEditorView key={route.id} />}
        {route.view === 'photo' && <PhotoView />}
        {route.view === 'animate' && <AnimateView />}
      </div>
    </BrandCtx.Provider>
  );
}

export default function BrandStudio({ apiKey, onGenerationStart, onGenerationEnd, onGenerationComplete, onGenerationError }: BrandStudioProps) {
  // Bridge the shell's API key to the Brand Studio client (getMuapiKey reads
  // window.__MUAPI_KEY__ first). Set during render so child effects see it.
  if (typeof window !== 'undefined' && apiKey) (window as any).__MUAPI_KEY__ = apiKey;

  const gen = useMemo<GenerationHooks>(() => ({
    start: () => onGenerationStart?.(),
    end: () => onGenerationEnd?.(),
    complete: (data) => onGenerationComplete?.(data),
    error: (message) => onGenerationError?.(message),
  }), [onGenerationStart, onGenerationEnd, onGenerationComplete, onGenerationError]);

  return (
    <BrandNavProvider>
      <StudioBody apiKey={apiKey} gen={gen} />
    </BrandNavProvider>
  );
}
