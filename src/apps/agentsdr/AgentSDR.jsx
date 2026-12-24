'use client';

// SmartAgentSDR tab (upstream: AgentSDR): AI sales development platform (apps/agentsdr, vendored from Kandid-ai/AgentSDR, MIT).
// AgentSDR is a Next.js + PostgreSQL server with root-relative URLs, so it cannot be proxied under a path of this app. It runs on its own
// subdomain (same site as this app, so its session cookie works inside the frame) and is framed here; middleware.js adds that origin to the
// CSP frame-src. See docs/AGENTSDR_DEPLOYMENT.md.
//
// There is NO login page. Access follows what the customer bought: /api/smartagentsdr/session checks the Clerk session, the `smart_agent_sdr`
// entitlement and a verified email, and returns a URL carrying a 60-second signed token. The frame loads it, the pod signs the customer in to
// their own workspace, and when that session ends the frame asks this tab for a new one.
//
// Visitors and customers without SmartAgentSDR see a locked preview of the real app (its own menu and sample rows) instead of a sign-in
// notice; any action in it opens the shared UpgradeModal, which sells SmartAgentSDR on its own. A preview never calls the session endpoint,
// so looking at it never wakes the pod.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';
import AgentToolsDock from './AgentToolsDock';

const ENDPOINT = '/api/smartagentsdr/session';
const CHECKOUT_URL = process.env.NEXT_PUBLIC_SMART_AGENT_SDR_CHECKOUT_URL || '/#pricing';
const FOLLOW_UP_LIMIT = 3; // sign-in requests per minute from the frame, so a broken setup cannot loop
// The instructions: one rebranded copy of upstream's docs, published by the SmartVideo site and open to everyone.
const HELP_URL = 'https://smartvid.app/smartagentsdr-help/';
const PREVIEW_LINE = 'Preview — unlock SmartAgentSDR to use it';
const OPENING_LINE = 'Opening your SmartAgentSDR workspace…';

const wrap = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#a1a1aa' };
const btnStyle = { display: 'inline-block', marginTop: 20, padding: '10px 20px', border: '1px solid #d9ff00', borderRadius: 8, background: 'transparent', color: '#d9ff00', fontWeight: 600, fontSize: 14, cursor: 'pointer', textDecoration: 'none' };

function Notice({ title, text, retry, href, hrefLabel }) {
  return (
    <div style={wrap}>
      <div style={{ maxWidth: 420 }}>
        <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>{title}</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{text}</p>
        {href && <a href={href} style={btnStyle}>{hrefLabel}</a>}
        {retry && <div><button type="button" onClick={retry} style={btnStyle}>Try again</button></div>}
      </div>
    </div>
  );
}

/** What to show for each way the server can refuse, when the preview is not the answer. */
function refusal(status, body) {
  if (body?.error === 'email_not_verified') return { title: 'Verify your email first', text: 'Confirm your email address in your SmartVideo account, then open SmartAgentSDR again.' };
  if (body?.error === 'not_configured') return { title: 'SmartAgentSDR is not set up yet', text: 'The service has not been configured on this deployment (SMARTAGENTSDR_URL and SMARTAGENTSDR_SSO_SECRET).' };
  return { title: 'Could not open SmartAgentSDR', text: 'Something went wrong signing you in. Try again in a moment.' };
}

const STYLE = `
.asdr{position:absolute;inset:0;display:flex;flex-direction:column;background:#09090b;color:#fafafa;font-family:Inter,system-ui,sans-serif;font-size:14px;overflow:hidden}
.asdr button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;text-align:left;padding:0}
.asdr-bar{display:flex;align-items:center;gap:10px;padding:7px 16px;border-bottom:1px solid #1f1f23;background:#0c0c0e;font-size:12.5px;color:#a1a1aa;flex-wrap:wrap}
.asdr-bar [data-agentsdr-status]{flex:1;min-width:0}
.asdr-tip{position:fixed;z-index:60;max-width:260px;padding:8px 12px;border-radius:10px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;font-size:12px;line-height:1.45;box-shadow:0 10px 30px rgba(0,0,0,.5);pointer-events:none}
.asdr .asdr-help{color:#d9ff00;font-weight:600;text-decoration:none}
.asdr .asdr-act{padding:4px 12px;border:1px solid #d9ff00;border-radius:8px;color:#d9ff00;font-weight:600;font-size:12.5px}
.asdr-spin{width:10px;height:10px;border:2px solid #3f3f46;border-top-color:#d9ff00;border-radius:50%;animation:asdr-spin 0.9s linear infinite}
@keyframes asdr-spin{to{transform:rotate(360deg)}}
.asdr-body{flex:1;min-height:0;display:flex}
.asdr-side{width:236px;flex-shrink:0;border-right:1px solid #1f1f23;display:flex;flex-direction:column;padding:12px;gap:2px;overflow-y:auto}
.asdr-brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:16px;padding:4px 4px 12px}
.asdr-logo{width:28px;height:28px;border-radius:8px;background:#4f46e5;display:inline-flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0}
.asdr .asdr-search{display:flex;align-items:center;gap:8px;border:1px solid #27272a;border-radius:10px;padding:7px 10px;color:#71717a;margin-bottom:10px;width:100%}
.asdr-search kbd{margin-left:auto;font-size:11px;border:1px solid #27272a;border-radius:4px;padding:0 4px}
.asdr-sec{font-size:12px;color:#71717a;padding:12px 8px 4px}
.asdr .asdr-nav{display:flex;align-items:center;gap:10px;width:100%;padding:7px 8px;border-radius:8px;color:#d4d4d8}
.asdr .asdr-nav:hover{background:#18181b}
.asdr .asdr-nav.on{background:#18181b;color:#fff;font-weight:600}
.asdr-dot{width:16px;height:16px;border-radius:4px;flex-shrink:0;border:1px solid #3f3f46}
.asdr-count{margin-left:auto;font-size:11px;color:#a1a1aa;border:1px solid #27272a;border-radius:6px;padding:0 6px}
.asdr-chev{margin-left:auto;color:#52525b}
.asdr-foot{margin-top:auto;border-top:1px solid #1f1f23;padding-top:8px}
.asdr .asdr-ws{display:flex;align-items:center;gap:10px;margin-top:8px;border:1px solid #27272a;border-radius:12px;padding:8px;width:100%}
.asdr-ws small{display:block;color:#a1a1aa;font-size:12px}
.asdr-main{flex:1;min-width:0;overflow:auto;padding:24px 28px}
.asdr-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.asdr-head h1{margin:0;font-size:24px;font-weight:700}
.asdr-head p{margin:4px 0 0;color:#a1a1aa}
.asdr .asdr-primary{border:1px solid #d9ff00;color:#d9ff00;border-radius:8px;padding:8px 14px;font-weight:600;white-space:nowrap}
.asdr-tabs{display:flex;gap:20px;border-bottom:1px solid #27272a;margin:20px 0 16px}
.asdr .asdr-tabs button{padding:8px 2px;color:#a1a1aa}
.asdr .asdr-tabs button.on{color:#fff;border-bottom:2px solid #d9ff00}
.asdr-card{border:1px solid #27272a;border-radius:14px;overflow:hidden}
.asdr-cardhead{display:flex;align-items:center;gap:10px;padding:14px 16px}
.asdr-cardhead strong{display:block}
.asdr-cardhead small{color:#a1a1aa}
.asdr .asdr-find{margin-left:auto;border:1px solid #27272a;border-radius:8px;padding:7px 12px;color:#71717a;min-width:180px}
.asdr .asdr-filter{border:1px solid #27272a;border-radius:8px;padding:7px 12px}
.asdr table{width:100%;border-collapse:collapse}
.asdr th{text-align:left;font-weight:500;color:#a1a1aa;background:#111113;padding:10px 16px;font-size:13px}
.asdr td{padding:10px 16px;border-top:1px solid #18181b;vertical-align:middle}
.asdr tr.asdr-row{cursor:pointer}
.asdr tr.asdr-row:hover td{background:#111113}
.asdr td small{display:block;color:#a1a1aa;font-size:12px}
.asdr-av{width:30px;height:30px;border-radius:50%;background:#27272a;display:inline-flex;align-items:center;justify-content:center;font-size:11px;color:#d4d4d8;margin-right:10px;flex-shrink:0}
.asdr-who{display:flex;align-items:center}
.asdr-reach{display:flex;gap:8px}
.asdr-reach i{width:12px;height:12px;border-radius:3px;display:inline-block}
.asdr-pill{display:inline-block;font-size:12px;border-radius:6px;padding:1px 8px;border:1px solid}
.asdr-pill.g{color:#4ade80;border-color:#166534;background:#052e16}
.asdr-pill.r{color:#f87171;border-color:#7f1d1d;background:#2a0a0a}
.asdr-pill.o{color:#fb923c;border-color:#7c2d12;background:#2a1205}
@media (max-width:760px){.asdr-side{display:none}.asdr-hide-sm{display:none}.asdr-main{padding:16px}.asdr .asdr-find{display:none}}
`;

const NAV = [
  [null, [['Analytics']]],
  ['CRM', [['Action required', { count: 12 }], ['Funnel', { group: true }], ['Leads', { on: true }], ['Meetings'], ['Sequences']]],
  ['Outreach', [['Email', { group: true, color: '#f97316' }], ['LinkedIn', { group: true, color: '#3b82f6' }], ['WhatsApp', { group: true, color: '#22c55e' }]]],
  ['Data', [['Tables'], ['Prospecting', { group: true }]]],
];
const FOOTER = [['Developers', { group: true }], ['Settings'], ['Help']];
// Made-up people and companies (sample data only).
const ROWS = [
  ['Maya Ellison', 'Head of Growth', 'Brightline', 'brightline.example', 'Series B founders · Q4', 'g', 'Interested · Trial requested', 'AI change · Action required'],
  ['Omar Haddad', 'Head of Demand Generation', 'Northwind', 'northwind.example', 'Series B founders · Q4', 'r', 'Not interested · Not right now', 'Due Dec 3'],
  ['Liam Novak', 'SDR Manager', 'Kestrel Pay', 'kestrelpay.example', 'Series B founders · Q4', 'g', 'Interested · Information requested', 'AI change · Due Dec 3'],
  ['Ryan Holloway', 'Chief Operating Officer', 'Fernway', 'fernway.example', 'RevOps leaders · US', 'g', 'Interested · Meeting no-show', ''],
  ['Diego Ortiz', 'Revenue Operations Manager', 'Lumen Labs', 'lumenlabs.example', 'RevOps leaders · US', 'g', 'Interested · Meeting done', 'Next action Dec 7'],
  ['Alina Esposito', 'Co-founder', 'Quillstack', 'quillstack.example', 'Series B founders · Q4', 'o', 'Other · Left company', ''],
  ['Hannah Berg', 'Director of Business Development', 'Tidewater', 'tidewater.example', 'Series B founders · Q4', 'o', 'Other · Out of office', ''],
  ['Nadia Kapoor', 'SDR Manager', 'Orbitly', 'orbitly.example', 'RevOps leaders · US', 'r', 'Not interested · Not right now', 'Next action Dec 31'],
];

// Hover help for the preview's controls. The real workspace has its own tooltips (apps/agentsdr/host/overlay/src/components/help).
const TIPS = {
  unlock: 'See the plans and open your own SmartAgentSDR workspace.',
  Search: 'Jump to any page or action.',
  Analytics: 'Sends, opens, replies and meetings over time across every channel. Pick a date range and channel to see what is working.',
  'Action required': 'Your to-do queue: replies to review, AI drafts to approve and tasks that are due. Nothing drafted is sent until you approve it.',
  Funnel: 'Every deal in stage columns. Drag a card to move a lead along. Filter by stage and save your own views.',
  Leads: 'Your people and companies, imported from CSV or Excel or added by hand. Open a person to see every message with them.',
  Meetings: 'Booked and recorded meetings from Google Calendar and Fathom. See recordings and notes beside each lead.',
  Sequences: 'Timed follow-up steps that stop when the lead replies. Write the steps once, then assign them to a stage.',
  Email: 'Email campaigns, and one inbox for replies from all your mailboxes. Needs a connected Google Workspace mailbox.',
  LinkedIn: 'Connection requests and messages from your LinkedIn account. Needs an account connected through Unipile.',
  WhatsApp: 'WhatsApp message and call campaigns. Needs a linked number.',
  Tables: 'Spreadsheet-style tables with AI columns that fill in missing details. You supply the data provider keys.',
  Prospecting: 'Check and score company websites against your criteria. Then find contacts at the sites that qualify.',
  Developers: 'LinkedIn connections, job history and webhooks. Use it to check LinkedIn activity.',
  Settings: 'Mailboxes, accounts, sending limits, AI and your knowledge base. Set these up before your first campaign.',
  Help: 'Instructions for every part of SmartAgentSDR.',
  Workspace: 'Your own private workspace. No one else sees your leads.',
  'Import people': 'Add people from a CSV or Excel file.',
  People: 'Everyone you can reach, one row each.',
  Companies: 'The same people grouped by employer.',
  'Search people': 'Find a person by name or company.',
  Filter: 'Show only the rows that match your conditions.',
};

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const btn = (cls, text, action) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.setAttribute('data-preview-action', action || text);
  if (TIPS[action || text]) b.setAttribute('data-tip', TIPS[action || text]);
  return b;
};
// The preview's styled tooltip, on hover and keyboard focus. Returns the function that takes it down.
function helpTips(root) {
  let tip = null;
  const hide = () => { tip?.remove(); tip = null; };
  const show = (e) => {
    const t = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
    hide();
    if (!t) return;
    tip = el('div', 'asdr-tip', t.getAttribute('data-tip'));
    tip.setAttribute('role', 'tooltip');
    (root.querySelector('.asdr') || root).append(tip);
    const r = t.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 270))}px`;
    tip.style.top = `${r.bottom + 70 > window.innerHeight ? r.top - tip.offsetHeight - 8 : r.bottom + 8}px`;
  };
  const events = [['pointerover', show], ['focusin', show], ['pointerleave', hide], ['focusout', hide], ['pointerdown', hide]];
  for (const [name, fn] of events) root.addEventListener(name, fn);
  return () => { hide(); for (const [name, fn] of events) root.removeEventListener(name, fn); };
}

const initials = (name) => name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

function navRow(label, opts = {}) {
  const b = btn(`asdr-nav${opts.on ? ' on' : ''}`, undefined, label);
  const dot = el('span', 'asdr-dot');
  if (opts.color) { dot.style.background = opts.color; dot.style.borderColor = opts.color; }
  b.append(dot, el('span', '', label));
  if (opts.count) b.append(el('span', 'asdr-count', String(opts.count)));
  else if (opts.group) b.append(el('span', 'asdr-chev', '›'));
  return b;
}

function buildPreview() {
  const root = el('div', 'asdr');
  root.setAttribute('data-agentsdr-preview', '');
  root.append(el('style', '', STYLE));

  const bar = el('div', 'asdr-bar');
  const spin = el('span', 'asdr-spin');
  const status = el('span', '', PREVIEW_LINE);
  status.setAttribute('data-agentsdr-status', '');
  status.setAttribute('role', 'status');
  const action = btn('asdr-act', 'Unlock', 'unlock');
  const help = el('a', 'asdr-help', 'SmartAgentSDR Help');
  help.href = HELP_URL;
  help.target = '_blank';
  help.rel = 'noopener';
  bar.append(spin, status, help, action);

  const side = el('nav', 'asdr-side');
  side.setAttribute('aria-label', 'SmartAgentSDR preview menu');
  const brand = el('div', 'asdr-brand');
  brand.append(el('span', 'asdr-logo', 'AI'), el('span', '', 'SmartAgentSDR'));
  const search = btn('asdr-search', undefined, 'Search');
  search.append(el('span', '', 'Search or jump to…'), el('kbd', '', '⌘K'));
  side.append(brand, search);
  for (const [section, items] of NAV) {
    if (section) side.append(el('div', 'asdr-sec', section));
    for (const [label, opts] of items) side.append(navRow(label, opts));
  }
  const foot = el('div', 'asdr-foot');
  for (const [label, opts] of FOOTER) foot.append(navRow(label, opts));
  const ws = btn('asdr-ws', undefined, 'Workspace');
  const wsText = el('span');
  wsText.append(el('span', '', 'Your workspace'), el('small', '', 'Sample data'));
  ws.append(el('span', 'asdr-logo', 'W'), wsText);
  foot.append(ws);
  side.append(foot);

  const main = el('main', 'asdr-main');
  const head = el('div', 'asdr-head');
  const words = el('div');
  words.append(el('h1', '', 'Leads'), el('p', '', 'Every person and company you can reach, with their outreach and CRM state.'));
  head.append(words, btn('asdr-primary', 'Import people'));
  const tabs = el('div', 'asdr-tabs');
  tabs.append(btn('on', 'People'), btn('', 'Companies'));

  const card = el('div', 'asdr-card');
  const cardHead = el('div', 'asdr-cardhead');
  const title = el('div');
  title.append(el('strong', '', 'People'), el('small', '', '700 people'));
  cardHead.append(title, btn('asdr-find', 'Search people…', 'Search people'), btn('asdr-filter', 'Filter'));
  const table = el('table');
  const thead = el('thead');
  const hr = el('tr');
  [['Name'], ['Company'], ['Reach', 'asdr-hide-sm'], ['Outreach', 'asdr-hide-sm'], ['CRM']].forEach(([t, c]) => hr.append(el('th', c, t)));
  thead.append(hr);
  const tbody = el('tbody');
  for (const [name, role, company, domain, campaign, tone, crm, next] of ROWS) {
    const tr = el('tr', 'asdr-row');
    tr.setAttribute('data-preview-action', `Open ${name}`);
    tr.setAttribute('data-tip', `Open ${name}’s details and history.`);
    const who = el('td');
    const whoWrap = el('div', 'asdr-who');
    const whoText = el('div');
    whoText.append(el('span', '', name), el('small', '', role));
    whoWrap.append(el('span', 'asdr-av', initials(name)), whoText);
    who.append(whoWrap);
    const co = el('td');
    co.append(el('span', '', company), el('small', '', domain));
    const reach = el('td', 'asdr-hide-sm');
    const icons = el('div', 'asdr-reach');
    for (const c of ['#f97316', '#3b82f6', '#52525b']) { const i = el('i'); i.style.background = c; icons.append(i); }
    reach.append(icons);
    const out = el('td', 'asdr-hide-sm', campaign);
    const crmCell = el('td');
    crmCell.append(el('span', `asdr-pill ${tone}`, crm));
    if (next) crmCell.append(el('small', '', next));
    tr.append(who, co, reach, out, crmCell);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  card.append(cardHead, table);
  main.append(head, tabs, card);

  const body = el('div', 'asdr-body');
  body.append(side, main);
  root.append(bar, body);

  /** mode: 'locked' (visitor / not bought), 'opening' (a buyer's workspace is on its way), 'error' (a buyer's workspace did not open). */
  root.setMode = (mode, line) => {
    root.dataset.mode = mode;
    spin.hidden = mode !== 'opening';
    status.textContent = line || (mode === 'opening' ? OPENING_LINE : mode === 'error' ? GENERIC_ERROR : PREVIEW_LINE);
    action.hidden = mode === 'opening';
    action.textContent = mode === 'error' ? 'Retry' : 'Unlock';
    action.setAttribute('data-preview-action', mode === 'error' ? 'retry' : 'unlock');
  };
  root.setMode('locked');
  return root;
}


const previewHtml = (() => {
  let cached = '';
  return () => {
    if (!cached) cached = buildPreview().outerHTML;
    return cached;
  };
})();

// ---- The tab -----------------------------------------------------------------------------------------------------------

export default function AgentSDR() {
  const [view, setView] = useState({ kind: 'loading' });
  const frameRef = useRef(null);
  const originRef = useRef('');
  const recent = useRef([]);
  const previewRef = useRef(null);
  const { openUpgradeModal, hasSmartAgentSdr, isSuperUser, isSignedIn } = useSmartVideoAccess();
  const buyer = Boolean(isSignedIn && (hasSmartAgentSdr || isSuperUser));

  const open = useCallback(async () => {
    const clerk = typeof window !== 'undefined' ? window.Clerk : undefined;
    if (!clerk?.session) { setView({ kind: 'preview' }); return; } // visitor: never call the endpoint
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (res.ok && typeof body.url === 'string') {
        originRef.current = new URL(body.url).origin;
        setView({ kind: 'frame', url: body.url });
        return;
      }
      // Signed out, or not bought: the locked preview (its clicks open the UpgradeModal).
      if (res.status === 401 || (res.status === 403 && body?.error === 'PAYMENT_REQUIRED')) { setView({ kind: 'preview' }); return; }
      setView({ kind: 'notice', ...refusal(res.status, body) });
    } catch {
      setView({ kind: 'notice', ...refusal(0, null) });
    }
  }, []);

  useEffect(() => { open(); }, [open]);

  // A purchase or sign-in made in the UpgradeModal moves the visitor into their workspace without a reload.
  useEffect(() => { if (buyer) open(); }, [buyer, open]);

  // The frame's own pages say "ask SmartVideo for a new sign-in" when its session has ended. Only that frame, from the pod's origin.
  useEffect(() => {
    const onMessage = (e) => {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow || e.origin !== originRef.current || e.data?.type !== 'smartagentsdr:reauth') return;
      const now = Date.now();
      recent.current = recent.current.filter((t) => now - t < 60_000);
      if (recent.current.length >= FOLLOW_UP_LIMIT) {
        setView({ kind: 'notice', title: 'Could not keep you signed in', text: 'SmartAgentSDR did not accept the sign-in. Try again in a moment.' });
        return;
      }
      recent.current.push(now);
      open();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  // The preview is built once; its clicks open the shared UpgradeModal.
  useEffect(() => {
    if (view.kind !== 'preview' || !previewRef.current) return;
    const el = previewRef.current;
    const onClick = (e) => {
      const t = e.target instanceof Element ? e.target.closest('[data-preview-action]') : null;
      if (!t) return;
      e.preventDefault();
      openUpgradeModal('agentsdr');
    };
    el.addEventListener('click', onClick);
    const removeTips = helpTips(el);
    return () => { removeTips(); el.removeEventListener('click', onClick); };
  }, [view.kind, openUpgradeModal]);

  if (view.kind === 'loading') return <Notice title="Opening SmartAgentSDR…" text="Signing you in with your SmartVideo account." />;
  if (view.kind === 'notice') return <Notice {...view} retry={open} />;
  if (view.kind === 'preview') {
    return <div ref={previewRef} style={{ position: 'absolute', inset: 0 }} dangerouslySetInnerHTML={{ __html: previewHtml() }} />;
  }
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 'none', display: 'flex', justifyContent: 'flex-end', padding: '6px 14px', borderBottom: '1px solid #27272a', fontSize: 13 }}>
        <a href={HELP_URL} target="_blank" rel="noopener" style={{ color: '#d9ff00', textDecoration: 'none', fontWeight: 600 }}>SmartAgentSDR Help</a>
      </div>
      <iframe
        ref={frameRef}
        title="SmartAgentSDR"
        src={view.url}
        allow="clipboard-write; fullscreen; microphone"
        style={{ width: '100%', flex: 1, minHeight: 0, border: 0, display: 'block' }}
      />
      <AgentToolsDock />
    </div>
  );
}
