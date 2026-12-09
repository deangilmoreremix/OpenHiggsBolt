// Writes seed.json for the fake Supabase: two published pages, one draft, one contact.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { defaultConfig } = await import(path.join(root, 'src/lib/landingPages/templates.js'));
const mk = (id, tpl, published = true) => ({ id, clerk_user_id: 'user_x', title: `Demo ${tpl}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 4, source: {}, config: defaultConfig(tpl, { title: 'Demo' }), published, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
// A published page whose video has interactive cues (chapters, two timed buttons, a hotspot, an end screen).
const cuePage = mk('CuePage0001', 'puck-spark');
const hero = JSON.stringify(cuePage.config.puck).includes('SparkHero') ? 'SparkHero' : null;
const cues = JSON.stringify([
  { id: 'c1', type: 'chapter', start: 0, label: 'Intro' }, { id: 'c2', type: 'chapter', start: 3, label: 'Details' },
  { id: 'b1', type: 'cta', start: 1, label: 'Book a call', action: { kind: 'link', value: 'https://example.com/book' } },
  { id: 'h1', type: 'hotspot', start: 1, end: 5, label: 'See pricing', x: 0.4, y: 0.4, action: { kind: 'link', value: 'https://example.com/pricing' } },
  { id: 'e1', type: 'end', start: 0, label: 'Thanks for watching' },
]);
const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n && typeof n === 'object') { if (n.type === hero && n.props) n.props.viewerCues = cues; Object.values(n).forEach(put); } };
put(cuePage.config.puck);
// A published page with a proposal acceptance block (VP-089).
const proposalPage = mk('ProposalPg01', 'puck-starter');
proposalPage.config.puck.content.push({ type: 'ProposalAcceptance', props: { id: 'ProposalAcceptance-e2e', title: 'Your proposal', proposalText: 'Hello {{firstname|there}}.\nWe will produce six personalised videos.', version: 2, consentLabel: 'I have read this proposal and agree to proceed', buttonLabel: 'Accept this proposal', successText: 'Thank you. Your acknowledgment has been recorded.' } });
const pages = { ProposalPg01: proposalPage, CuePage0001: cuePage, SparkPage01: mk('SparkPage01', 'puck-spark'), StartPage01: mk('StartPage01', 'puck-starter'), DraftPage01: mk('DraftPage01', 'puck-starter', false) };
fs.writeFileSync(path.join(here, 'seed.json'), JSON.stringify({ pages, contacts: { contactMaya1: { id: 'contactMaya1', page_id: 'StartPage01', fields: { firstname: 'Maya', company: 'Brightline', email: 'maya@x.io' } } }, leads: [], events: [] }));
console.log('seed written:', Object.keys(pages).join(', '));
