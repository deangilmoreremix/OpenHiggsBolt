'use client';

// SmartReports tab (upstream: calesthio/PhantomReach, AGPL-3.0): local business audits (Google Business Profile, reviews, competitors, PageSpeed,
// tech stack) exported as PDF, DOCX, PPTX or XLSX. The vendored app is apps/smartreports.
//
// It is a Next.js + SQLite server with root-relative URLs, so it cannot be proxied under a path of this app. It runs on its own origin
// (smartreports.smartvid.app, one Beam pod shared with smartvid.app) and is framed here; middleware.js adds that origin to the CSP frame-src.
// Upstream has no sign-in, so the pod puts an access gate in front of it (apps/smartreports-brand/gateway). This tab asks
// app/api/smartreports/session for a URL carrying a token signed for 60 seconds, loads it in the frame, and the gate sets its own session cookie.
// See docs/SMARTREPORTS_DEPLOYMENT.md.
//
// Anyone can open the tab. Buyers get the service; everyone else gets an Unlock button (the shared UpgradeModal), never the service itself.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';
import { ENTITLEMENTS } from '@/access/entitlements';
import { saveBriefing } from '@/src/lib/smartsales/briefing';
import { openSmartSalesHref } from '@/src/lib/smartsalesNav';
import { openBusinessPractice } from '@/src/lib/smartsalesLinks.js';
import { OPEN_VIDEO_PAGES_EVENT } from '@/src/apps/video-pages/LandingPagePicker';
import { auditPageSeed } from '@/src/lib/smartreports/auditPage';
import { useDemoPersonalize } from '@/src/shared/personalization/DemoPersonalizeProvider';
import { HANDOFF_ACTIONS, addProspectToDraftLocked, briefingFromHandoff, clientFromHandoff, hostMessage, isHello, parseHandoff, personalizeSourceFromHandoff, saveHandoffSlot, withAuditParams } from '@/src/lib/smartreports/handoff';

export const SMARTREPORTS_SOURCE_URL = 'https://github.com/deangilmoreremix/openhiggsbolt/tree/main/apps/smartreports';
const SESSION_ENDPOINT = '/api/smartreports/session';
const REAUTH_LIMIT = 3; // sign-in requests per minute from the frame, so a broken setup cannot loop
const HANDOFF_LIMIT = 10; // handoffs per minute from the frame

/** What the session endpoint's answer means: { url, origin } to open, or { problem } = 'locked' | 'not_configured' | 'unavailable'. */
export function readSessionAnswer(status, body) {
  if (status === 200 && typeof body?.url === 'string') {
    try {
      const u = new URL(body.url);
      if (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) return { url: u.href, origin: u.origin };
    } catch { /* not a web address */ }
    return { problem: 'unavailable' };
  }
  if (status === 401 || status === 403) return { problem: 'locked' };
  if (status === 503 && body?.error === 'not_configured') return { problem: 'not_configured' };
  return { problem: 'unavailable' };
}

async function requestSignInUrl() {
  try {
    const res = await fetch(SESSION_ENDPOINT, { method: 'POST', credentials: 'same-origin' });
    return readSessionAnswer(res.status, await res.json().catch(() => ({})));
  } catch {
    return { problem: 'unavailable' };
  }
}

const wrap = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#a1a1aa' };
const btnStyle = { display: 'inline-block', marginTop: 20, padding: '10px 20px', border: '1px solid #d9ff00', borderRadius: 8, background: 'transparent', color: '#d9ff00', fontWeight: 700, fontSize: 14, cursor: 'pointer' };

function Notice({ title, text, action }) {
  return (
    <div style={wrap}>
      <div style={{ maxWidth: 420 }}>
        <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>{title}</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{text}</p>
        {action && <button type="button" onClick={action.run} style={btnStyle}>{action.label}</button>}
      </div>
    </div>
  );
}

/** What happens when the framed service hands a business to one of this app's studios. It only opens the studio with the business filled in: nothing is created, published or sent. Returns a short notice when it could not. */
export function runHandoff({ action, payload }, { requireEntitlement, openPersonalize, store, notify } = {}) {
  if (action === 'practice') {
    const briefing = briefingFromHandoff(payload);
    if (!briefing) return 'That business could not be opened in SmartSales AI.';
    // saveBriefing keeps the older briefing when the browser will not store a new one, and SmartSales would then practise with that business's facts instead. So it opens only after a save.
    const go = () => {
      if (!saveBriefing(briefing)) return 'This browser would not keep the business for SmartSales AI, so practice was not opened.';
      openSmartSalesHref(openBusinessPractice({ source: 'smartreports', businessName: briefing.businessName }));
      return '';
    };
    // SmartSales AI keeps its own purchase check; when that runs later, a failure reaches the person through notify.
    if (typeof requireEntitlement === 'function') { void requireEntitlement(ENTITLEMENTS.SMART_SALES_AI, () => { const m = go(); if (m && typeof notify === 'function') notify(m); }); return ''; }
    return go();
  }
  if (action === 'thumbnail') {
    if (!saveHandoffSlot(payload, 'thumbnail')) return 'This browser would not keep the business for the thumbnail designer.';
    window.dispatchEvent(new CustomEvent('storyboard:send-to', { detail: { target: 'thumbnail-studio' } }));
    return '';
  }
  if (action === 'video-page') {
    // Opens Video Pages with the audit's copy ready (text only: findings with where and when they were seen, recommendations, services, and package prices only if the person set them).
    // The person still picks a design and adds their own video or picture, and nothing is saved or published until they press Save (which makes a draft).
    const seed = auditPageSeed(payload);
    if (!seed) return 'This audit has no business name for Video Pages to use.';
    window.dispatchEvent(new CustomEvent(OPEN_VIDEO_PAGES_EVENT, { detail: { auditSeed: seed } }));
    return '';
  }
  if (action === 'personalize') {
    // Opens the shared Personalization modal on its first step with the client form filled in from the audit. There is no picture or video yet: the person adds
    // their own. The modal keeps its own purchase checks; this only raises the upgrade prompt up front, as every studio does.
    if (typeof openPersonalize !== 'function') return 'Personalization is not available here.';
    const go = () => openPersonalize({
      source: personalizeSourceFromHandoff(payload), access: 'authenticated', originStudio: 'smartreports',
      initialClient: clientFromHandoff(payload), initialGuidedStep: 1, ...(payload.brand.colors[0] ? { initialBrandColors: { primary: payload.brand.colors[0] } } : {}),
    });
    if (typeof requireEntitlement === 'function') void requireEntitlement(ENTITLEMENTS.SMARTVIDEO_GO, go); else go();
    return '';
  }
  if (action === 'outreach') {
    // Adds the audited business to the Video Outreach campaign DRAFT as a prospect (it needs the business email the website published), then opens Video Outreach, an
    // add-on that keeps its own purchase check. Nothing is sent, scheduled or published: the person uses the studio's own buttons.
    // The write waits for the draft's Web Lock (see addProspectToDraftLocked), so it is asynchronous: the result reaches the person through notify.
    const say = (m) => { if (typeof notify === 'function') notify(m); };
    void addProspectToDraftLocked(payload, store).then((added) => {
      if (!added.ok) {
        say(added.reason === 'no-email' ? 'This website published no business email, so there is nothing to add to a campaign. Add the contact in Video Outreach.'
          : added.reason === 'campaign' ? 'Your current Video Outreach campaign is already generated, so it was left as it is. Finish or clear it, then try again.'
          : added.reason === 'full' ? 'Your Video Outreach campaign is full.'
          : added.reason === 'busy' ? 'Video Outreach is open for editing in another tab, so nothing was added (it would be overwritten). Close that tab, or add the contact there, then try again.'
          : 'This browser would not keep the contact for Video Outreach.');
        return;
      }
      window.dispatchEvent(new CustomEvent('storyboard:send-to', { detail: { target: 'video-outreach' } }));
      say(added.status === 'exists' ? 'That business is already a contact in your Video Outreach draft.' : 'Added to your Video Outreach draft as a prospect. Nothing has been sent.');
    });
    return '';
  }
  return '';
}

export default function SmartReports() {
  const { isLoading, isPaid, isSuperUser, isSignedIn, userId = '', openUpgradeModal, requireEntitlement } = useSmartVideoAccess();
  const { openPersonalize } = useDemoPersonalize();
  const buyer = Boolean(isSignedIn && (isPaid || isSuperUser));
  // frame: null | { url, origin }; problem: '' | 'locked' | 'not_configured' | 'unavailable'
  const [frame, setFrame] = useState(null);
  const [problem, setProblem] = useState('');
  const iframeRef = useRef(null);
  const frameOriginRef = useRef('');
  const recentRef = useRef([]);
  const handoffsRef = useRef([]);
  const [notice, setNotice] = useState('');
  const busyRef = useRef(false);
  // The person this tab is for right now. A way in is only ever shown to the person it was requested for.
  const userRef = useRef(userId);
  userRef.current = userId;

  const open = useCallback(async function open() {
    if (busyRef.current) return;
    busyRef.current = true;
    const forUser = userRef.current;
    const answer = await requestSignInUrl();
    busyRef.current = false;
    if (forUser !== userRef.current) { // the account changed meanwhile: that answer belongs to someone else, so throw it away and ask again for the new person
      setFrame(null); setProblem('');
      if (userRef.current) open();
      return;
    }
    if (answer.url) {
      frameOriginRef.current = answer.origin;
      setProblem('');
      // Lead Finder links here with ?website=…&name=…&place=…; the service lands on the free audit with the form filled in (it still waits for the person to press Audit).
      setFrame({ ...answer, url: withAuditParams(answer.url, typeof window === 'undefined' ? '' : window.location.search), user: forUser });
    } else {
      frameOriginRef.current = '';
      setFrame(null);
      setProblem(answer.problem);
    }
  }, []);

  // Ask for a way in once the person is known to be a buyer; drop the frame if they stop being one (signing out, another account).
  useEffect(() => {
    if (isLoading) return;
    if (!buyer) { frameOriginRef.current = ''; setFrame(null); setProblem(''); return; }
    // Another account signed in while the tab stayed open: the frame holds the previous account's session, so drop it and ask again.
    if (frame && frame.user !== userId) { frameOriginRef.current = ''; setFrame(null); setProblem(''); return; }
    if (!frame && !problem && !busyRef.current) open();
  }, [isLoading, buyer, userId, frame, problem, open]);

  // The frame says "ask SmartVideo for a new way in" when its session has ended. Only that frame, from the service's origin, a few times a minute.
  useEffect(() => {
    const onMessage = (e) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow || e.origin !== frameOriginRef.current) return;
      // The framed page asks which studios here it may hand a business to; the answer goes back to that origin only and carries no data.
      if (isHello(e.data)) { e.source.postMessage(hostMessage(HANDOFF_ACTIONS), frameOriginRef.current); return; }
      if (e.data?.type === 'smartreports:handoff') {
        const t0 = Date.now();
        handoffsRef.current = handoffsRef.current.filter((x) => t0 - x < 60_000);
        const msg = parseHandoff(e.data);
        if (!msg || handoffsRef.current.length >= HANDOFF_LIMIT) return;
        handoffsRef.current.push(t0);
        // Clear the last notice first: a result that arrives later (after the plan check or the draft lock) is delivered through notify and must not be wiped by this call.
        setNotice('');
        const said = runHandoff(msg, { requireEntitlement, openPersonalize, notify: setNotice });
        if (said) setNotice(said);
        return;
      }
      if (e.data?.type !== 'smartreports:reauth') return;
      const t = Date.now();
      recentRef.current = recentRef.current.filter((x) => t - x < 60_000);
      if (recentRef.current.length >= REAUTH_LIMIT) { setFrame(null); setProblem('unavailable'); return; }
      recentRef.current.push(t);
      open();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, requireEntitlement, openPersonalize]);

  const retry = () => { setProblem(''); open(); };
  const unlock = () => openUpgradeModal('smartreports');
  const lockedNotice = <Notice title="Unlock SmartReports" text="SmartReports is included with SmartVideo full access. Sign in or unlock it to run local business audits." action={{ label: 'Unlock', run: unlock }} />;

  let body;
  if (isLoading) body = <Notice title="Opening SmartReports…" text="One moment." />;
  else if (!buyer || problem === 'locked') body = lockedNotice;
  else if (problem === 'not_configured') body = <Notice title="SmartReports is not set up yet" text="The service has not been configured on this deployment." />;
  else if (problem) body = <Notice title="Could not open SmartReports" text="Try again in a moment." action={{ label: 'Try again', run: retry }} />;
  else if (!frame) body = <Notice title="Opening SmartReports…" text="One moment." />;
  else body = <iframe ref={iframeRef} title="SmartReports" src={frame.url} allow="clipboard-write; fullscreen" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, background: '#111214' }} />;

  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#09090b' }}>
      <div style={{ display: 'flex', justifyContent: notice ? 'space-between' : 'flex-end', padding: '6px 14px', borderBottom: '1px solid #1f1f23', fontSize: 12.5 }}>
        {notice ? <span role="status" style={{ color: '#fbbf24' }}>{notice}</span> : null}
        <a href={SMARTREPORTS_SOURCE_URL} target="_blank" rel="noopener noreferrer" style={{ color: '#a1a1aa' }}>Source code (AGPL-3.0)</a>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>{body}</div>
    </div>
  );
}
