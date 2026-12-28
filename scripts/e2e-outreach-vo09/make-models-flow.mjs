// Builds the per-prospect composition models from the project the studio really published (generate-flow.cjs wrote <mode>-project.json).
// Run once inside a throw-away `*.vitest.test.js` that wraps this in `it()` (the studio modules need vitest's transforms), with VO09_OUT set.
import fs from 'node:fs';
import '../../apps/video-outreach/src/lib/outreach/draft.js'; // loads the overlay add-on registry (the studio has it loaded)
import { timelineToComposition } from '../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
export function buildModels(out, mode) {
  const { project, links } = JSON.parse(fs.readFileSync(`${out}/${mode}-project.json`, 'utf8'));
  const models = {};
  for (const l of links) {
    // what the recipient's page does: the profile is the contact id plus the values the link carries
    const q = new URL(l.link).searchParams; const id = q.get('c'); const variables = {};
    for (const [k, v] of q) if (k !== 'c') variables[k] = v;
    const profile = { id, name: id, contact: { firstName: variables.firstName || '', company: variables.company || '' }, variables };
    const model = timelineToComposition(project, { quality: '720p', aspect: '16:9', profile });
    models[`${mode}-${id}`] = { model, variables, layers: model.layers.map((x) => `${x.kind}:${x.type || ''}:${x.id}:${x.from}+${x.durationInFrames}`) };
  }
  fs.writeFileSync(`${out}/${mode}-models.json`, JSON.stringify(models));
  return models;
}
