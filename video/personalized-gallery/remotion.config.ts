import path from 'node:path';
import { Config } from '@remotion/cli/config';

// The personalization renderer lives in the app (../../src). Resolve its bare imports from this
// project's node_modules, which pins the same Remotion version the app uses (4.0.499).
const appSrc = path.resolve(process.cwd(), '../../src');

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer('angle');
Config.setConcurrency(4);
Config.overrideWebpackConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: { ...(config.resolve?.alias ?? {}), '@': appSrc },
    modules: [path.resolve(process.cwd(), 'node_modules'), 'node_modules'],
  },
}));
