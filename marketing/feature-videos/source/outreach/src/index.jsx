import {registerRoot, Composition} from 'remotion';
import React from 'react';
import * as a from './a'; import * as b from './b'; import * as c from './c';
export const LIST = [
  ['campaign-types', a.Types, 200], ['recorder', a.Recorder, 220], ['camera-effects', a.Effects, 200], ['teleprompter', a.Prompter, 180],
  ['recording-checks', a.Checks, 180], ['page-wording', a.Wording, 180], ['landing-designs', a.Designs, 180], ['thumbnail-designer', b.Thumbs, 180],
  ['import-csv', b.Import, 180], ['duplicates', b.Dupes, 180], ['review-approve', b.Review, 180], ['generate', b.Generate, 180],
  ['email-thumbnails', b.Orbit, 130], ['reuse-video', b.Reuse, 200],
  ['ai-intro', c.AiIntro, 180], ['personal-page', c.PersonalPage, 200], ['share-dialog', c.ShareDialog, 190], ['email-handoff', c.EmailHandoff, 190],
  ['exports', c.Exports, 180], ['sent-status', c.SentStatus, 190], ['engagement', c.Engagement, 190], ['follow-up', c.FollowUp, 190], ['research', c.Research, 180], ['draft-pages', c.DraftPages, 200],
];
const Root = () => <>{LIST.map(([id, C, d]) => <Composition key={id} id={id} component={C} durationInFrames={d} fps={30} width={1920} height={1080} />)}</>;
registerRoot(Root);
