import {registerRoot, Composition} from 'remotion';
import React from 'react';
import * as a from './a'; import * as b from './b'; import * as c from './c';
export const LIST = [
  ['design-gallery', a.Gallery, 240], ['text-and-colours', a.Words, 270], ['sections', a.Sections, 300], ['website-review', a.Website, 270],
  ['youtube', a.Youtube, 270], ['interactive-video', a.Interactive, 210], ['lead-form', b.Lead, 270], ['video-reply', b.Reply, 330],
  ['leads-inbox', b.Leads, 210], ['publish-link', b.Publish, 195], ['personal-links', b.Links, 210], ['qr-embed', b.Qr, 195],
  ['schedule-privacy', c.Schedule, 190], ['analytics', c.Analytics, 195], ['ab-test', c.Ab, 210], ['version-history', c.History, 225],
];
const Root = () => <>{LIST.map(([id, C, d]) => <Composition key={id} id={id} component={C} durationInFrames={d} fps={30} width={1280} height={720} defaultProps={{title: '', how: ''}} />)}</>;
registerRoot(Root);
