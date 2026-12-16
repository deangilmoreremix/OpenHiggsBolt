'use client';

// Phantom Reach tab (upstream: calesthio/PhantomReach, AGPL-3.0): local business audits (Google Business Profile, reviews, competitors, PageSpeed,
// tech stack) exported as PDF, DOCX, PPTX or XLSX. The vendored app is apps/phantomreach.
//
// It is a Next.js + SQLite server with root-relative URLs, so it cannot be proxied under a path of this app. It runs on its own subdomain (same
// site as this app, so the Clerk session cookie reaches it) and is framed here; middleware.js adds that origin to the CSP frame-src. Upstream has
// no sign-in, so the container puts an access gate in front of it (apps/phantomreach-brand/gateway) that lets only a signed-in SmartVideo buyer
// through. See apps/phantomreach-brand/README.md.
//
// Anyone can open the tab. Buyers get the service; everyone else gets an Unlock button (the shared UpgradeModal), never the service itself.
import { useEffect, useState } from 'react';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';

export const PHANTOMREACH_SOURCE_URL = 'https://github.com/deangilmoreremix/openhiggsbolt/tree/main/apps/phantomreach';

/** The service origin from the build setting, or '' when it is not set or not safe to frame (https only; http only for localhost). */
export function phantomReachOrigin(raw = process.env.NEXT_PUBLIC_PHANTOMREACH_URL) {
  try {
    const url = new URL(String(raw || '').trim());
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'https:' || (url.protocol === 'http:' && local) ? url.origin : '';
  } catch {
    return '';
  }
}

const wrap = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#a1a1aa' };
const btnStyle = { display: 'inline-block', marginTop: 20, padding: '10px 20px', border: '1px solid #d9ff00', borderRadius: 8, background: 'transparent', color: '#d9ff00', fontWeight: 600, fontSize: 14, cursor: 'pointer' };

function Notice({ title, text, onUnlock }) {
  return (
    <div style={wrap}>
      <div style={{ maxWidth: 420 }}>
        <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>{title}</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{text}</p>
        {onUnlock && <button type="button" onClick={onUnlock} style={btnStyle}>Unlock</button>}
      </div>
    </div>
  );
}

export default function PhantomReach() {
  const { isLoading, isPaid, isSuperUser, isSignedIn, openUpgradeModal } = useSmartVideoAccess();
  const [origin, setOrigin] = useState('');
  useEffect(() => { setOrigin(phantomReachOrigin()); }, []);
  const buyer = Boolean(isSignedIn && (isPaid || isSuperUser));

  let body;
  if (!origin) body = <Notice title="Phantom Reach is not set up yet" text="The service has not been configured on this deployment (NEXT_PUBLIC_PHANTOMREACH_URL)." />;
  else if (isLoading) body = <Notice title="Opening Phantom Reach…" text="One moment." />;
  else if (!buyer) body = <Notice title="Unlock Phantom Reach" text="Phantom Reach is included with SmartVideo full access. Sign in or unlock it to run local business audits." onUnlock={() => openUpgradeModal('phantomreach')} />;
  else body = <iframe title="Phantom Reach" src={`${origin}/audits`} allow="clipboard-write; fullscreen" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, background: '#111214' }} />;

  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#09090b' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 14px', borderBottom: '1px solid #1f1f23', fontSize: 12.5 }}>
        <a href={PHANTOMREACH_SOURCE_URL} target="_blank" rel="noopener noreferrer" style={{ color: '#a1a1aa' }}>Source code (AGPL-3.0)</a>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>{body}</div>
    </div>
  );
}
