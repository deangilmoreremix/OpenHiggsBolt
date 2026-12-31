import {registerRoot, Composition} from 'remotion';
import React from 'react';
import * as v from './v';
const LIST = [['goviral-feed', v.Feed, 160], ['goviral-search', v.Search, 180], ['goviral-filters', v.Filters, 170], ['goviral-views', v.Views, 170], ['goviral-endless', v.Endless, 170],
  ['goviral-copy-prompt', v.Copy, 150], ['goviral-player', v.Player, 170], ['goviral-video-prompts', v.VideoPrompts, 180], ['goviral-create-style', v.Create, 180], ['goviral-personalize', v.Personalize, 190],
  ['aiapps-search', v.AppSearch, 180], ['aiapps-live-demo', v.LiveDemo, 170], ['aiapps-deploy-guide', v.Guide, 160], ['aiapps-vercel-deploy', v.Vercel, 160], ['aiapps-deployment-center', v.Center, 170]];
const Root = () => <>{LIST.map(([id, C, d]) => <Composition key={id} id={id} component={C} durationInFrames={d} fps={30} width={1920} height={1080} />)}</>;
registerRoot(Root);
