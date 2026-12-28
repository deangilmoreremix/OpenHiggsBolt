'use client';

// SmartChat studio tab (upstream: OpenChatCut, AGPL-3.0-or-later, vendored in apps/openchatcut). A chat-driven video editor:
// describe the edit, the agent works on a timeline you can also edit by hand.
//
// OpenChatCut is a Vite app with a Node server (project store, agent, export) and root-relative URLs for its models and fonts, so it cannot
// be served under a path of this app. It runs on its own origin (Beam, behind the sign-in gate in apps/openchatcut/hosted) and is framed
// here. On a deployed site the frame address and a one-use sign-in token come from POST /api/smartcut/session, only when this tab is
// opened; the token goes to the gate's sign-in page by postMessage, never in the address. The editor is taken out of the page when
// nobody is using it, because its server sleeps only when no page asks it for anything.
// middleware.js adds the editor's origin to the CSP frame-src. Local development frames NEXT_PUBLIC_SMARTCHAT_URL (or localhost) directly.
// This tab reads nothing of the editor's projects or media: it only listens for "I am in use" and "I am busy".
//
// Buttons here are outline-only, like the rest of the app: a transparent surface, a thin border, cyan text on the primary one.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth, useClerk } from '@clerk/nextjs';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';
import { rememberSmartcutSession, smartcutUserChanged } from '../src/lib/smartcutSession';

const SESSION_ENDPOINT = '/api/smartcut/session';
const DEFAULT_DEV_URL = 'http://localhost:5199';
const HIDDEN_PAUSE_MS = 5 * 60_000;
const IDLE_PAUSE_MS = 15 * 60_000;
const PAUSE_CHECK_MS = 10_000;
const LOAD_TIMEOUT_MS = 30_000;
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];

/** The framed origin: a plain https URL, or http on localhost for development. Anything else counts as "not configured". */
export function smartChatUrl(raw = process.env.NEXT_PUBLIC_SMARTCHAT_URL) {
  try {
    const u = new URL(String(raw || '').trim());
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
  } catch { /* not a URL */ }
  return '';
}

/** An editor address we may frame: returns its origin, else ''. */
function editorOriginOf(url) {
  return typeof url === 'string' && smartChatUrl(url) ? new URL(url).origin : '';
}

const STYLE = `
.scs{position:absolute;inset:0;display:flex;flex-direction:column;background:#050505;color:#a1a1aa;font-family:Inter,system-ui,sans-serif}
.scs-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#050505}
.scs-center{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}
.scs-card{max-width:440px}
.scs-card h2{margin:0 0 8px;color:#fff;font-size:20px;font-weight:700}
.scs-card p{margin:0;font-size:14px;line-height:1.55}
.scs-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;margin-top:20px;padding:8px 18px;background:transparent;color:#22d3ee;border:1px solid rgba(34,211,238,.55);border-left:2px solid #22d3ee;border-radius:10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;transition:all .2s}
.scs-btn:hover{border-color:rgba(34,211,238,.5) rgba(34,211,238,.5) rgba(34,211,238,.5) #22d3ee;transform:translateY(-1px);box-shadow:0 0 16px rgba(34,211,238,.08)}
.scs-btn:active{transform:translateY(0) scale(.98)}
.scs-btn:focus-visible{outline:none;box-shadow:0 0 0 2px #050505,0 0 0 4px rgba(34,211,238,.4)}
.scs-btn.plain{color:rgba(255,255,255,.75);border:1px solid rgba(255,255,255,.12)}
.scs-btn.plain:hover{color:#fff;border-color:rgba(255,255,255,.32);transform:none;box-shadow:0 0 10px rgba(255,255,255,.04)}
.scs-spin{width:28px;height:28px;margin:0 auto 14px;border:2px solid #27272a;border-top-color:#22d3ee;border-radius:50%;animation:scs-spin .9s linear infinite}
@keyframes scs-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.scs-spin{animation:none}.scs-btn{transition:none}.scs-btn:hover,.scs-btn:active{transform:none}}
`;

const NOTICES = {
  signin: { title: 'Sign in to use SmartChat', body: 'Your projects and media are kept under your SmartVideo GO account.', action: 'Sign in' },
  locked: { title: 'SmartChat is included with paid SmartVideo GO access', body: 'Buy SmartVideo GO, or restore your purchase, to edit videos with SmartChat.', action: 'Unlock' },
  unavailable: { title: 'SmartChat is not available yet', body: 'The editor is not connected to this site yet. Please check back soon.' },
  failed: { title: 'SmartChat did not load', body: 'The editor did not respond. Check your connection and try again.', action: 'Retry' },
  paused: { title: 'SmartCut is paused', action: 'Resume' },
};

function Screen({ kind, run }) {
  const { title, body, action } = NOTICES[kind];
  return (
    <div className="scs-center" role="status">
      <div className="scs-card">
        <h2>{title}</h2>
        {body && <p>{body}</p>}
        {action && <button type="button" className="scs-btn" onClick={run}>{action}</button>}
      </div>
    </div>
  );
}

/** `devUrl` set: frame it directly. Otherwise the signed-in viewer's address is asked from the server. */
function Editor({ projectId, devUrl, isLoaded, userId, sessionId, openSignIn, openUpgradeModal }) {
  const [view, setView] = useState({ kind: 'splash' });
  const [revealed, setRevealed] = useState(false);
  const iframeRef = useRef(null);
  const latest = useRef({});
  latest.current = { userId, sessionId, projectId, devUrl, openUpgradeModal };
  // What the timers and listeners read: none of it is drawn.
  const state = useRef({ ticket: 0, origin: '', busy: false, lastInput: 0, hiddenSince: null, timers: [], openedFor: undefined, refused: null, revealed: false, token: '', signingIn: false });

  const identity = () => (latest.current.userId ? `${latest.current.userId}|${latest.current.sessionId ?? ''}` : '');

  /** Forgets the framed editor. The caller then draws something else, which takes it out of the page. */
  const unframe = useCallback(() => {
    const s = state.current;
    s.ticket += 1;
    s.timers.forEach(clearTimeout);
    s.timers = [];
    s.origin = '';
    s.busy = false;
    s.revealed = false;
    s.token = '';
    setRevealed(false);
    return s.ticket;
  }, []);

  const show = useCallback((kind) => { unframe(); setView({ kind }); }, [unframe]);

  const askSignIn = useCallback(() => {
    state.current.refused = identity(); // nothing is asked of the server again until this changes
    show('signin');
  }, [show]);

  /** `oneUse` is the sign-in token. It never goes into an address: whoever could choose one would sign anybody in as themselves. */
  const frame = useCallback((url, oneUse = '') => {
    const s = state.current;
    const { projectId: project } = latest.current;
    s.origin = editorOriginOf(url);
    s.token = oneUse; // for the editor's sign-in page, which is in the frame first and asks for it
    s.signingIn = oneUse !== ''; // until that page has said that the editor comes next
    s.lastInput = Date.now();
    s.hiddenSince = document.visibilityState === 'hidden' ? s.lastInput : null;
    // The editor routes by URL hash (#/editor/<id>), which the gate's sign-in page keeps.
    setView({ kind: 'frame', key: s.ticket, src: project ? `${url}#/editor/${encodeURIComponent(project)}` : url });
    s.timers = [
      // The editor may answer health.pong; nothing waits for it.
      setTimeout(() => iframeRef.current?.contentWindow?.postMessage({ type: 'health.ping', source: 'smartvideo' }, s.origin), 1500),
      // Never leave the viewer on the spinner alone.
      setTimeout(() => { if (!s.revealed) show('failed'); }, LOAD_TIMEOUT_MS),
    ];
  }, [show]);

  /** Gets the editor's address and loads it. Every Retry and Resume signs in again: the token works once. */
  const open = useCallback(async function open() {
    const s = state.current;
    const mine = unframe();
    const { userId: user, devUrl: dev } = latest.current;
    s.openedFor = user;
    s.refused = null;
    setView({ kind: 'splash' });
    if (dev) { frame(dev); return; }
    if (!user) { askSignIn(); return; }
    // A session left by another account is ended first, so that the two cannot cross.
    await smartcutUserChanged(user);
    let status = 0;
    let answer = {};
    try {
      if (mine !== s.ticket) return;
      const res = await fetch(SESSION_ENDPOINT, { method: 'POST', credentials: 'same-origin' });
      status = res.status;
      answer = await res.json();
    } catch {
      /* no answer: the error screen */
    }
    if (mine !== s.ticket) return;
    // Someone else signed in while we were asking: never show them this editor.
    if (latest.current.userId !== user) { open(); return; }
    if (status === 200 && editorOriginOf(answer.url) && typeof answer.token === 'string' && answer.token) {
      rememberSmartcutSession(editorOriginOf(answer.url), user);
      frame(answer.url, answer.token);
    } else if (status === 401) {
      askSignIn();
    } else if (status === 403) {
      show('locked');
      latest.current.openUpgradeModal('smartchat');
    } else if (status === 503 && answer.error === 'not_configured') {
      show('unavailable');
    } else {
      show('failed');
    }
  }, [unframe, frame, show, askSignIn]);

  // Declared before the sign-in effect, so that a remount starts clean.
  useEffect(() => () => {
    unframe();
    state.current.openedFor = undefined;
  }, [unframe]);

  // First open, then sign-out or another account while the tab stays open.
  useEffect(() => {
    const s = state.current;
    if (devUrl) { if (s.openedFor === undefined) { open(); s.openedFor = null; } return; }
    if (!isLoaded || userId === undefined) return;
    if (userId === null) {
      smartcutUserChanged(null);
      if (s.refused === null) { s.openedFor = null; askSignIn(); } else s.refused = '';
    } else if (s.refused !== null ? identity() !== s.refused : s.openedFor !== userId) {
      open();
    }
  }, [devUrl, isLoaded, userId, sessionId, open, askSignIn]);

  const reveal = useCallback(() => {
    const s = state.current;
    if (!s.origin || s.signingIn) return;
    s.revealed = true;
    setRevealed(true);
  }, []);

  const onLoad = () => {
    const s = state.current;
    s.busy = false; // a new page has no work running; its shim says so again if it starts some
    // Defer a tick to let the editor's own ready message arrive first.
    const mine = s.ticket;
    s.timers.push(setTimeout(() => { if (mine === s.ticket) reveal(); }, 100));
  };

  // Messages from the editor, activity on this page, and the pause.
  useEffect(() => {
    const s = state.current;
    const onInput = () => { s.lastInput = Date.now(); };
    const onMessage = (event) => {
      // Only the editor, and only from our own frame.
      if (!s.origin || event.origin !== s.origin || event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'smartcut.exchange' && s.token) {
        const token = s.token;
        s.token = '';
        event.source.postMessage({ type: 'smartcut.token', token }, s.origin);
      }
      if (data.type === 'smartcut.signed-in') s.signingIn = false;
      if (data.type === 'smartcut.refused') { show('failed'); return; }
      if (data.type === 'studio.ready' || data.type === 'health.pong') reveal();
      if (data.type === 'smartcut.active') onInput();
      if (data.type === 'smartcut.busy') {
        s.busy = data.busy === true;
        // The result of an export or upload gets the full time to be seen and downloaded.
        if (!s.busy) {
          onInput();
          if (s.hiddenSince !== null) s.hiddenSince = s.lastInput;
        }
      }
      if (data.type === 'studio.error') console.warn('[SmartChat] studio reported error', data);
    };
    const pauseIfUnused = () => {
      if (!s.origin || s.busy) return;
      const now = Date.now();
      if ((s.hiddenSince === null || now - s.hiddenSince < HIDDEN_PAUSE_MS) && now - s.lastInput < IDLE_PAUSE_MS) return;
      show('paused');
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        s.hiddenSince ??= Date.now();
        return;
      }
      pauseIfUnused(); // a tab the browser froze may not have checked while it was away
      s.hiddenSince = null;
    };
    const check = setInterval(pauseIfUnused, PAUSE_CHECK_MS);
    window.addEventListener('message', onMessage);
    document.addEventListener('visibilitychange', onVisibility);
    for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, { capture: true, passive: true });
    return () => {
      clearInterval(check);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, { capture: true });
    };
  }, [reveal, show]);

  const actions = { signin: () => openSignIn(), locked: () => openUpgradeModal('smartchat'), failed: open, paused: open };
  const loading = view.kind === 'splash' || (view.kind === 'frame' && !revealed);

  return (
    <div className="scs" data-smartchat={view.kind}>
      <style>{STYLE}</style>
      {view.kind === 'frame' && (
        <iframe
          key={view.key}
          ref={iframeRef}
          id="smartchat-frame"
          title="SmartChat"
          src={view.src}
          onLoad={onLoad}
          allow="clipboard-read; clipboard-write; fullscreen; autoplay; microphone"
          // What the editor needs to run as its own application. No top-level navigation.
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          className="scs-frame"
          style={{ visibility: revealed ? 'visible' : 'hidden' }}
        />
      )}
      {loading && (
        <div className="scs-center" aria-busy="true">
          <div className="scs-card">
            <div className="scs-spin" />
            <h2>Loading SmartChat…</h2>
          </div>
        </div>
      )}
      {NOTICES[view.kind] && <Screen kind={view.kind} run={actions[view.kind]} />}
    </div>
  );
}

function ClerkEditor({ projectId }) {
  const { isLoaded, userId, sessionId } = useAuth();
  const { openSignIn } = useClerk();
  const { openUpgradeModal } = useSmartVideoAccess();
  return <Editor projectId={projectId} isLoaded={isLoaded} userId={userId} sessionId={sessionId} openSignIn={openSignIn} openUpgradeModal={openUpgradeModal} />;
}

export default function SmartChatStudio({ projectId }) {
  // Local development frames the editor directly: it has no gate.
  if (process.env.NODE_ENV === 'development') {
    return <Editor projectId={projectId} devUrl={`${smartChatUrl() || DEFAULT_DEV_URL}/`} />;
  }
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <div className="scs" data-smartchat="unavailable">
        <style>{STYLE}</style>
        <Screen kind="unavailable" />
      </div>
    );
  }
  return <ClerkEditor projectId={projectId} />;
}
