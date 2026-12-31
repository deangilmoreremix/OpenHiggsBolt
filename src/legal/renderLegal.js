// HTML for the public legal pages (/terms, /privacy, /support). Pure string functions. Reuses the public Studio Guides look
// (GUIDE_CSS) so the pages match the app's other public pages.
import { LEGAL_APP_NAME, LEGAL_PAGES, LEGAL_SITE_ORIGIN, LEGAL_URLS } from './legalPages.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const LEGAL_CSS = `
.sg-legal{max-width:820px;padding-top:36px;padding-bottom:40px}
.sg-legal h1{font-size:clamp(28px,5vw,40px);line-height:1.15;margin:0 0 8px;letter-spacing:-.02em}
.sg-legal h2{font-size:20px;margin:0 0 10px;color:#fff}
.sg-legal p,.sg-legal li{color:#cfd3dc}
.sg-legal ul{padding-left:20px;display:grid;gap:8px}
.sg-legal a{color:var(--accent)}
.sg-legal-sec{padding:22px 0 0;scroll-margin-top:80px}
.sg-legal-toc{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 20px;margin:20px 0 8px}
.sg-legal-toc ol{margin:8px 0 0;padding-left:20px;columns:2;column-gap:28px;font-size:14px}
.sg-legal-toc a{color:var(--mute);text-decoration:none}.sg-legal-toc a:hover{color:var(--accent)}
.sg-legal-foot nav{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:8px}
@media (max-width:640px){.sg-legal-toc ol{columns:1}}
`;

const topBar = () => `<header class="sg-top"><div class="sg-wrap">
  <a class="sg-logo" href="/">SmartVideo <span>GO AI</span></a>
  <nav aria-label="Main">
    <a href="/studios/" class="hide-sm">All studio guides</a>
    <a href="/studio" class="hide-sm">Open the app</a>
    <a href="/sign-up" class="sg-btn primary">Get started</a>
  </nav></div></header>`;

/** Footer shared by the three pages: links to Terms, Privacy and Support. */
export const legalFooterHtml = () => `<footer class="sg-foot sg-legal-foot"><div class="sg-wrap">
  <span>© ${new Date().getFullYear()} ${esc(LEGAL_APP_NAME)}</span>
  <nav aria-label="Legal"><a href="${LEGAL_URLS.terms}">Terms of Service</a><a href="${LEGAL_URLS.privacy}">Privacy Policy</a><a href="${LEGAL_URLS.support}">Support</a><a href="/">Home</a></nav></div></footer>`;

export function renderLegalHtml(slug) {
  const page = LEGAL_PAGES[slug];
  if (!page) return '';
  const block = (b) => (typeof b === 'string' ? `<p>${esc(b)}</p>` : `<ul>${b.list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>`);
  const withLinks = (html) => html
    .replace(/support@smartvid\.app/g, '<a href="mailto:support@smartvid.app">support@smartvid.app</a>');
  const toc = page.sections.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.heading)}</a></li>`).join('');
  const secs = page.sections.map((s) => `<section class="sg-legal-sec" id="${esc(s.id)}"><h2>${esc(s.heading)}</h2>${withLinks(s.body.map(block).join(''))}</section>`).join('');
  const related = slug === 'support'
    ? `<section class="sg-legal-sec" id="policies"><h2>Our policies</h2><p>Read the <a href="${LEGAL_URLS.terms}">Terms of Service</a> and the <a href="${LEGAL_URLS.privacy}">Privacy Policy</a>.</p></section>`
    : '';
  const toc2 = slug === 'support' ? '' : `<nav class="sg-legal-toc" aria-label="Contents"><strong>Contents</strong><ol>${toc}</ol></nav>`;
  return `<div class="sg" data-legal="${esc(slug)}">${topBar()}<main class="sg-wrap sg-legal">
    <h1>${esc(page.title)}</h1>
    <p class="sg-sub">${esc(page.operator)} · Last updated <time datetime="${esc(page.updated)}">${esc(page.updatedLabel)}</time></p>
    <p>${esc(page.intro)}</p>
    ${toc2}
    ${secs}${related}
  </main>${legalFooterHtml()}</div>`;
}

/** Next.js metadata for a legal page. */
export function legalMetadata(slug) {
  const page = LEGAL_PAGES[slug];
  const title = `${page.title} | ${LEGAL_APP_NAME}`;
  const url = `${LEGAL_SITE_ORIGIN}${LEGAL_URLS[slug]}`;
  return {
    title,
    description: page.description,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: LEGAL_APP_NAME, url, title, description: page.description },
    twitter: { card: 'summary', title, description: page.description },
  };
}
