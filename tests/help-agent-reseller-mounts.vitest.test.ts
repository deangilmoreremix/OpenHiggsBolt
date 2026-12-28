import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Ask GO AI on the reseller pages', () => {
  const pages: Array<[string, string]> = [
    ['app/academy/reseller/page.tsx', 'the Reseller Training Academy'],
    ['app/academy/reseller/launch/page.tsx', 'the Reseller Setup Walkthrough'],
    ['app/academy/reseller/apps/[appId]/page.tsx', 'this app workshop'],
    ['app/reseller/deployment/page.js', 'the Reseller Deployment Center'],
  ];

  it.each(pages)('%s mounts the assistant on the Apps guide', (file, label) => {
    const src = read(file);
    expect(src).toContain("import HelpAgent from '@/components/help/HelpAgent'");
    expect(src).toContain(`<HelpAgent studioId="apps" studioLabel="${label}" />`);
  });

  it('keeps the assistant off the locked reseller training view', () => {
    expect(read('app/academy/reseller/page.tsx')).toContain('{entitled && <HelpAgent');
  });
});
