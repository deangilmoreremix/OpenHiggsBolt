// Dev-only: renders many designs at once, each alone over the same clip, to see where each draws and how big.
// Used to choose designs and timings for the reels; not part of the gallery output.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition';
import { addDesignTemplate, applyDesignTemplate } from '@/shared/personalization/preview/presets';
import { buildInputProps, SHAPES, type ShapeId } from './buildInput';
import { reelSpecs } from './reels';


/** Grid geometry for a sheet of `count` designs in one shape; the composition is sized to it (see Root). */
export const sheetSize = (shape: ShapeId, count: number, cols = shape === '16x9' ? 4 : 6) => {
  const { width, height } = SHAPES[shape];
  const scale = shape === '16x9' ? 1 / cols : 1 / 3;
  return { cols, scale, cellW: width * scale, cellH: height * scale, width: cols * width * scale, height: Math.ceil(count / cols) * height * scale };
};

export const DesignSheet: React.FC<{ designs: string[]; slot?: 'overlay' | 'intro'; shape?: ShapeId }> = ({ designs, slot = 'overlay', shape = '16x9' }) => {
  const base = reelSpecs()[0];
  const { cols: COLS_, scale, cellW, cellH } = sheetSize(shape, designs.length);
  const { width: stageW, height: stageH } = SHAPES[shape];
  return (
    <AbsoluteFill style={{ background: '#111' }}>
      {designs.map((id, i) => {
        const input = buildInputProps(base, shape);
        const ctx = { businessName: base.brand.businessName, headline: base.brand.headline, offer: base.brand.offer, cta: base.brand.cta, phone: base.brand.phone, website: base.brand.website, logoUrl: input.brand.logoUrl ?? undefined, productUrl: input.brand.productUrl ?? undefined, serviceUrl: input.brand.productUrl ?? undefined };
        const bare = { ...input.settings, layers: [], showEndCard: false, captions: undefined };
        const settings = slot === 'intro' ? applyDesignTemplate(bare, id, ctx, 'intro') : addDesignTemplate(bare, id, ctx);
        return (
          <div key={id} style={{ position: 'absolute', left: (i % COLS_) * cellW, top: Math.floor(i / COLS_) * cellH, width: cellW, height: cellH, overflow: 'hidden', outline: '1px solid #444' }}>
            <div style={{ width: stageW, height: stageH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
              <PersonalizationComposition {...input} settings={settings} />
            </div>
            <div style={{ position: 'absolute', left: 4, top: 4, background: '#000c', color: '#ff0', font: '600 13px Inter', padding: '1px 4px' }}>{id}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
