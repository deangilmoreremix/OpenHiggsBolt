import { describe, it, expect } from 'vitest';
import { PUBLIC_COLUMNS } from '../server/pages.js';
import { accessFor } from '../enhance/publishing.js';

// Regression: a public read selected PUBLIC_COLUMNS, which lacked `published`, so accessFor() saw every
// published page as unpublished and returned 404 to every visitor except the owner.
describe('public page read columns', () => {
  const project = (row) => Object.fromEntries(PUBLIC_COLUMNS.split(',').map((c) => c.trim()).map((c) => [c, row[c]]));
  const published = { id: 'AbCd1234EfGh', title: 't', video_url: 'https://x.test/v.mp4', poster_url: null, duration: 1, config: {}, published: true, updated_at: 'now' };

  it('selects the published flag', () => {
    expect(PUBLIC_COLUMNS.split(',').map((c) => c.trim())).toContain('published');
  });

  it('lets an anonymous visitor see a published public page read with only the public columns', () => {
    const decision = accessFor(project(published), { isOwner: false });
    expect(decision.allowed).toBe(true);
    expect(decision.status).toBe(200);
  });

  it('still hides an unpublished page from visitors', () => {
    expect(accessFor(project({ ...published, published: false }), { isOwner: false }).allowed).toBe(false);
  });
});
