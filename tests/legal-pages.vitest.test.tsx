import { describe, it, expect } from 'vitest';
import { LEGAL_PAGES, LEGAL_SLUGS, LEGAL_CONTACT } from '../src/legal/legalPages.js';
import { renderLegalHtml, legalMetadata, legalFooterHtml } from '../src/legal/renderLegal.js';
import { SMARTSOCIAL_HOST, renderSmartSocialHtml } from '../src/smartsocial/renderSmartSocial.js';
import TermsPage, { metadata as termsMeta } from '../app/terms/page.jsx';
import PrivacyPage from '../app/privacy/page.jsx';
import SupportPage from '../app/support/page.jsx';

const BANNED = /OpenHiggsBolt|Open Higgs|HiggsBolt/i;

describe('legal pages', () => {
  it('has terms, privacy and support', () => {
    expect(LEGAL_SLUGS).toEqual(['terms', 'privacy', 'support']);
  });

  it.each(['terms', 'privacy', 'support'])('%s renders as SmartVideo GO AI with legal links and no repo name', (slug) => {
    const html = renderLegalHtml(slug);
    expect(html).toContain('SmartVideo GO AI');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/support"');
    expect(html).toContain(`mailto:${LEGAL_CONTACT}`);
    expect(html).not.toMatch(BANNED);
    expect(JSON.stringify(legalMetadata(slug))).not.toMatch(BANNED);
    expect(legalMetadata(slug).title).toContain('SmartVideo GO AI');
    expect(JSON.stringify(LEGAL_PAGES[slug])).not.toMatch(BANNED);
  });

  it('keeps the sibling app name out of the copy', () => {
    for (const slug of LEGAL_SLUGS) {
      const text = JSON.stringify(LEGAL_PAGES[slug]);
      expect(text).not.toContain('Smart Video AI Studio');
    }
  });

  it('support uses the shared address and links to Terms and Privacy', () => {
    expect(LEGAL_CONTACT).toBe('support@smartvid.app');
    const html = renderLegalHtml('support');
    expect(html).toContain('>Terms of Service</a>');
    expect(html).toContain('>Privacy Policy</a>');
  });

  it('terms say posting needs explicit approval and name the key owner', () => {
    const text = JSON.stringify(LEGAL_PAGES.terms);
    expect(text).toContain('explicitly approve');
    expect(text).toContain('API key you supply');
  });

  it('the app routes render and set titles', () => {
    expect(String(termsMeta.title)).toBe('Terms of Service | SmartVideo GO AI');
    for (const P of [TermsPage, PrivacyPage, SupportPage]) {
      const el: any = (P as any)();
      expect(JSON.stringify(el)).toContain('SmartVideo GO AI');
      expect(JSON.stringify(el)).not.toMatch(BANNED);
    }
  });

  it('SmartSocial links to the new pages', () => {
    expect(SMARTSOCIAL_HOST.termsUrl).toBe('/terms');
    expect(SMARTSOCIAL_HOST.privacyUrl).toBe('/privacy');
    expect(SMARTSOCIAL_HOST.supportUrl).toBe('/support');
    const html = renderSmartSocialHtml();
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/support"');
    expect(html).not.toMatch(BANNED);
  });

  it('the footer links to all three', () => {
    const f = legalFooterHtml();
    expect(f).toContain('/terms');
    expect(f).toContain('/privacy');
    expect(f).toContain('/support');
  });
});
