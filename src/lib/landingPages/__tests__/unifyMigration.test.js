import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('migration 20261229120000_unify_video_replies.sql (static)', () => {
  const sql = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261229120000_unify_video_replies.sql'), 'utf8');
  const code = sql.replace(/^--.*$/gm, '');
  it('changes the shared table only inside a to_regclass guard, so a database without it is skipped with a notice', () => {
    expect(code).toMatch(/to_regclass\('public\.landing_page_video_responses'\) is null/);
    expect(code).toMatch(/raise notice/);
    expect(code.slice(0, code.indexOf('do $$'))).not.toMatch(/alter table/i);
  });
  it('keeps the bucket private with the 50 MiB / WebM+MP4 limits', () => {
    expect(code).toMatch(/values \('page-video-responses', 'page-video-responses', false, 52428800/);
    expect(code).not.toMatch(/public\s*=\s*true/i);
  });
  it('defines owns_landing_page as SECURITY INVOKER with a pinned search_path (no SECURITY DEFINER)', () => {
    expect(code).toMatch(/create or replace function public\.owns_landing_page\(p_page text\)/);
    expect(code).toMatch(/security invoker/);
    expect(code).toMatch(/set search_path = public, pg_temp/);
    expect(code).not.toMatch(/security definer/i);
  });
});

describe('attribution cap vs the database measure', () => {
  it('the worst case capAttribution accepts (many tiny fields) fits the constraint when stored as jsonb text', async () => {
    const { capAttribution, REPLY_ATTRIBUTION_MAX } = await import('../videoReply.js');
    const sql = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261229120000_unify_video_replies.sql'), 'utf8');
    const limit = Number(/char_length\(attribution::text\) <= (\d+)/.exec(sql)[1]);
    const many = {};
    for (let i = 0; i < 400; i++) many[`${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`] = 1;
    const kept = capAttribution(many);
    expect(JSON.stringify(kept).length).toBeLessThanOrEqual(REPLY_ATTRIBUTION_MAX);
    expect(Object.keys(kept).length).toBeGreaterThan(60);
    const jsonbText = `{${Object.entries(kept).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')}}`;
    expect(jsonbText.length).toBeLessThanOrEqual(limit);
  });
});
