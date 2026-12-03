// Dev-only: renders many designs at once, each alone over the same clip, to see where each draws and how big.
// Used to choose designs and timings for the reels; not part of the gallery output.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition';
import { addDesignTemplate, applyDesignTemplate } from '@/shared/personalization/preview/presets';
import { buildInputProps } from './buildInput';
import { reelSpecs } from './reels';

const COLS = 4;

export const DesignSheet: React.FC<{ designs: string[]; slot?: 'overlay' | 'intro' }> = ({ designs, slot = 'overlay' }) => {
  const base = reelSpecs()[0];
  const cellW = 1920 / COLS;
  const cellH = 1080 / COLS;
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      {designs.map((id, i) => {
        const input = buildInputProps(base);
        const ctx = { businessName: base.brand.businessName, headline: base.brand.headline, offer: base.brand.offer, cta: base.brand.cta, phone: base.brand.phone, website: base.brand.website, logoUrl: input.brand.logoUrl ?? undefined, productUrl: input.brand.productUrl ?? undefined, serviceUrl: input.brand.productUrl ?? undefined };
        const bare = { ...input.settings, layers: [], showEndCard: false, captions: undefined };
        const settings = slot === 'intro' ? applyDesignTemplate(bare, id, ctx, 'intro') : addDesignTemplate(bare, id, ctx);
        return (
          <div key={id} style={{ position: 'absolute', left: (i % COLS) * cellW, top: Math.floor(i / COLS) * cellH, width: cellW, height: cellH, overflow: 'hidden', outline: '1px solid #444' }}>
            <div style={{ width: 1920, height: 1080, transform: `scale(${1 / COLS})`, transformOrigin: 'top left' }}>
              <PersonalizationComposition {...input} settings={settings} />
            </div>
            <div style={{ position: 'absolute', left: 4, top: 4, background: '#000c', color: '#ff0', font: '600 13px Inter', padding: '1px 4px' }}>{id}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
