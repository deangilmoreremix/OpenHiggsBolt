import fs from 'fs';
import path from 'path';
import type { DemoStudio } from '../studios';

// Auto-registers every other file in this folder. Each must `export default`
// a DemoStudio or DemoStudio[]. No manual registration, so parallel work never collides here.
export const DEFS: DemoStudio[] = fs
  .readdirSync(__dirname)
  .filter((f) => /\.ts$/.test(f) && f !== 'index.ts')
  .sort()
  .flatMap((f) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(path.join(__dirname, f));
    const d = mod.default ?? mod;
    return Array.isArray(d) ? d : [d];
  });
