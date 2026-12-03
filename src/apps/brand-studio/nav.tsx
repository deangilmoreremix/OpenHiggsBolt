'use client';

/**
 * In-studio navigation for Brand Studio.
 *
 * Brand Studio used to be a Next route group (/brand/[id], /campaign/[id] …).
 * As a normal studio tab inside StandaloneShell there is one route
 * (/studio/brand-studio), so the old pages navigate through this tiny context
 * instead of next/navigation. View names mirror the old routes one-to-one.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

export type BrandView =
  | 'new-brand' // was /brand-studio
  | 'brand' // was /brand/[id]
  | 'new-campaign' // was /brand/[id]/campaigns/new
  | 'campaign' // was /campaign/[id]
  | 'asset' // was /asset/[id]/edit
  | 'photo' // was /photo-studio
  | 'animate'; // was /animate

export type BrandRoute = {
  view: BrandView;
  /** brand / campaign / asset id depending on the view */
  id?: string;
  /** replaces the old query string, e.g. { brand_id }, { asset_id }, { photoshoot_id } */
  query?: Record<string, string>;
};

type BrandNav = {
  route: BrandRoute;
  go: (view: BrandView, id?: string, query?: Record<string, string>) => void;
  back: () => void;
};

const NavContext = createContext<BrandNav | null>(null);

export function BrandNavProvider({ children, initial }: { children: ReactNode; initial?: BrandRoute }) {
  const [stack, setStack] = useState<BrandRoute[]>([initial ?? { view: 'new-brand' }]);
  const go = useCallback<BrandNav['go']>((view, id, query) => {
    setStack((s) => [...s, { view, id, query }]);
  }, []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const value = useMemo<BrandNav>(() => ({ route: stack[stack.length - 1], go, back }), [stack, go, back]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useBrandNav(): BrandNav {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useBrandNav must be used inside <BrandNavProvider>');
  return ctx;
}
