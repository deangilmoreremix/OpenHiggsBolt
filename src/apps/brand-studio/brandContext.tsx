'use client';

/**
 * Shared Brand Studio state: the brand list, the active brand and the shell's
 * generation-lifecycle callbacks (so the shell can show toasts / refresh balance).
 */
import { createContext, useContext } from 'react';

export type BrandRow = { id: string; brand_name?: string; url?: string; primary_colors?: string };

export type GenerationHooks = {
  start: () => void;
  end: () => void;
  complete: (data?: { url?: string | null }) => void;
  error: (message: unknown) => void;
};

type BrandCtxValue = {
  brands: BrandRow[];
  refreshBrands: () => void;
  activeBrandId: string | null;
  setActiveBrandId: (id: string | null) => void;
  gen: GenerationHooks;
};

export const BrandCtx = createContext<BrandCtxValue | null>(null);

export function useBrandCtx(): BrandCtxValue {
  const ctx = useContext(BrandCtx);
  if (!ctx) throw new Error('useBrandCtx must be used inside <BrandStudio>');
  return ctx;
}

export const brandLabel = (b: BrandRow) => b.brand_name || b.url || 'Untitled brand';
