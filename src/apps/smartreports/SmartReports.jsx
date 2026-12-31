'use client';

// SmartReports tab (upstream: calesthio/PhantomReach, AGPL-3.0): local business audits (website, competitors, speed, SEO, branding, proposal) with Word / PowerPoint / Excel
// exports, a market scan and a video report. The vendored app is apps/smartreports; the screens are the shared studio modules in apps/smartreports-brand/studio.
//
// A native studio of this app: those modules are bundled into this app's own build and drawn into this tab. There is no iframe and no separate site. Everything that
// needs a server goes through ONE same-origin route, app/api/smartreports/v1, which checks the Clerk session and the SmartVideo access, signs the request with the
// person's id and forwards it to the SmartReports service on Beam (the persistent, heavy part: browser, Lighthouse, report files). The service keeps only what belongs to
// the signed person. The person's own OpenAI key is read on the server by that route (never in this page). See docs/SMARTREPORTS_NATIVE_STUDIO.md.
//
// Anyone can open the tab. Buyers get the service; everyone else gets an Unlock button (the shared UpgradeModal), never the service itself.
import { useEffect, useRef, useState } from 'react';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';
import { ENTITLEMENTS } from '@/access/entitlements';
import { saveBriefing } from '@/src/lib/smartsales/briefing';
import { openSmartSalesHref } from '@/src/lib/smartsalesNav';
import { openBusinessPractice } from '@/src/lib/smartsalesLinks.js';
import { OPEN_VIDEO_PAGES_EVENT } from '@/src/apps/video-pages/LandingPagePicker';
import { auditPageSeed } from '@/src/lib/smartreports/auditPage';
import { useDemoPersonalize } from '@/src/shared/personalization/DemoPersonalizeProvider';
import { HANDOFF_ACTIONS, addProspectToDraftLocked, briefingFromHandoff, clientFromHandoff, parseHandoff, personalizeSourceFromHandoff, saveHandoffSlot, withAuditParams } from '@/src/lib/smartreports/handoff';

import '../../../apps/smartreports-brand/studio/studio.css';

export const SMARTREPORTS_SOURCE_URL = 'https://github.com/deangilmoreremix/openhiggsbolt/tree/main/apps/smartreports';
export const SMARTREPORTS_API = '/api/smartreports/v1';

/** A business from Lead Finder rides in the address (website, name, place); withAuditParams checks it and the studio gets it as audit, name, place. */
export function leadParams(search = typeof window === 'undefined' ? '' : window.location.search) {
  try { return new URL(withAuditParams('https://studio.invalid/', search)).searchParams; } catch { return new URLSearchParams(); }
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

/** What happens when the studio hands a business to one of this app's studios. It only opens the studio with the business filled in: nothing is created, published or sent. Returns a short notice when it could not. */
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
  const rootRef = useRef(null);
  const [notice, setNotice] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  // What the studio's actions need from the current render, without remounting the studio when it changes.
  const hostRef = useRef({ requireEntitlement, openPersonalize });
  hostRef.current = { requireEntitlement, openPersonalize };

  const showStudio = !isLoading && buyer && !signedOut;

  // Draw the studio for a buyer; take it away (and everything it drew) when they stop being one, sign out, or another account signs in on the same tab.
  useEffect(() => {
    if (!showStudio || !rootRef.current) return undefined;
    let studio = null;
    let cancelled = false;
    import('../../../apps/smartreports-brand/studio/index.js').then(({ mountSmartReports }) => {
      if (cancelled || !rootRef.current) return;
      studio = mountSmartReports(rootRef.current, {
        api: SMARTREPORTS_API,
        openaiKey: () => '', // the route reads the person's saved key on the server; it is never in this page
        view: 'audit',
        params: leadParams(),
        actions: HANDOFF_ACTIONS,
        onAction: (request) => {
          // What an audit says about a business comes from the audited website: it goes through the same shape check as before (action offered here, every field cleaned and cut).
          const msg = parseHandoff({ type: 'smartreports:handoff', v: 1, action: request?.action, payload: request?.payload });
          if (!msg) return 'That business could not be opened.';
          setNotice('');
          return runHandoff(msg, { ...hostRef.current, notify: setNotice }) || '';
        },
        signIn: () => setSignedOut(true),
        ai: false, // Browser AI needs a model host and the ONNX files served by this site: not enabled here (see docs/SMARTREPORTS_NATIVE_STUDIO.md)
      });
      // Wake the on-demand service while the person types the website: its first answer can take several seconds when it was asleep.
      fetch(`${SMARTREPORTS_API}/health`, { credentials: 'same-origin' }).catch(() => {});
    });
    return () => { cancelled = true; try { studio?.destroy(); } catch { /* already gone */ } };
  }, [showStudio, userId]);

  // A new sign-in clears a "signed out" answer from before.
  useEffect(() => { if (isSignedIn) setSignedOut(false); }, [isSignedIn, userId]);

  const unlock = () => openUpgradeModal('smartreports');
  const lockedNotice = <Notice title="Unlock SmartReports" text="SmartReports is included with SmartVideo full access. Sign in or unlock it to run local business audits." action={{ label: 'Unlock', run: unlock }} />;

  let body;
  if (isLoading) body = <Notice title="Opening SmartReports…" text="One moment." />;
  else if (!buyer || signedOut) body = lockedNotice;
  else body = <div ref={rootRef} style={{ position: 'absolute', inset: 0, overflow: 'auto' }} />;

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
