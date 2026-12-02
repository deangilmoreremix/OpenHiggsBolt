'use client';

// SmartAgentSDR tab (upstream: AgentSDR): AI sales development platform (apps/agentsdr, vendored from Kandid-ai/AgentSDR, MIT).
// AgentSDR is a Next.js + PostgreSQL server with root-relative URLs, so it cannot be proxied under a path of this app. It runs on
// its own subdomain (NEXT_PUBLIC_AGENTSDR_URL, same site as this app so its login cookie works inside the frame) and is framed here.
// middleware.js adds that origin to the CSP frame-src. AgentSDR has its own sign-in; see docs/AGENTSDR_DEPLOYMENT.md.
const AGENTSDR_URL = (process.env.NEXT_PUBLIC_AGENTSDR_URL || '').trim().replace(/\/$/, '');

export default function AgentSDR() {
  if (!AGENTSDR_URL) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#a1a1aa' }}>
        <div>
          <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>SmartAgentSDR is not set up yet</h2>
          <p style={{ margin: 0, fontSize: 14 }}>The service address has not been configured on this deployment (NEXT_PUBLIC_AGENTSDR_URL).</p>
        </div>
      </div>
    );
  }
  return (
    <iframe
      title="SmartAgentSDR"
      src={AGENTSDR_URL}
      allow="clipboard-write; fullscreen"
      style={{ width: '100%', height: '100%', minHeight: 0, border: 0, display: 'block' }}
    />
  );
}
