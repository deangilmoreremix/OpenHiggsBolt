import React from 'react';
import { Composition, staticFile } from 'remotion';
import { StudioPromo, promoDuration, type PromoProps } from './StudioPromo';
import type { StudioMeta } from './meta';
import { T } from './tokens';
import ids from './studios.json';

// One composition per studio id in studios.json. Metadata is read from
// public/studios/<id>/meta.json, which the Playwright capture writes.
export const Root: React.FC = () => (
  <>
    {(ids as string[]).map((id) => (
      <Composition
        key={id}
        id={id}
        component={StudioPromo}
        width={1920}
        height={1080}
        fps={T.fps}
        durationInFrames={900}
        defaultProps={{ meta: undefined as unknown as StudioMeta, bgm: null } as PromoProps}
        calculateMetadata={async ({ props }) => {
          const meta: StudioMeta = await (await fetch(staticFile(`studios/${id}/meta.json`))).json();
          return { durationInFrames: promoDuration(meta, T.fps), props: { ...props, meta } };
        }}
      />
    ))}
  </>
);
