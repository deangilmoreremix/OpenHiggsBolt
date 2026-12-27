'use client';

// SmartChat studio tab (upstream: OpenChatCut, AGPL-3.0-or-later, vendored in apps/openchatcut). A chat-driven video editor:
// describe the edit, the agent works on a timeline you can also edit by hand.
//
// OpenChatCut is a Vite app with a Node server (project store, agent, export) and root-relative URLs for its models and fonts, so it cannot
// be served under a path of this app. It runs on its own origin (Beam, docs/features/apps/smartchat.md) and is framed here, the same way
// SmartAgentSDR is. The origin comes from NEXT_PUBLIC_SMARTCHAT_URL; middleware.js adds it to the CSP frame-src.
//
// With no origin configured (hosting is not set up yet) the tab says so plainly and loads nothing.
//
// Buttons here are outline-only, like the rest of the app: a transparent surface, a thin border, cyan text on the primary one.
import { useCallback, useEffect, useRef, useState } from 'react';
import { sendVideoToFrame, takeEditVideo } from '../packages/studio/src/editHandoff';

const SLOW_MS = 20000;

/** The framed origin: a plain https URL, or http on localhost for development. Anything else counts as "not configured". */
export function smartChatUrl(raw = process.env.NEXT_PUBLIC_SMARTCHAT_URL) {
  try {
    const u = new URL(String(raw || '').trim());
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
  } catch { /* not a URL */ }
  return '';
}

/** The address of the editor, optionally on a given project. */
export function buildSmartChatSrc(base, projectId) {
  if (!base) return '';
  return projectId ? `${base}/#/editor/${encodeURIComponent(projectId)}` : `${base}/`;
}

const STYLE = `
.scs{position:absolute;inset:0;display:flex;flex-direction:column;background:#050505;color:#a1a1aa;font-family:Inter,system-ui,sans-serif}
.scs-frame{flex:1;min-height:0;width:100%;border:0;background:#050505}
.scs-center{flex:1;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}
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

export default function SmartChatStudio({ projectId }) {
  const base = smartChatUrl();
  const src = buildSmartChatSrc(base, projectId);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const timer = useRef(null);
  const frame = useRef(null);
  const [videoError, setVideoError] = useState(false);

  // A video sent here with "Edit video" goes into the editor's own upload once it has loaded.
  useEffect(() => {
    if (!loaded || !frame.current) return undefined;
    const video = takeEditVideo('smartchat');
    if (!video) return undefined;
    const send = sendVideoToFrame(frame.current, video);
    send.done.catch(() => setVideoError(true));
    return send.stop;
  }, [loaded]);

  useEffect(() => {
    if (!src) return undefined;
    setLoaded(false);
    setSlow(false);
    timer.current = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer.current);
  }, [src, attempt]);

  const onLoad = useCallback(() => {
    clearTimeout(timer.current);
    setLoaded(true);
    setSlow(false);
  }, []);

  if (!src) {
    return (
      <div className="scs" data-smartchat="unavailable">
        <style>{STYLE}</style>
        <div className="scs-center">
          <div className="scs-card">
            <h2>SmartChat is not available yet</h2>
            <p>The chat-driven video editor is not hosted for this site yet. It will open here as soon as it is.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="scs" data-smartchat="ready">
      <style>{STYLE}</style>
      {videoError && <p role="alert" style={{ padding: 8, textAlign: 'center', fontSize: 13 }}>Could not send that video to SmartChat. Upload it there instead.</p>}
      <iframe
        key={attempt}
        ref={frame}
        id="smartchat-frame"
        title="SmartChat"
        src={src}
        onLoad={onLoad}
        allow="clipboard-read; clipboard-write; fullscreen; autoplay; microphone"
        className="scs-frame"
        style={{ visibility: loaded ? 'visible' : 'hidden', position: loaded ? 'static' : 'absolute' }}
      />
      {!loaded && (
        <div className="scs-center" aria-busy="true">
          <div className="scs-card">
            <div className="scs-spin" />
            <h2>Opening SmartChat…</h2>
            {slow && (
              <>
                <p>This is taking longer than usual. The editor may be starting up.</p>
                <button type="button" className="scs-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
