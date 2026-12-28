// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { builders } from '../../lib/mcpStudios';
import { gatewayStudios } from '../../lib/mcpStudios';
import { classifyRequest } from '../../lib/mcpGateway.js';
import { buildNanoBananaPrompt, CAMERA_MAP, LENS_MAP, FOCAL_PERSPECTIVE, APERTURE_EFFECT, QUICK_PROMPTS } from '../../src/lib/promptUtils.js';
import { customTools } from '../../mcp/tools.js';

const run = async (b) => { const r = await builders(b); return { code: r.statusCode, ...JSON.parse(r.body) }; };

describe('builders studio (Cinema prompt and Image starters)', () => {
  it('cinema prompt equals the studio\'s own builder for the same choices', async () => {
    const [camera, lens, focal, aperture] = [Object.keys(CAMERA_MAP)[1], Object.keys(LENS_MAP)[2], Object.keys(FOCAL_PERSPECTIVE)[3], Object.keys(APERTURE_EFFECT)[1]];
    const r = await run({ action: 'cinema_prompt', prompt: 'a lighthouse', camera, lens, focal_length: focal, aperture });
    expect(r.prompt).toBe(buildNanoBananaPrompt('a lighthouse', camera, lens, focal, aperture));
    expect((await run({ action: 'cinema_prompt', prompt: 'x', camera: 'nope', lens, focal_length: focal, aperture })).code).toBe(400);
    expect((await run({ action: 'cinema_prompt', prompt: '  ', camera, lens, focal_length: focal, aperture })).code).toBe(400);
    expect((await run({ action: 'cinema_options' })).apertures).toEqual(Object.keys(APERTURE_EFFECT));
  });
  it('lists starters and refuses unknown actions', async () => {
    expect((await run({ action: 'enhancers' })).image_starters.length).toBe(QUICK_PROMPTS.length);
    expect((await run({ action: 'save' })).code).toBe(400);
  });
  it('is read-only, needs a signed-in key, and the tools exist', async () => {
    expect(classifyRequest('/studio/builders', 'POST', { action: 'cinema_prompt' }).risk).toBe('read');
    const gw = gatewayStudios();
    const r = await gw.builders({ action: 'enhancers' }, { userId: 'byok' });
    expect(r.statusCode).toBe(401);
    for (const n of ['cinema_options', 'cinema_prompt', 'prompt_starters']) expect(customTools.some((t) => t.name === n), n).toBe(true);
  });
});
