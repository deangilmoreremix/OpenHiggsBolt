'use client';

// Phantom Reach tab (upstream: calesthio/PhantomReach, AGPL-3.0): local business audits (Google Business Profile, reviews, competitors, PageSpeed,
// tech stack) exported as PDF, DOCX, PPTX or XLSX. The vendored app is apps/phantomreach.
//
// It is a Next.js + SQLite server with root-relative URLs, so it cannot be proxied under a path of this app. It runs on its own origin
// (phantomreach.smartvid.app, one Beam pod shared with smartvid.app) and is framed here; middleware.js adds that origin to the CSP frame-src.
// Upstream has no sign-in, so the pod puts an access gate in front of it (apps/phantomreach-brand/gateway). This tab asks
// app/api/phantomreach/session for a URL carrying a token signed for 60 seconds, loads it in the frame, and the gate sets its own session cookie.
// See docs/PHANTOMREACH_DEPLOYMENT.md.
//
// Anyone can open the tab. Buyers get the service; everyone else gets an Unlock button (the shared UpgradeModal), never the service itself.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';

export const PHANTOMREACH_SOURCE_URL = 'https://github.com/deangilmoreremix/openhiggsbolt/tree/main/apps/phantomreach';
const SESSION_ENDPOINT = '/api/phantomreach/session';
const REAUTH_LIMIT = 3; // sign-in requests per minute from the frame, so a broken setup cannot loop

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
const btnStyle = { display: 'inline-block', marginTop: 20, padding: '10px 20px', border: '1px solid #d9ff00', borderRadius: 8, background: '#d9ff00', color: '#050505', fontWeight: 700, fontSize: 14, cursor: 'pointer' };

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

export default function PhantomReach() {
  const { isLoading, isPaid, isSuperUser, isSignedIn, userId = '', openUpgradeModal } = useSmartVideoAccess();
  const buyer = Boolean(isSignedIn && (isPaid || isSuperUser));
  // frame: null | { url, origin }; problem: '' | 'locked' | 'not_configured' | 'unavailable'
  const [frame, setFrame] = useState(null);
  const [problem, setProblem] = useState('');
  const iframeRef = useRef(null);
  const frameOriginRef = useRef('');
  const recentRef = useRef([]);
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
      setFrame({ ...answer, user: forUser });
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
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow || e.origin !== frameOriginRef.current || e.data?.type !== 'phantomreach:reauth') return;
      const t = Date.now();
      recentRef.current = recentRef.current.filter((x) => t - x < 60_000);
      if (recentRef.current.length >= REAUTH_LIMIT) { setFrame(null); setProblem('unavailable'); return; }
      recentRef.current.push(t);
      open();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  const retry = () => { setProblem(''); open(); };
  const unlock = () => openUpgradeModal('phantomreach');
  const lockedNotice = <Notice title="Unlock Phantom Reach" text="Phantom Reach is included with SmartVideo full access. Sign in or unlock it to run local business audits." action={{ label: 'Unlock', run: unlock }} />;

  let body;
  if (isLoading) body = <Notice title="Opening Phantom Reach…" text="One moment." />;
  else if (!buyer || problem === 'locked') body = lockedNotice;
  else if (problem === 'not_configured') body = <Notice title="Phantom Reach is not set up yet" text="The service has not been configured on this deployment." />;
  else if (problem) body = <Notice title="Could not open Phantom Reach" text="Try again in a moment." action={{ label: 'Try again', run: retry }} />;
  else if (!frame) body = <Notice title="Opening Phantom Reach…" text="One moment." />;
  else body = <iframe ref={iframeRef} title="Phantom Reach" src={frame.url} allow="clipboard-write; fullscreen" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, background: '#111214' }} />;

  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#09090b' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 14px', borderBottom: '1px solid #1f1f23', fontSize: 12.5 }}>
        <a href={PHANTOMREACH_SOURCE_URL} target="_blank" rel="noopener noreferrer" style={{ color: '#a1a1aa' }}>Source code (AGPL-3.0)</a>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>{body}</div>
    </div>
  );
}
