'use client';

// SmartAgentSDR tab (upstream: AgentSDR): AI sales development platform (apps/agentsdr, vendored from Kandid-ai/AgentSDR, MIT).
// AgentSDR is a Next.js + PostgreSQL server with root-relative URLs, so it cannot be proxied under a path of this app. It runs on its own
// subdomain (same site as this app, so its session cookie works inside the frame) and is framed here; middleware.js adds that origin to the
// CSP frame-src. See docs/AGENTSDR_DEPLOYMENT.md.
//
// There is NO login page. Access follows what the customer bought: /api/smartagentsdr/session checks the Clerk session, the `smart_agent_sdr`
// entitlement and a verified email, and returns a URL carrying a 60-second signed token. The frame loads it, the pod signs the customer in to
// their own workspace, and when that session ends the frame asks this tab for a new one.
import { useCallback, useEffect, useRef, useState } from 'react';

const ENDPOINT = '/api/smartagentsdr/session';
const CHECKOUT_URL = process.env.NEXT_PUBLIC_SMART_AGENT_SDR_CHECKOUT_URL || '/#pricing';
const FOLLOW_UP_LIMIT = 3; // sign-in requests per minute from the frame, so a broken setup cannot loop

const wrap = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#a1a1aa' };
const btn = { display: 'inline-block', marginTop: 20, padding: '10px 20px', border: '1px solid #d9ff00', borderRadius: 8, background: 'transparent', color: '#d9ff00', fontWeight: 600, fontSize: 14, cursor: 'pointer', textDecoration: 'none' };

function Notice({ title, text, retry, href, hrefLabel }) {
  return (
    <div style={wrap}>
      <div style={{ maxWidth: 420 }}>
        <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>{title}</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{text}</p>
        {href && <a href={href} style={btn}>{hrefLabel}</a>}
        {retry && <div><button type="button" onClick={retry} style={btn}>Try again</button></div>}
      </div>
    </div>
  );
}

/** What to show for each way the server can refuse. */
function refusal(status, body) {
  if (status === 401) return { title: 'Sign in to use SmartAgentSDR', text: 'Sign in to SmartVideo first. SmartAgentSDR opens with your SmartVideo account.' };
  if (status === 403 && body?.error === 'PAYMENT_REQUIRED') {
    return { title: 'SmartAgentSDR is not in your plan', text: 'SmartAgentSDR is sold on its own. Add it to your account to open it here.', href: CHECKOUT_URL, hrefLabel: 'Get SmartAgentSDR' };
  }
  if (body?.error === 'email_not_verified') return { title: 'Verify your email first', text: 'Confirm your email address in your SmartVideo account, then open SmartAgentSDR again.' };
  if (body?.error === 'not_configured') return { title: 'SmartAgentSDR is not set up yet', text: 'The service has not been configured on this deployment (SMARTAGENTSDR_URL and SMARTAGENTSDR_SSO_SECRET).' };
  return { title: 'Could not open SmartAgentSDR', text: 'Something went wrong signing you in. Try again in a moment.' };
}

export default function AgentSDR() {
  const [view, setView] = useState({ kind: 'loading' });
  const frameRef = useRef(null);
  const originRef = useRef('');
  const recent = useRef([]);

  const open = useCallback(async () => {
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (res.ok && typeof body.url === 'string') {
        originRef.current = new URL(body.url).origin;
        setView({ kind: 'frame', url: body.url });
        return;
      }
      setView({ kind: 'notice', ...refusal(res.status, body) });
    } catch {
      setView({ kind: 'notice', ...refusal(0, null) });
    }
  }, []);

  useEffect(() => { open(); }, [open]);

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

  if (view.kind === 'loading') return <Notice title="Opening SmartAgentSDR…" text="Signing you in with your SmartVideo account." />;
  if (view.kind === 'notice') return <Notice {...view} retry={open} />;
  return (
    <iframe
      ref={frameRef}
      title="SmartAgentSDR"
      src={view.url}
      allow="clipboard-write; fullscreen"
      style={{ width: '100%', height: '100%', minHeight: 0, border: 0, display: 'block' }}
    />
  );
}
