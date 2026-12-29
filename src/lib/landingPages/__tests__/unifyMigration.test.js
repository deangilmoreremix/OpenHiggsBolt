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
