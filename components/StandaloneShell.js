'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import axios from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { useClerk, useAuth } from '@clerk/nextjs';
import ApiKeyModal from './ApiKeyModal';
import { SocialPublishProvider } from '@/components/SocialPublishProvider';
import { AiAssistantProvider } from '@/components/AiAssistantProvider';
import HelpAgent from '@/components/help/HelpAgent';
import StudioTooltips from './studio-tooltips/StudioTooltips';
import PersonalizeVideoAction, { PersonalizeToolbarAction } from '@/components/PersonalizeVideoAction';
import { createPortal } from 'react-dom';
import LatestCreationVideoPage from '@/components/LatestCreationVideoPage';
import LatestCreationPersonalize, { PERSONALIZE_TOOLBAR_CLASS, PERSONALIZE_TOOLBAR_DISABLED_CLASS, PersonalizeSparkIcon } from '@/components/LatestCreationPersonalize';
import { PERSONALIZE_CHROME_STUDIOS } from '@/shared/personalization/latestCreation';
import CaptionStudioAction from '@/components/CaptionStudioAction';
import { saveCompletedToAccount } from '../src/lib/accountGenerations.js';
import { useAuthConfig } from '@/lib/authConfig';
import { isValidKeyFormat } from '@/lib/keys';
import { saveOpenAIKey, deleteOpenAIKey } from '@/shared/api/openaiKey';
import { DemoPersonalizeProvider } from '@/shared/personalization';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';
import UpgradeModal from '@/access/UpgradeModal';
import PreviewModeBadge from '@/access/PreviewModeBadge';
import GoViralGate from '@/access/GoViralGate';
import { getCommonCopy } from '../lib/locales';
import { muapiAuthMessage, isMuapiKeyAuthMessage } from '../lib/muapiAuthMessage';
import { shouldPromptForKeys } from '../lib/firstLoginKeyPrompt';
import { TAB_GROUPS, groupItemIds } from './studioMenuGroups';
import { smartdramaUrl } from '../lib/smartdramaUrl';
import { openVideoPageFor, normalizeVideo } from '@/src/lib/landingPages/handoff.js';
import { useNotification } from '@/components/NotificationProvider';
import { studioCategory } from '@/lib/notifications/studioEvents';
import NotificationBell from '@/components/notifications/NotificationBell';
import { installMuapiHooks } from '@/lib/notifications/muapiHooks';

// Install MuAPI generation hooks once (client side only) so every studio's
// generation job is recorded in the unified notification center.
if (typeof window !== 'undefined') installMuapiHooks();

const IS_CLERK_ENABLED = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
import { LandingPagePickerProvider, LandingPageAction, OPEN_VIDEO_PAGES_EVENT } from '../src/apps/video-pages/LandingPagePicker';

// Lazily load the heavy `studio` package so its many studio modules are not
// part of the initial bundle for /, /studio and /workflow. Each export is only
// fetched when its tab becomes active.
const loadStudio = (name) => dynamic(() => import('studio').then((m) => m[name]), { ssr: false });

const ImageStudio = loadStudio('ImageStudio');
const VideoStudio = loadStudio('VideoStudio');
const ClippingStudio = loadStudio('ClippingStudio');
const MotionControlStudio = loadStudio('MotionControlStudio');
const LipSyncStudio = loadStudio('LipSyncStudio');
const CinemaStudio = loadStudio('CinemaStudio');
const AudioStudio = loadStudio('AudioStudio');
const MarketingStudio = loadStudio('MarketingStudio');
const RecastStudio = loadStudio('RecastStudio');
const WorkflowStudio = loadStudio('WorkflowStudio');
const AgentStudio = loadStudio('AgentStudio');
const AiInfluencerStudio = loadStudio('AiInfluencerStudio');
const LayersStudio = loadStudio('LayersStudio');
const AppsStudio = loadStudio('AppsStudio');
const SkillsBrowser = loadStudio('SkillsBrowser');
const EditStudio = loadStudio('EditStudio');

const DesignAgentStudio = dynamic(() => import('../src/apps/design-agent/DesignAgent'), { ssr: false });
const VFXStudio = dynamic(() => import('../src/apps/vfx-studio/VFXStudio'), { ssr: false });
const SmartWarmupAIStudio = dynamic(() => import('./SmartWarmupAIStudio'), { ssr: false });
const SmartChatStudio = dynamic(() => import('./SmartChatStudio'), { ssr: false });
const GoAiStudioPanel = dynamic(() => import('../src/apps/go-ai-studio/GoAiStudioPanel'), { ssr: false });
const GoAiViralStudio = dynamic(() => import('../src/apps/go-ai-viral/GoAiViralStudio'), { ssr: false });
const MotionDirectorEntry = dynamic(() => import('../src/apps/motion-director/MotionStudio'), { ssr: false });
const Storyboard = dynamic(() => import('../src/apps/storyboard/StoryboardFrame'), { ssr: false });
const ZackDStudio = dynamic(() => import('../src/apps/zackd/ZackD'), { ssr: false });
const MicroDramaStudio = dynamic(() => import('../src/apps/microdrama/MicroDramaStudio'), { ssr: false });
const VideoOutreachStudio = dynamic(() => import('../src/apps/video-outreach/VideoOutreachStudio'), { ssr: false });
const ThumbnailStudio = dynamic(() => import('../src/apps/thumbnail-studio/ThumbnailStudio'), { ssr: false });
const LibraryStudio = dynamic(() => import('../src/apps/library/Library'), { ssr: false });
const SmartDownloaderStudio = dynamic(() => import('../src/apps/smartdownloader/SmartDownloader'), { ssr: false });
const AgentSDRStudio = dynamic(() => import('../src/apps/agentsdr/AgentSDR'), { ssr: false });
const SmartReportsStudio = dynamic(() => import('../src/apps/smartreports/SmartReports'), { ssr: false });
const SmartSalesStudio = dynamic(() => import('../src/apps/smartsales/SmartSales'), { ssr: false });

// ── Shared Personalization Modal trigger ─────────────────────────────────────
//
// The `studio` package is published standalone (`main`/`module` =
// `src/index.js`, `files: ["src", "dist"]`), so it must not import the app's
// `src/shared/personalization/studioEntry` module: that path only exists
// inside this repo and would ship into the published tarball. Every studio
// therefore takes an optional `renderPersonalizeAction` render prop, and the
// app root — which owns the shared module — injects the trigger here.
//
// Each studio renders the trigger only when it has source media to hand over,
// so the button appears exactly when there is something to personalize.

// Video Studio's trigger keeps the exact class and label it had when the
// studio rendered the shared module itself.
const PERSONALIZE_TRIGGER_CLASS_VIDEO =
  'h-12 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70 hover:text-white hover:border-[#22d3ee]/60 transition-colors';

// The trigger of the studios whose trigger sits in a normal flex row.
const PERSONALIZE_TRIGGER_CLASS =
  'px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70 hover:text-white hover:border-[#22d3ee]/60 transition-colors';

// The AI Influencer preview is a `relative` box whose Publish/Assist buttons
// are absolutely positioned, so its trigger needs an absolute class too.
const PERSONALIZE_TRIGGER_CLASS_OVERLAY =
  'absolute bottom-3 right-52 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 text-white text-[11px] font-semibold hover:bg-black/80 transition-all';

// Every studio that shows Personalize also offers "Landing page": the picker opens with this video attached.
const landingVideo = (options) => ({ url: options?.media?.url, kind: options?.media?.mediaType === 'image' ? 'image' : 'video', name: options?.title, thumbnail_url: options?.media?.poster, studio: options?.originStudio });
const LANDING_TRIGGER_CLASS = PERSONALIZE_TRIGGER_CLASS;
const LANDING_TRIGGER_CLASS_VIDEO = PERSONALIZE_TRIGGER_CLASS_VIDEO;
const LANDING_TRIGGER_CLASS_OVERLAY = PERSONALIZE_TRIGGER_CLASS_OVERLAY.replace('right-52', 'right-[19.5rem]');

// Free, on-device captions: the same Caption Studio from every video studio, offered next to Personalize / Landing page. Image sources get nothing.
const CAPTION_TRIGGER_CLASS = PERSONALIZE_TRIGGER_CLASS;
const CAPTION_TRIGGER_CLASS_VIDEO = PERSONALIZE_TRIGGER_CLASS_VIDEO;
const CAPTION_TRIGGER_CLASS_OVERLAY = PERSONALIZE_TRIGGER_CLASS_OVERLAY.replace('right-52', 'right-[27rem]');
const captionAction = (options, className) => {
  const url = options?.media?.mediaType === 'video' ? options.media.url : null;
  return url ? <CaptionStudioAction videoUrl={url} className={className}>Free captions</CaptionStudioAction> : null;
};
// For studios that show their own results (Clipping Studio's clips): they pass the clip and the icon to put in the button.
const renderCaptionAction = ({ videoUrl, className, children } = {}) =>
  (videoUrl ? <CaptionStudioAction videoUrl={videoUrl} className={className}>{children}</CaptionStudioAction> : null);

// The prompt-bar control. It matches the other prompt controls (Draw, Recipes,
// Library) and, unlike the result-area buttons below, is always rendered.
// Studios ask for it with `renderPersonalizeAction(options, { placement: 'toolbar' })`.
// A studio with no media of its own yet (Edit's tool gallery) asks for `latest`: the button then hands over the newest saved creation.
const personalizeToolbar = (options, context) => context?.latest && !options?.media?.url ? (
  <>
    <LatestCreationPersonalize studioTab={options?.originStudio} originStudio={options?.originStudio} />
    <LatestCreationVideoPage studioTab={options?.originStudio} originStudio={options?.originStudio} />
  </>
) : (
  <PersonalizeToolbarAction
    options={options}
    className={PERSONALIZE_TOOLBAR_CLASS}
    disabledClassName={PERSONALIZE_TOOLBAR_DISABLED_CLASS}
  >
    <PersonalizeSparkIcon />
    Personalize
  </PersonalizeToolbarAction>
);
const isToolbarPlacement = (context) => context?.placement === 'toolbar';

const renderPersonalizeAction = (options, context) => isToolbarPlacement(context) ? personalizeToolbar(options, context) : (
  <>
    <PersonalizeVideoAction options={options} className={PERSONALIZE_TRIGGER_CLASS}>
      Personalize
    </PersonalizeVideoAction>
    <LandingPageAction video={landingVideo(options)} className={LANDING_TRIGGER_CLASS}>Landing page</LandingPageAction>
    {captionAction(options, CAPTION_TRIGGER_CLASS)}
  </>
);

const renderPersonalizeActionVideo = (options, context) => isToolbarPlacement(context) ? personalizeToolbar(options, context) : (
  <>
    <PersonalizeVideoAction options={options} className={PERSONALIZE_TRIGGER_CLASS_VIDEO}>
      Personalize
    </PersonalizeVideoAction>
    <LandingPageAction video={landingVideo(options)} className={LANDING_TRIGGER_CLASS_VIDEO}>Landing page</LandingPageAction>
    {captionAction(options, CAPTION_TRIGGER_CLASS_VIDEO)}
  </>
);

const renderPersonalizeActionOverlay = (options, context) => isToolbarPlacement(context) ? personalizeToolbar(options, context) : (
  <>
    <PersonalizeVideoAction options={options} className={PERSONALIZE_TRIGGER_CLASS_OVERLAY}>
      Personalize
    </PersonalizeVideoAction>
    <LandingPageAction video={landingVideo(options)} className={LANDING_TRIGGER_CLASS_OVERLAY}>Landing page</LandingPageAction>
    {captionAction(options, CAPTION_TRIGGER_CLASS_OVERLAY)}
  </>
);
const TABS = [
  { id: 'image',   label: 'Image Studio' },
  { id: 'brand-studio', label: 'Brand Studio' },
  { id: 'video',   label: 'Video Studio' },
  { id: 'muapi-studio', label: 'GO AI Studio' },
  { id: 'edit',    label: 'Edit Studio' },
  { id: 'audio',   label: 'Audio Studio' },
  { id: 'clipping', label: 'AI Clipping' },
  { id: 'motion-control', label: 'Motion Control' },
  { id: 'lipsync', label: 'Lip Sync' },
  { id: 'cinema',  label: 'Cinema Studio' },
  { id: 'storyboard', label: 'Storyboard' },
  { id: 'zackd', label: 'Zack D Studio' },
  { id: 'microdrama', label: 'SmartDrama' },
  { id: 'marketing', label: 'Marketing Studio' },
  { id: 'motion-director', label: 'Motion Director' },
  { id: 'recast', label: 'Body Swap' },
  { id: 'layers', label: 'Layers Studio' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'agents', label: 'Agents' },
  { id: 'design-agent', label: 'Design Agent' },
  { id: 'vfx-studio', label: 'VFX Studio' },
  { id: 'smartchat', label: 'SmartChat' },
  { id: 'smartwarmupai', label: 'SmartWarmupAI' },
  { id: 'agentsdr', label: 'SmartAgentSDR' },
  { id: 'smartreports', label: 'SmartReports' },
  { id: 'smartsales', label: 'SmartSales AI' },
  { id: 'thumbnail-studio', label: 'Thumbnail Studio' },
  { id: 'ai-influencer', label: 'AI Influencer Studio' },
  { id: 'go-ai-viral', label: 'GO-Viral' },
  { id: 'smartdownloader', label: 'SmartDownloader' },
  { id: 'video-outreach', label: 'Video Outreach' },
  { id: 'apps', label: 'AI Apps' },
];

function SignOutButton() {
  if (!IS_CLERK_ENABLED) return null;
  return <SignOutButtonAuthed />;
}

function SignOutButtonAuthed() {
  const { signOut } = useClerk();
  return (
    <button
      onClick={() => signOut({ redirectUrl: '/signed-out' })}
      title="Sign out of your account"
      aria-label="Sign out"
      className="flex items-center gap-2 px-2 md:px-3 py-1.5 rounded-md border border-white/10 bg-white/5 text-[13px] font-bold text-white/80 hover:text-white hover:bg-white/10 hover:border-white/20 transition-colors"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      </svg>
      <span className="hidden md:inline">Sign out</span>
    </button>
  );
}

// Maps every landing-page studio slug to the studio tab that renders it.
const SLUG_TO_TAB = {
  image: 'image', 'brand-studio': 'brand-studio', video: 'video', edit: 'edit', audio: 'audio', clipping: 'clipping',
  'vibe-motion': 'motion-control', 'motion-control': 'motion-control', lipsync: 'lipsync', cinema: 'cinema',
  storyboard: 'storyboard', zackd: 'zackd', microdrama: 'microdrama', 'microdrama-studio': 'microdrama', marketing: 'marketing', 'motion-studio': 'motion-director', 'motion-director': 'motion-director', recast: 'recast', layers: 'layers',
  workflows: 'workflows', agents: 'agents', 'design-agent': 'design-agent',
  'vfx-studio': 'vfx-studio',
  smartwarmupai: 'smartwarmupai',
  smartchat: 'smartchat',
  agentsdr: 'agentsdr',
  smartreports: 'smartreports',
  smartsales: 'smartsales',
  'music-studio': 'audio', 'thumbnail-studio': 'thumbnail-studio', 'video-pages': 'image', library: 'library', 'smartdownloader': 'smartdownloader', 'video-outreach': 'video-outreach', 'outreach': 'video-outreach', // Video Pages is a window now (see LandingPagePickerProvider): an old link lands in Image Studio and opens it
  'go-ai-studio': 'muapi-studio', 'muapi-studio': 'muapi-studio',
  'ai-influencer': 'ai-influencer',
  // Publishing is a modal opened from each image/video studio now; old links land in Image Studio.
  'social-publishing': 'image',
  'go-ai-viral': 'go-ai-viral',
  apps: 'apps',
  // Reached from the Recipes button in the studios; not a top-level tab.
  skills: 'skills',
};

// Tabs whose address differs from their id. The old address is redirected in next.config.mjs.
// Keep in step with the matching entry in SLUG_TO_TAB.
const TAB_SLUG = { 'muapi-studio': 'go-ai-studio' };
const studioPath = (tabId) => `/studio/${TAB_SLUG[tabId] || tabId}`;

// Upstream-matching studios that stay mounted (hidden) after their first visit,
// so a generation keeps running and reports back while the user is in another
// studio — upstream's persistent background generation. Non-matching studios
// keep their mount-on-active behaviour.
const PERSISTENT_STUDIO_TABS = [
  'image', 'video', 'clipping', 'motion-control', 'lipsync', 'cinema',
  'audio', 'marketing', 'recast', 'layers', 'workflows', 'agents', 'ai-influencer', 'zackd', 'microdrama', 'edit',
];

const NOTIFICATIONS_STORAGE_KEY = 'open_gen_notifications_v1';
const MAX_VISIBLE_NOTIFICATIONS = 3;
const NOTIFICATION_TTL_MS = 12000;

const loadStoredNotifications = () => {
  if (typeof window === 'undefined') return [];

  try {
    const stored = JSON.parse(window.sessionStorage.getItem(NOTIFICATIONS_STORAGE_KEY) || '[]');
    const now = Date.now();
    return Array.isArray(stored)
      ? stored.filter((notification) => notification.expiresAt > now).slice(0, MAX_VISIBLE_NOTIFICATIONS)
      : [];
  } catch {
    return [];
  }
};

const persistNotifications = (notifications) => {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifications));
  } catch {
    // Notification persistence is optional; rendering still works without storage.
  }
};

// Reads a JSON API response without ever surfacing a raw parse error. When the
// host returns an HTML error page instead (e.g. a 504 timeout), callers get a
// readable message rather than "Unexpected token '<' ... is not valid JSON".
async function readJsonResponse(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    const busy = res.status === 502 || res.status === 503 || res.status === 504;
    return {
      ok: false,
      error: busy
        ? 'The server took too long to respond. Please wait a moment and try again.'
        : `Unexpected server response (${res.status}). Please try again.`,
    };
  }
}

export default function StandaloneShell(props = {}) {
  if (!IS_CLERK_ENABLED) {
    return <StandaloneShellInner {...props} authLoaded={true} isSignedIn={false} />;
  }
  return <StandaloneShellClerk {...props} />;
}

function StandaloneShellClerk(props) {
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  return <StandaloneShellInner {...props} authLoaded={authLoaded} isSignedIn={isSignedIn} />;
}

function StandaloneShellInner({ embedded = false, initialTab = null, demoMode = false, templateData = null, locale = 'en', authLoaded = true, isSignedIn = false } = {}) {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  // Unified notification bus: no-op when rendered outside <NotificationProvider>.
  let emit, emitNotification;
  try {
    ({ emit, emitNotification } = useNotification());
  } catch {
    emit = () => {};
    emitNotification = async () => null;
  }
  const { openUpgradeModal } = useSmartVideoAccess();
  const auth = useAuthConfig();
  const slug = params?.slug || []; 
  const idFromParams = params?.id;
  const tabFromParams = params?.tab;

  // Helper to extract workflow details precisely from either route structure
  const getWorkflowInfo = useCallback(() => {
    if (idFromParams) {
        return { id: idFromParams, tab: tabFromParams || null };
    }
    const wfIndex = slug.findIndex(s => s === 'workflows' || s === 'workflow');
    if (wfIndex === -1) return { id: null, tab: null };
    return {
      id: slug[wfIndex + 1] || null,
      tab: slug[wfIndex + 2] || null
    };
  }, [slug, idFromParams, tabFromParams]);

  const { id: urlWorkflowId } = getWorkflowInfo();

  // Initialize activeTab from URL slug/params or default to 'image'
  const getInitialTab = () => {
    if (idFromParams || slug.includes('workflow') || slug.includes('workflows')) return 'workflows';
    if (slug.includes('agents')) return 'agents';
    if (slug.includes('design-agent')) return 'design-agent';
    const firstSegment = slug[0];
    return (firstSegment && SLUG_TO_TAB[firstSegment]) || 'image';
  };
  
  const { apiKey, openaiKey, setApiKey, setOpenAiKey, clearApiKey, clearOpenAiKey, hasApiKey, hasOpenAiKey } = auth;
  // Latest OpenAI key for the account-restore effect (apiKeyRef is below).
  const openaiKeyRef = useRef(openaiKey);
  openaiKeyRef.current = openaiKey;
  const accountKeysChecked = useRef(false);
  const [activeTab, setActiveTab] = useState(initialTab || getInitialTab());
  const apiKeyRef = useRef(apiKey);
  useEffect(() => { apiKeyRef.current = apiKey; }, [apiKey]);

  useEffect(() => {
    if (embedded) return;
    if (activeTab === 'brand-studio') {
      router.push('/brand-studio');
    }
  }, [activeTab, router, embedded]);

  const [balance, setBalance] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  // First-login API key popup — shown once when the user has no key on this
  // device and none saved to their account. Uses the on-brand ApiKeyModal.
  const [showApiKeyPopup, setShowApiKeyPopup] = useState(false);
  const [settingsKeyInput, setSettingsKeyInput] = useState('');
  const [settingsOpenaiInput, setSettingsOpenaiInput] = useState('');
  const settingsClosedAt = useRef(0);
  // RequestIds already persisted to the notification center (dedupe guard).
  const persistedGenerations = useRef(new Set());
  const [authError, setAuthError] = useState(null);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [personalizeSlot, setPersonalizeSlot] = useState(null);
  const tabNavRef = useRef(null);
  const [hasMounted, setHasMounted] = useState(false);
  // Keep the open studio's tab visible in the scrolling tab row (the header
  // only renders once mounted, so re-run when it appears).
  useEffect(() => {
    const nav = tabNavRef.current;
    const btn = nav?.querySelector(`[data-tab="${activeTab}"]`);
    if (!nav || !btn) return;
    const left = btn.offsetLeft - nav.offsetLeft;
    if (left < nav.scrollLeft || left + btn.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = Math.max(0, left - nav.clientWidth / 2 + btn.offsetWidth / 2);
    }
  }, [activeTab, hasMounted, isHeaderVisible]);
  // Drag and Drop State
  const [isDragging, setIsDragging] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState(null);

  // Persistent studios: once visited, a matching studio stays mounted (hidden).
  const [visitedTabs, setVisitedTabs] = useState(() => new Set([activeTab]));
  useEffect(() => {
    setVisitedTabs((previous) => (previous.has(activeTab) ? previous : new Set(previous).add(activeTab)));
  }, [activeTab]);

  // Global generation notifications remain mounted while users switch studios.
  const notificationCopy = getCommonCopy(locale).notifications;
  const [notifications, setNotifications] = useState([]);
  const [notificationsHydrated, setNotificationsHydrated] = useState(false);
  const [generationCounts, setGenerationCounts] = useState({});

  useEffect(() => {
    setNotifications(loadStoredNotifications());
    setNotificationsHydrated(true);
  }, []);

  const pushNotification = useCallback((notif) => {
    const now = Date.now();
    const id = `notif-${now}-${Math.random()}`;
    const entry = { ...notif, id, expiresAt: now + NOTIFICATION_TTL_MS };
    // Only surface a local toast when the user is away from the page; when the
    // tab is visible the persistent notification center handles it.
    if (typeof document === 'undefined' || document.hidden) {
      setNotifications((previous) => [
        ...previous.filter((notification) => notification.expiresAt > now),
        entry,
      ].slice(-MAX_VISIBLE_NOTIFICATIONS));
    }
    // Flow generation toasts through the unified bus.
    emit('generation:toast', { ...entry, dedupe: id });
  }, [emit]);

  const dismissNotification = useCallback((id) => {
    setNotifications((previous) => previous.filter((notification) => notification.id !== id));
  }, []);

  useEffect(() => {
    if (!notificationsHydrated) return;
    persistNotifications(notifications);
  }, [notifications, notificationsHydrated]);

  useEffect(() => {
    if (notifications.length === 0) return undefined;

    const nextExpiry = Math.min(...notifications.map((notification) => notification.expiresAt));
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setNotifications((previous) => previous.filter((notification) => notification.expiresAt > now));
    }, Math.max(0, nextExpiry - Date.now()));

    return () => window.clearTimeout(timer);
  }, [notifications]);

  const tabLabel = useCallback((tabId) => TABS.find((tab) => tab.id === tabId)?.label || tabId, []);

  // Sync tab with URL if user navigates manually or via browser back/forward
  // Reads the live pathname, not useParams(): tab switches use
  // history.pushState, after which the route params still hold the previous tab.
  useEffect(() => {
    if (embedded) return;
    const segments = (pathname || '').split('/').filter(Boolean);
    const pathSlug = segments[0] === 'studio' ? segments.slice(1) : slug;
    const wfIndex = pathSlug.findIndex((s) => s === 'workflows' || s === 'workflow');
    if (idFromParams || (wfIndex !== -1 && pathSlug[wfIndex + 1])) {
        setActiveTab('workflows');
    } else if (pathSlug.includes('agents')) {
        setActiveTab('agents');
    } else if (pathSlug.includes('design-agent')) {
        setActiveTab('design-agent');
    } else {
        const firstSegment = pathSlug[0];
        const mapped = firstSegment && SLUG_TO_TAB[firstSegment];
        if (mapped) {
          setActiveTab(mapped);
        }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slug is only the fallback for non-/studio routes
  }, [pathname, idFromParams, embedded]);

  const handleTabChange = (tabId) => {
    // Standalone SmartDrama: a full navigation, so the sign-in carries.
    if (tabId === 'microdrama' && !embedded && smartdramaUrl()) {
      window.location.assign(smartdramaUrl());
      return;
    }
    if (tabId === 'brand-studio') {
      if (embedded) { setActiveTab('brand-studio'); return; }
      router.push('/brand-studio');
      return;
    }
    if (embedded) {
      setActiveTab(tabId);
      return;
    }
    // Leaving a dedicated route (e.g. /workflow/[id]) needs a real transition:
    // its route params (params.id) would otherwise stay stale after pushState.
    if (!window.location.pathname.startsWith('/studio')) {
      router.push(studioPath(tabId));
      return;
    }
    // Same-page navigation (upstream behaviour): router.push to another
    // /studio/<tab> value remounts the whole route segment, which unmounted
    // every studio and dropped in-flight generations. pushState keeps the shell
    // mounted; the popstate listener below handles back/forward.
    window.history.pushState(null, '', studioPath(tabId));
    setActiveTab(tabId);
  };

  // Back/forward between studio tabs pushed above.
  useEffect(() => {
    if (embedded) return undefined;
    const handlePopState = () => {
      const segments = window.location.pathname.split('/').filter(Boolean);
      if (segments[0] !== 'studio') return;
      if (segments.includes('workflow') || segments.includes('workflows')) {
        setActiveTab('workflows');
        return;
      }
      const mapped = SLUG_TO_TAB[segments[1] || 'image'];
      if (mapped) setActiveTab(mapped);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [embedded]);

  // Cross-studio handoff: listen for studios that request a tab switch via
  // the shared `storyboard:send-to` event. The source studio writes its
  // payload to localStorage before emitting, so the target studio can apply
  // it on mount. A persistent studio that is already mounted is remounted
  // (its key is bumped) so it reads the new payload.
  const [handoffKeys, setHandoffKeys] = useState({})
  const handleTabChangeRef = useRef(handleTabChange)
  useEffect(() => {
    handleTabChangeRef.current = handleTabChange
  })
  useEffect(() => {
    const handler = (e) => {
      const { target } = e.detail || {}
      if (!target) return
      const tabId =
        typeof target === 'string' && SLUG_TO_TAB[target]
          ? SLUG_TO_TAB[target]
          : target
      if (PERSISTENT_STUDIO_TABS.includes(tabId)) {
        setHandoffKeys((previous) => ({ ...previous, [tabId]: (previous[tabId] || 0) + 1 }))
      }
      handleTabChangeRef.current(tabId)
    }
    window.addEventListener('storyboard:send-to', handler)
    return () => window.removeEventListener('storyboard:send-to', handler)
  }, [embedded, router])

  // Auto-hide header when inside a specific workflow view or design agent
  useEffect(() => {
    const isEditingWorkflow = (activeTab === 'workflows' || !!idFromParams) && urlWorkflowId;
    
    if (isEditingWorkflow) {
      setIsHeaderVisible(false);
    } else {
      setIsHeaderVisible(true);
    }
  }, [activeTab, urlWorkflowId, idFromParams]);

  // Global builder CSS cleanup when switching away from Workflows or Design Agent tabs.
  // We only clear the session flags here. A full page reload was previously used
  // to drop builder-injected global CSS, but it destroyed all other studios'
  // in-memory state (generated assets, prompts, selections) — a data-loss
  // footgun. Builders should expose an explicit teardown hook to remove their own
  // DOM/CSS; until that exists we intentionally avoid the reload.
  useEffect(() => {
    const fromBuilder = sessionStorage.getItem("fromWorkflowBuilder");
    const fromDesignAgent = sessionStorage.getItem("fromDesignAgent");

    if ((fromBuilder && activeTab !== 'workflows') || (fromDesignAgent && activeTab !== 'design-agent')) {
      sessionStorage.removeItem("fromWorkflowBuilder");
      sessionStorage.removeItem("fromDesignAgent");
      // TODO(remediation): call the builder's teardown hook here instead of
      // silently leaving its global CSS behind.
    }
  }, [activeTab]);

  const fetchBalance = useCallback(async (key) => {
    try {
      const { getUserBalance } = await import('studio');
      const data = await getUserBalance(key);
      setBalance(data.balance);
      // MuAPI accepted the key: drop any earlier "key rejected" banner so a
      // one-off failure doesn't keep showing after the key works again.
      setAuthError((prev) => (isMuapiKeyAuthMessage(prev) ? null : prev));
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const isAuthError = status === 401 || status === 403 || /401|403|unauthorized|forbidden|not authorized/i.test(err?.message || '');
      if (!isAuthError) {
        console.error('Balance fetch failed:', err);
      }
    }
  }, []);

  // Per-studio generation lifecycle callbacks (upstream contract:
  // onGenerationStart / onGenerationEnd / onGenerationComplete / onGenerationError).
  const generationCallbacks = useMemo(() => {
    const byTab = {};
    for (const tabId of PERSISTENT_STUDIO_TABS) {
      byTab[tabId] = {
        onGenerationStart: () => {
          setGenerationCounts((previous) => ({ ...previous, [tabId]: (previous[tabId] || 0) + 1 }));
          try {
            void emitNotification({
              type: 'generation_started',
              category: studioCategory(tabId),
              title: `${tabLabel(tabId)} generation started`,
              summary: `Your ${tabId} generation is running`,
              priority: 'low',
              actionUrl: `/studio/${tabId}`,
              resourceType: 'generation',
              dedupe: `gen-start:${tabId}:${Math.floor(Date.now() / 60000)}`,
            });
          } catch {
            // Notification persistence is optional.
          }
        },
        onGenerationEnd: () => {
          setGenerationCounts((previous) => {
            const currentCount = previous[tabId] || 0;
            if (currentCount <= 1) {
              const next = { ...previous };
              delete next[tabId];
              return next;
            }
            return { ...previous, [tabId]: currentCount - 1 };
          });
        },
        onGenerationComplete: (data) => {
          // Every studio's finished result also goes to the account (the Library tab lists them).
          void saveCompletedToAccount(tabId, data);
          pushNotification({ type: 'success', tabId, label: tabLabel(tabId), resultUrl: data?.url || null, resultKind: data?.type === 'image' || data?.type === 'video' ? data.type : undefined });
          // Persist to the notification center. Shared dedupe key with muapiHooks
          // (gen-job:<requestId>) prevents duplicate rows when both fire.
          const requestId = data?.requestId ?? data?.id ?? data?.url;
          if (requestId && !persistedGenerations.current.has(requestId)) {
            persistedGenerations.current.add(requestId);
            try {
              void emitNotification({
                type: 'generation_complete',
                category: studioCategory(tabId),
                title: `${tabLabel(tabId)} generation complete`,
                summary: `Your ${tabId} result is ready`,
                priority: 'normal',
                actionUrl: `/studio/${tabId}`,
                resourceType: 'generation',
                resourceId: requestId,
                dedupe: `gen-job:${requestId}`,
              });
            } catch {
              // Notification persistence is optional; local toast still renders.
            }
          }
        },
        onGenerationError: (errorOrMessage) => {
          const message = typeof errorOrMessage === 'string'
            ? errorOrMessage
            : (errorOrMessage?.message || errorOrMessage?.error || String(errorOrMessage || 'Generation failed'));
          pushNotification({ type: 'error', tabId, label: tabLabel(tabId), message });
          if (apiKeyRef.current) void fetchBalance(apiKeyRef.current);
          try {
            void emitNotification({
              type: 'generation_failed',
              category: studioCategory(tabId),
              title: `${tabLabel(tabId)} generation failed`,
              summary: message,
              priority: 'high',
              actionUrl: `/studio/${tabId}`,
              resourceType: 'generation',
              dedupe: `gen-fail:${tabId}:${Math.floor(Date.now() / 60000)}`,
            });
          } catch {
            // Notification persistence is optional.
          }
        },
      };
    }
    return byTab;
  }, [fetchBalance, pushNotification, tabLabel, emitNotification]);

  const activeGenerations = TABS
    .filter((tab) => generationCounts[tab.id] > 0)
    .map((tab) => ({ tabId: tab.id, label: tab.label, count: generationCounts[tab.id] }));

  const handleOpenNotification = (notification) => {
    handleTabChange(notification.tabId);
    dismissNotification(notification.id);
  };

  useEffect(() => {
    setHasMounted(true);
    if (demoMode) {
      clearApiKey();
      clearOpenAiKey();
      return;
    }
    // The centralized auth config already restored keys from localStorage/cookies
    // on module load. The account's saved keys still win: a browser can hold an
    // old MuAPI key (e.g. one later regenerated at muapi.ai and re-saved from
    // another device), which MuAPI then rejects on every call. So we always ask
    // the account once, and only fall back to the local keys if it has none.
    // Wait for sign-in to load: asked earlier, the account answers "not signed in" and the
    // key saved at sign-up looks missing. Check again when the visitor signs in or out.
    if (!authLoaded) return;
    const checkedAs = isSignedIn ? 'signed-in' : 'signed-out';
    if (hasApiKey && hasOpenAiKey && accountKeysChecked.current === checkedAs) return;
    accountKeysChecked.current = checkedAs;
    let cancelled = false;
    (async () => {
      let restored = '';
      let restoredOpenai = '';
      let status = null;
      try {
        const res = isSignedIn ? await fetch('/api/auth/muapi-key', { credentials: 'same-origin' }) : null;
        if (res?.ok) {
          const data = await res.json();
          restored = data?.key ? String(data.key).trim() : '';
          restoredOpenai = data?.openaiKey ? String(data.openaiKey).trim() : '';
        }
        // Only a response that was read counts; one that fails to parse stays "unknown" (null).
        status = res ? res.status : null;
      } catch {
        // Offline or not signed in — the user can still enter keys manually.
      }
      if (cancelled) return;
      const localKey = (apiKeyRef.current || '').trim();
      const localOpenai = (openaiKeyRef.current || '').trim();
      if (restored && restored !== localKey) {
        setApiKey(restored);
        fetchBalance(restored);
      }
      if (restoredOpenai && restoredOpenai !== localOpenai) {
        setOpenAiKey(restoredOpenai);
      }
      // First-login pop-up only when a signed-in account truly has no MuAPI key (the OpenAI key is
      // optional, as the pop-up says). Never on "not signed in" or a failed lookup.
      if (!embedded && shouldPromptForKeys({ signedIn: !!isSignedIn, status, accountKey: restored, localKey })) {
        setShowApiKeyPopup(true);
      }
    })();
    return () => { cancelled = true; };
  }, [fetchBalance, embedded, demoMode, authLoaded, isSignedIn, hasApiKey, hasOpenAiKey, setApiKey, setOpenAiKey]);

  const [isSavingKey, setIsSavingKey] = useState(false);

  const verifyMuapiKey = useCallback(async (key) => {
    const { getUserBalance } = await import('studio');
    await getUserBalance(key);
  }, []);

  const handleKeySave = useCallback(async (key, openaiKeyValue) => {
    if (demoMode) return;

    const trimmed = (key || '').trim();
    const trimmedOpenai = (openaiKeyValue || '').trim();

    setIsSavingKey(true);
    setAuthError(null);

    try {
      // ── Validate formats ────────────────────────────────────────────────────
      if (trimmed && !isValidKeyFormat(trimmed)) {
        throw new Error('API key looks invalid (contains spaces or control characters). Re-copy it from your MuAPI dashboard.');
      }
      if (trimmedOpenai && !isValidKeyFormat(trimmedOpenai)) {
        throw new Error('OpenAI key looks invalid (contains spaces or control characters). Re-copy it from your OpenAI dashboard.');
      }

      // ── Verify MuAPI credential before persisting ───────────────────────────
      if (trimmed) {
        try {
          await verifyMuapiKey(trimmed);
        } catch (err) {
          const status = err?.status || err?.response?.status;
          const isAuthError =
            status === 401 ||
            status === 403 ||
            /401|403|unauthorized|forbidden|not authorized/i.test(err?.message || '');
          if (isAuthError) {
            throw new Error('That MuAPI key is invalid or unauthorized. Double-check it on your MuAPI dashboard and try again.');
          }
          throw new Error('Could not verify the MuAPI key. Check your connection and try again.');
        }
      }

      // ── Persist MuAPI server-side (only when a new value is provided) ────────
      if (trimmed) {
        const muRes = await fetch('/api/auth/muapi-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ key: trimmed }),
        });
        const muData = await readJsonResponse(muRes);
        if (!muRes.ok || !muData.ok) {
          throw new Error(muData.error || 'Failed to save MuAPI key');
        }
      }

      // ── Persist OpenAI server-side (only when a new value is provided) ───────
      if (trimmedOpenai) {
        try {
          const result = await saveOpenAIKey(trimmedOpenai);
          if (result.warning) {
            setAuthError(result.warning);
          }
        } catch (err) {
          throw new Error(err.message || 'We couldn\'t securely save your OpenAI key. Please try again.');
        }
      }

      // ── Server accepted: now update local state ──────────────────────────────
      if (trimmed) setApiKey(trimmed);
      if (trimmedOpenai) setOpenAiKey(trimmedOpenai);

      setSettingsKeyInput('');
      setSettingsOpenaiInput('');
      setShowSettings(false);
      setShowApiKeyPopup(false);
      settingsClosedAt.current = Date.now();

      if (trimmed) fetchBalance(trimmed).catch(() => {});
    } catch (err) {
      // Server or verification failure: keep previous credentials, show error.
      setAuthError(err.message || 'We couldn\'t save your keys. Please try again.');
    } finally {
      setIsSavingKey(false);
    }
  }, [fetchBalance, setApiKey, setOpenAiKey, verifyMuapiKey, demoMode]);

  const handleKeyChange = useCallback(() => {
    if (demoMode) return;
    clearApiKey();
    clearOpenAiKey();
    setBalance(null);
    setSettingsKeyInput('');
    setSettingsOpenaiInput('');
    setAuthError(null);
    // Also forget the keys stored against the user's account.
    fetch('/api/auth/muapi-key', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
  }, [clearApiKey, clearOpenAiKey]);

  // Inject API keys into all outgoing Axios requests (prop-based approach).
  // We use an interceptor to be selective and NOT send the keys to external
  // domains like S3. The MuAPI key goes to x-api-key; the OpenAI key goes to
  // x-openai-key so the Supabase edge functions can use the user's own key.
  useEffect(() => {
    // Safety: Clear any global defaults that might have been set previously
    delete axios.defaults.headers.common['x-api-key'];
    delete axios.defaults.headers.common['x-openai-key'];

    const paymentResponseInterceptor = axios.interceptors.response.use(undefined, (error) => {
      if (error?.response?.status === 403 && error?.response?.data?.error === 'PAYMENT_REQUIRED') {
        openUpgradeModal(error.response.data.entitlement || 'default');
      }
      return Promise.reject(error);
    });

    const FETCH_PATCH_FLAG = Symbol.for('smartvideo.paymentRequiredFetchPatch');
    if (typeof window !== 'undefined' && !window[FETCH_PATCH_FLAG]) {
      window[FETCH_PATCH_FLAG] = true;
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const response = await originalFetch(input, init);
        if (response.status === 403) {
          try {
            const data = await response.clone().json();
            if (data?.error === 'PAYMENT_REQUIRED') {
              openUpgradeModal(data.entitlement || 'default');
            }
          } catch {
          }
        }
        return response;
      };
    }

    if (!apiKey && !openaiKey) return () => {
      axios.interceptors.response.eject(paymentResponseInterceptor);
    };

    const interceptorId = axios.interceptors.request.use((config) => {
      // Check if URL is local/proxied
      const isRelative = config.url.startsWith('/') || !config.url.startsWith('http');
      const isInternalProxy = config.url.includes('/api/app') || config.url.includes('/api/workflow') || config.url.includes('/api/agents') || config.url.includes('/api/api') || config.url.includes('/api/v1');

      if (isRelative || isInternalProxy) {
        if (apiKey) config.headers['x-api-key'] = apiKey.trim();
        if (openaiKey) config.headers['x-openai-key'] = openaiKey.trim();
      }

      return config;
    });

    return () => {
      axios.interceptors.request.eject(interceptorId);
      axios.interceptors.response.eject(paymentResponseInterceptor);
    };
  }, [apiKey, openaiKey, openUpgradeModal]);

  // Opening Settings re-checks the active MuAPI key, so the banner reflects the
  // key's state now (cleared on success, "rejected" on a 401/403).
  useEffect(() => {
    if (showSettings && apiKey) fetchBalance(apiKey);
  }, [showSettings, apiKey, fetchBalance]);

  // Poll for balance every 30 seconds if key is present
  useEffect(() => {
    if (!apiKey) return;
    const interval = setInterval(() => fetchBalance(apiKey), 30000);
    return () => clearInterval(interval);
  }, [apiKey, fetchBalance]);

  // When MuAPI reports the key is invalid/missing, surface the message but do not
  // immediately wipe the saved key. The user may have a transient failure or want
  // to inspect/update the key manually via the "Change Key" button.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastOpenAt = 0;
    const DEDUPE_WINDOW = 1000;
    const onAuthRequired = (e) => {
      // Ignore auth-required events for 3 seconds after the user manually
      // closed the settings modal. This prevents background balance polls
      // or redundant verify requests from immediately reopening it.
      if (Date.now() - settingsClosedAt.current < 3000) return;
      const now = Date.now();
      if (now - lastOpenAt < DEDUPE_WINDOW) return;
      lastOpenAt = now;

      // MuAPI's own wording ("Not authorized: missing or invalid credentials")
      // reads like the app lost the key; say plainly that MuAPI refused it.
      setAuthError(muapiAuthMessage(e?.detail?.message));
      // No key saved yet: the one "Welcome" key popup is the place to add it, never a second modal on top.
      // Settings is for managing a key that already exists (for example one MuAPI just refused).
      if (!(apiKeyRef.current || '').trim()) {
        setShowApiKeyPopup(true);
        return;
      }
      setShowSettings(true);
    };
    window.addEventListener('muapi:auth-required', onAuthRequired);
    return () => window.removeEventListener('muapi:auth-required', onAuthRequired);
  }, []);

  // Drag and Drop Handlers
  const dragDepth = useRef(0);
  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragEnter = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current += 1;
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    // Track nested enter/leave events with a depth counter so moving between
    // child elements doesn't flicker the overlay off prematurely.
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth.current = 0;
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      setDroppedFiles(files);
    }
  }, []);

  const handleFilesHandled = useCallback(() => {
    setDroppedFiles(null);
  }, []);

  if (!hasMounted) return (
    <div className="min-h-screen bg-[#050505] flex items-center justify-center">
      <div className="animate-spin text-[#22d3ee] text-3xl">◌</div>
    </div>
  );

  // Mounts a matching studio on its first visit and keeps it mounted (hidden)
  // afterwards. Only the active studio receives dropped files and template
  // data, so a hidden studio never acts on another studio's input.
  const persistentStudio = (tabId, render) => {
    const active = activeTab === tabId;
    if (!active && !visitedTabs.has(tabId)) return null;
    return (
      <div key={`${tabId}:${handoffKeys[tabId] || 0}`} className={active ? 'h-full w-full' : 'hidden'}>
        {render(active)}
      </div>
    );
  };

  return (
    <div 
      className="h-screen bg-[#030303] flex flex-col overflow-hidden text-white relative"
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-[100] bg-[#22d3ee]/10 backdrop-blur-md border-4 border-dashed border-[#22d3ee]/50 flex items-center justify-center pointer-events-none transition-all duration-300">
          <div className="bg-[#0a0a0a] p-8 rounded-3xl border border-white/10 shadow-2xl flex flex-col items-center gap-4 scale-110 animate-pulse">
            <div className="w-20 h-20 bg-[#22d3ee] rounded-2xl flex items-center justify-center">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
              </svg>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-xl font-bold text-white">Drop your media here</span>
              <span className="text-sm text-white/40">Images, videos, or audio files</span>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      {isHeaderVisible && (
        <header className="flex-shrink-0 h-14 border-b border-white/[0.03] flex items-center justify-between px-3 md:px-6 bg-black/20 backdrop-blur-md z-40 gap-2 md:gap-4">
          {/* Left: Logo */}
          <div className="flex-shrink-0 flex items-center gap-2">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span className="text-sm font-bold tracking-tight hidden sm:block">SmartVideo GO</span>
          </div>

          {/* Center: studio links in the order a user makes a video, with fade edges */}
          <div className="flex-1 min-w-0 mx-1 sm:mx-6 relative overflow-hidden h-full flex items-center justify-start">
            <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#030303] to-transparent pointer-events-none z-10" />

             <nav
               ref={tabNavRef}
               aria-label="Studios"
               onWheel={(e) => {
                 // A mouse wheel scrolls vertically; turn it into a sideways
                 // scroll so every studio tab is reachable without a trackpad.
                 const el = e.currentTarget;
                 if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
                   el.scrollLeft += e.deltaY;
                 }
               }}
               className="flex items-center gap-4 overflow-x-auto scrollbar-none w-full h-full pl-8 pr-8"
             >
               {TAB_GROUPS.map((group, index) => (
                 <div key={group.id} role="group" aria-label={group.label} className="flex items-center gap-4 h-full flex-shrink-0">
                   {index > 0 && <span aria-hidden="true" className="h-4 w-px bg-white/10 flex-shrink-0" />}
                   <span className="text-[10px] font-bold uppercase tracking-wider text-white/25 flex-shrink-0 select-none">{group.label}</span>
                   {groupItemIds(group).map((id) => (
                     <button
                       key={id}
                       data-tab={id}
                       onClick={() => handleTabChange(id)}
                       className={`relative text-[13px] font-medium transition-all duration-300 whitespace-nowrap px-1 flex-shrink-0 flex items-center h-full ${
                         activeTab === id
                           ? 'text-[#22d3ee]'
                           : 'text-white/50 hover:text-white'
                       }`}
                     >
                       <span className="relative z-10">{tabLabel(id)}</span>
                       {activeTab === id && (
                         <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#22d3ee] to-[#a855f7] rounded-full shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
                       )}
                     </button>
                   ))}
                 </div>
               ))}
               <span aria-hidden="true" className="h-4 w-px bg-white/10 flex-shrink-0" />
               <Link
                 href="/academy"
                 className={`relative inline-flex text-[13px] font-medium transition-all duration-300 whitespace-nowrap px-1 flex-shrink-0 items-center h-full ${
                   pathname === '/academy'
                     ? 'text-[#22d3ee]'
                     : 'text-white/50 hover:text-white'
                 }`}
               >
                 <span className="relative z-10">Academy</span>
                 {pathname === '/academy' && (
                   <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#22d3ee] to-[#a855f7] rounded-full shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
                 )}
               </Link>
               {!demoMode && isSignedIn && (
                 <button
                   data-tab="library"
                   onClick={() => handleTabChange('library')}
                   title="Library — everything you have generated, saved to your account"
                   aria-label="Library"
                   aria-current={activeTab === 'library' ? 'page' : undefined}
                   className={`relative text-[13px] font-medium transition-all duration-300 whitespace-nowrap px-1 flex-shrink-0 flex items-center h-full ${
                     activeTab === 'library' ? 'text-[#22d3ee]' : 'text-white/50 hover:text-white'
                   }`}
                 >
                   <span className="relative z-10">Library</span>
                   {activeTab === 'library' && (
                     <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#22d3ee] to-[#a855f7] rounded-full shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
                   )}
                 </button>
               )}
             </nav>

            <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#030303] to-transparent pointer-events-none z-10" />
          </div>

          {/* Right: Actions */}
          <div className="flex-shrink-0 flex items-center gap-2 md:gap-4">
            {/* Studios with no prompt bar of their own: one Personalize button here, handing over the latest saved image/video. */}
            {/* The header sits above DemoPersonalizeProvider, so the button is portaled into this slot from inside it. */}
            <div ref={setPersonalizeSlot} className="flex items-center" data-testid="studio-personalize-header-slot" />
            <div className="flex items-center gap-2 md:gap-3 bg-white/5 px-2 md:px-3 py-1.5 rounded-full border border-white/5 transition-colors">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <div className="flex flex-col">
                <span className="text-xs font-bold text-white/90">
                  ${balance !== null ? `${balance}` : '---'}
                </span>
              </div>
            </div>

            <PreviewModeBadge />


            {!demoMode && (
              <button
                onClick={() => { setAuthError(null); if (apiKey) setShowSettings(true); else setShowApiKeyPopup(true); }}
                title="Settings — API key, local models, preferences"
                aria-label="Settings"
                className="flex items-center gap-2 px-2 md:px-3 py-1.5 rounded-md border border-white/10 bg-white/5 text-[13px] font-bold text-white/80 hover:text-white hover:bg-white/10 hover:border-white/20 transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0-2.83l-.06-.06a1.65 1.65 0 0 0-.33-1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                <span className="hidden md:inline">Settings</span>
              </button>
            )}

            {!demoMode && <NotificationBell />}

            {!demoMode && isSignedIn && <SignOutButton />}
          </div>
        </header>
      )}

      {/* Studio Content */}
      <AiAssistantProvider apiKey={apiKey} openaiKey={openaiKey}>
      <SocialPublishProvider apiKey={apiKey} onRequestApiKey={() => (apiKey ? setShowSettings(true) : setShowApiKeyPopup(true))}>
      <DemoPersonalizeProvider apiKey={apiKey}>
      <LandingPagePickerProvider>
      {personalizeSlot && ((PERSONALIZE_CHROME_STUDIOS[activeTab] && activeTab !== 'brand-studio') || (activeTab === 'muapi-studio' && !apiKey)) && createPortal(
        // GO AI Studio has its own prompt-bar button, but without a MuAPI key it shows only the "Connect your key" panel.
        <div key={activeTab} className="flex items-center gap-2">
          <LatestCreationPersonalize studioTab={activeTab} originStudio={activeTab === 'muapi-studio' ? 'go-ai-studio' : undefined} />
          <LatestCreationVideoPage studioTab={activeTab} originStudio={activeTab === 'muapi-studio' ? 'go-ai-studio' : undefined} />
        </div>,
        personalizeSlot,
      )}
      <div className="flex-1 min-h-0 relative overflow-hidden">
         {persistentStudio('image', (active) => <ImageStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['image']} />)}
         {persistentStudio('video', (active) => <VideoStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeActionVideo} {...generationCallbacks['video']} />)}
         {persistentStudio('clipping', (active) => <ClippingStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeAction} renderCaptionAction={renderCaptionAction} {...generationCallbacks['clipping']} />)}
         {persistentStudio('motion-control', (active) => <MotionControlStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} locale={locale} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['motion-control']} />)}
         {persistentStudio('lipsync', (active) => <LipSyncStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['lipsync']} />)}
         {persistentStudio('cinema', (active) => <CinemaStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['cinema']} />)}
         {persistentStudio('audio', (active) => <AudioStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} {...generationCallbacks['audio']} />)}
         {persistentStudio('marketing', (active) => <MarketingStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['marketing']} />)}
         {activeTab === 'motion-director' && <MotionDirectorEntry apiKey={apiKey} renderPersonalizeAction={renderPersonalizeAction} droppedFiles={droppedFiles} onFilesHandled={handleFilesHandled} templateData={templateData} locale={locale} />}
         {persistentStudio('recast', (active) => <RecastStudio apiKey={apiKey} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['recast']} />)}
         {persistentStudio('edit', (active) => <EditStudio apiKey={apiKey} active={active} renderPersonalizeAction={renderPersonalizeAction} {...generationCallbacks['edit']} />)}
         {persistentStudio('layers', (active) => <LayersStudio apiKey={apiKey} renderPersonalizeAction={renderPersonalizeAction} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} locale={locale} {...generationCallbacks['layers']} />)}
         {persistentStudio('workflows', (active) => <WorkflowStudio apiKey={apiKey} isHeaderVisible={isHeaderVisible} onToggleHeader={setIsHeaderVisible} templateData={active ? templateData : null} {...generationCallbacks['workflows']} />)}
         {persistentStudio('agents', (active) => <AgentStudio apiKey={apiKey} isHeaderVisible={isHeaderVisible} onToggleHeader={setIsHeaderVisible} templateData={active ? templateData : null} locale={locale} />)}
         {activeTab === 'design-agent' && <DesignAgentStudio apiKey={apiKey} renderPersonalizeAction={renderPersonalizeAction} onRequestApiKey={() => setShowApiKeyPopup(true)} isHeaderVisible={isHeaderVisible} onToggleHeader={setIsHeaderVisible} templateData={templateData} />}
         {activeTab === 'vfx-studio' && <MemoryRouter initialEntries={['/']}><VFXStudio apiKey={apiKey} onRequestApiKey={() => setShowApiKeyPopup(true)} onDismissApiKey={() => setShowApiKeyPopup(false)} templateData={templateData} renderPersonalizeAction={renderPersonalizeAction} /></MemoryRouter>}
         {activeTab === 'smartchat' && <div className="absolute inset-0"><SmartChatStudio /></div>}
         {activeTab === 'smartwarmupai' && <div className="absolute inset-0"><SmartWarmupAIStudio /></div>}
         {activeTab === 'storyboard' && <Storyboard apiKey={apiKey} templateData={templateData} onRequestApiKey={() => setShowApiKeyPopup(true)} />}
         {persistentStudio('zackd', (active) => <ZackDStudio apiKey={apiKey} renderPersonalizeAction={renderPersonalizeAction} droppedFiles={active ? droppedFiles : null} onFilesHandled={handleFilesHandled} templateData={active ? templateData : null} locale={locale} {...generationCallbacks['zackd']} />)}
         {persistentStudio('microdrama', () => <MicroDramaStudio apiKey={apiKey} />)}
         {activeTab === 'library' && <LibraryStudio apiKey={apiKey} />}
         {activeTab === 'smartdownloader' && <SmartDownloaderStudio />}
         {activeTab === 'agentsdr' && <div className="absolute inset-0"><AgentSDRStudio /></div>}
         {activeTab === 'smartreports' && <div className="absolute inset-0"><SmartReportsStudio /></div>}
         {activeTab === 'smartsales' && <div className="absolute inset-0"><SmartSalesStudio onRequestApiKey={() => setShowApiKeyPopup(true)} /></div>}
         {activeTab === 'video-outreach' && <VideoOutreachStudio />}
         {activeTab === 'thumbnail-studio' && <ThumbnailStudio apiKey={apiKey} droppedFiles={droppedFiles} onFilesHandled={handleFilesHandled} templateData={templateData} renderPersonalizeAction={renderPersonalizeAction} />}
         {activeTab === 'brand-studio' && (
           <div className="flex items-center justify-center h-full">
             <p className="text-white/50">Loading Brand Studio…</p>
           </div>
         )}
         {persistentStudio('ai-influencer', (active) => <AiInfluencerStudio apiKey={apiKey} templateData={active ? templateData : null} locale={locale} renderPersonalizeAction={renderPersonalizeActionOverlay} {...generationCallbacks['ai-influencer']} />)}
          {activeTab === 'go-ai-viral' && <GoViralGate><GoAiViralStudio apiKey={apiKey} /></GoViralGate>}
          {activeTab === 'muapi-studio' && <GoAiStudioPanel apiKey={apiKey} renderPersonalizeAction={renderPersonalizeAction} onRequestApiKey={() => (apiKey ? setShowSettings(true) : setShowApiKeyPopup(true))} />}
          {activeTab === 'apps' && <AppsStudio locale={locale} />}
          {activeTab === 'skills' && <div className="h-full overflow-y-auto p-4 md:p-8"><SkillsBrowser apiKey={apiKey} /></div>}
      </div>
      </LandingPagePickerProvider>
      </DemoPersonalizeProvider>
      </SocialPublishProvider>
      </AiAssistantProvider>

      {/* Hover help for every studio control (cyan/purple scheme of this app). */}
      <StudioTooltips />
      {/* "Ask GO AI" help assistant — one launcher for every studio. Hides itself when the agent is not configured. */}
      <HelpAgent studioId={activeTab} studioLabel={TABS.find((t) => t.id === activeTab)?.label ?? null} onRequestApiKey={() => (apiKey ? setShowSettings(true) : setShowApiKeyPopup(true))} />

      {/* Global generation activity and notification stack */}
      {(activeGenerations.length > 0 || notifications.length > 0) && (
        <div
          aria-live="polite"
          aria-label={notificationCopy.ariaLabel}
          className="fixed top-16 right-5 z-[200] flex max-h-[calc(100vh-80px)] w-[340px] max-w-[calc(100vw-32px)] flex-col gap-2 overflow-x-hidden overflow-y-auto global-notif-stack pointer-events-none"
          data-testid="global-notification-stack"
        >
          {activeGenerations.map((generation) => (
            <div
              key={generation.tabId}
              role="status"
              data-generation-tab={generation.tabId}
              className="pointer-events-auto flex items-center gap-3 rounded-xl border border-cyan-500/40 bg-white px-3.5 py-3 text-[13px] text-zinc-900 shadow-[0_10px_30px_rgba(0,0,0,0.15)]"
              data-testid="generation-activity"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-50">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-cyan-600/30 border-t-cyan-600" aria-hidden="true" />
              </span>
              <p className="min-w-0 flex-1 font-semibold leading-5 text-zinc-900">
                {generation.label} {notificationCopy.generating}
                {generation.count > 1 ? ` (${generation.count})` : ''}
              </p>
            </div>
          ))}

          {notifications.map((notif) => {
            const errorText = typeof notif.message === 'string' ? notif.message : String(notif.message?.message || notif.message || '');
            return (
              <div
                key={notif.id}
                role={notif.type === 'error' ? 'alert' : 'status'}
                data-notification-type={notif.type}
                data-notification-tab={notif.tabId}
                className="pointer-events-auto flex items-start gap-3 rounded-xl border bg-white px-3.5 py-3 text-[13px] text-zinc-900 shadow-[0_10px_30px_rgba(0,0,0,0.15)]"
                style={{
                  borderColor: notif.type === 'success' ? 'rgba(6,182,212,0.4)' : 'rgba(239,68,68,0.4)',
                  animation: 'slideInRight 280ms cubic-bezier(0.16,1,0.3,1) forwards',
                }}
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    notif.type === 'success'
                      ? 'border-cyan-400/40 bg-cyan-50 text-cyan-600'
                      : 'border-red-400/40 bg-red-50 text-red-600'
                  }`}
                >
                  {notif.type === 'success' ? (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m5 12 4 4L19 6" />
                    </svg>
                  ) : (
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v6" />
                      <path d="M12 17h.01" />
                    </svg>
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-5 text-zinc-900">
                    {notif.label}
                    <span className="font-normal text-zinc-500">
                      {' '}
                      {notif.type === 'success' ? notificationCopy.generationComplete : notificationCopy.generationFailed}
                    </span>
                  </p>
                  {notif.type === 'error' && errorText && (
                    <p className="mt-0.5 line-clamp-2 text-[12px] font-medium leading-4 text-red-600" title={errorText}>
                      {errorText}
                    </p>
                  )}
                  {notif.type === 'success' && (
                    <>
                      <p className="mt-0.5 text-[12px] leading-4 text-zinc-500">{notificationCopy.resultReady}</p>
                      <button
                        type="button"
                        onClick={() => handleOpenNotification(notif)}
                        className="mt-1.5 text-[11px] font-bold text-cyan-600 transition-colors hover:text-cyan-700"
                        aria-label={notificationCopy.openResult.replace('{label}', notif.label)}
                      >
                        {notificationCopy.open}
                      </button>
                      {notif.resultUrl && normalizeVideo({ url: notif.resultUrl, kind: notif.resultKind }, { allowImage: true }) && (
                        <button
                          type="button"
                          data-action="create-landing-page"
                          onClick={() => { if (openVideoPageFor({ url: notif.resultUrl, kind: notif.resultKind, studio: notif.tabId }, { navigate: () => window.dispatchEvent(new CustomEvent(OPEN_VIDEO_PAGES_EVENT, { detail: { my: true } })) })) dismissNotification(notif.id); }}
                          className="ml-3 mt-1.5 text-[11px] font-bold text-cyan-600 transition-colors hover:text-cyan-700"
                        >
                          Create landing page
                        </button>
                      )}
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissNotification(notif.id)}
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus:outline-none focus:ring-1 focus:ring-zinc-300"
                  aria-label={notificationCopy.dismissNotification}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Keyframe for toast slide-in & scrollbar suppression */}
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(110%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        .global-notif-stack::-webkit-scrollbar { display: none; }
        .global-notif-stack { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* First-login API key popup — on-brand overlay modal with an X close
          button, wired to the same handleKeySave / MuAPI persistence logic as
          the Settings modal. Shown once when a signed-in user has no key yet. */}
      {showApiKeyPopup && !apiKey && !demoMode && (
        <ApiKeyModal
          overlay
          onSave={handleKeySave}
          onClose={() => { setAuthError(null); setShowApiKeyPopup(false); }}
          error={authError}
          loading={isSavingKey}
          title="Welcome to SmartVideo GO"
          subtitle={
            <>Enter your <a href="https://muapi.ai/access-keys" target="_blank" rel="noreferrer" className="text-[#22d3ee] hover:text-[#e5ff33] transition-colors">Muapi.ai</a> key to start creating. Add an <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" className="text-[#22d3ee] hover:text-[#e5ff33] transition-colors">OpenAI</a> key for AI-assisted features.</>
          }
        />
      )}

      {/* Settings Modal */}
      {showSettings && !demoMode && !(showApiKeyPopup && !apiKey) && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in-up">
          <div className="bg-[#0a0a0a] border border-white/10 rounded-xl p-8 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-white font-bold text-lg mb-2">
              {apiKey || openaiKey ? 'Settings' : 'Add your API keys'}
            </h2>
            <p className="text-white/40 text-[13px] mb-4">
              {apiKey || openaiKey
                ? 'Manage your AI studio preferences and authentication.'
                : 'Welcome! Add your own MuAPI and OpenAI keys to start generating.'}
            </p>
            
            {authError && (
              <div className="mb-4 p-3 rounded-md bg-red-500/10 border border-red-500/20 text-red-400 text-[12px]">
                {authError}
              </div>
            )}
            
            <div className="space-y-4 mb-8">
              {apiKey && (
                <div className="bg-white/5 border border-white/[0.03] rounded-md p-4">
                  <label className="block text-xs font-bold text-white/30 mb-2">
                    Active MuAPI Key
                  </label>
                  <div className="text-[13px] font-mono text-white/80">
                    {apiKey.slice(0, 8)}••••••••••••••
                  </div>
                </div>
              )}
              {openaiKey && (
                <div className="bg-white/5 border border-white/[0.03] rounded-md p-4">
                  <label className="block text-xs font-bold text-white/30 mb-2">
                    Active OpenAI Key
                  </label>
                  <div className="text-[13px] font-mono text-white/80">
                    {openaiKey.slice(0, 8)}••••••••••••••
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-white/30 mb-2">
                  {apiKey ? 'New MuAPI Key' : 'MuAPI Key'}
                </label>
                <input
                  type="password"
                  value={settingsKeyInput}
                  onChange={(e) => setSettingsKeyInput(e.target.value)}
                  placeholder="Enter your MuAPI key..."
                  disabled={isSavingKey}
                  className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-[13px] text-white placeholder:text-white/30 focus:outline-none focus:border-white/30 disabled:opacity-60"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={async () => {
                      const trimmed = settingsKeyInput.trim();
                      if (!trimmed || !isValidKeyFormat(trimmed)) {
                        setAuthError('API key looks invalid (contains spaces or control characters). Re-copy it from your MuAPI dashboard.');
                        return;
                      }
                      setIsSavingKey(true);
                      setAuthError(null);
                      try {
                        await fetchBalance(trimmed);
                        setApiKey(trimmed);
                        setSettingsKeyInput('');
                        const res = await fetch('/api/auth/muapi-key', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'same-origin',
                          body: JSON.stringify({ key: trimmed }),
                        });
                        const data = await readJsonResponse(res);
                        if (!res.ok || !data.ok) {
                          throw new Error(data.error || 'Failed to save MuAPI key');
                        }
                      } catch (err) {
                        setAuthError(err.message || 'We couldn\'t securely save your MuAPI key. Please try again.');
                      }
                      setIsSavingKey(false);
                    }}
                    disabled={isSavingKey || !settingsKeyInput.trim()}
                    className="flex-1 h-8 rounded-md bg-[#22d3ee]/10 text-[#22d3ee] hover:bg-[#22d3ee]/20 text-[11px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isSavingKey ? 'Saving…' : 'Save MuAPI Key'}
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-white/40">
                  {apiKey
                    ? 'Your key is stored securely to your account and restored automatically when you sign in.'
                    : 'Add your own MuAPI key to start generating. It is stored securely to your account, so you only need to enter it once.'}{' '}
                  <Link
                    href="https://muapi.ai/access-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#22d3ee] font-semibold hover:underline"
                  >
                    Get your key at muapi.ai
                  </Link>
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-white/30 mb-2">
                  {openaiKey ? 'New OpenAI Key' : 'OpenAI Key'}
                </label>
                <input
                  type="password"
                  value={settingsOpenaiInput}
                  onChange={(e) => setSettingsOpenaiInput(e.target.value)}
                  placeholder="sk-... (OpenAI key)"
                  disabled={isSavingKey}
                  className="w-full bg-white/5 border border-white/10 rounded-md px-3 py-2 text-[13px] text-white placeholder:text-white/30 focus:outline-none focus:border-white/30 disabled:opacity-60"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={async () => {
                      const trimmed = settingsOpenaiInput.trim();
                      if (!trimmed) return;
                      setIsSavingKey(true);
                      setAuthError(null);
                      try {
                        const result = await saveOpenAIKey(trimmed);
                        setOpenAiKey(trimmed);
                        setSettingsOpenaiInput('');
                        if (result.warning) {
                          setAuthError(result.warning);
                        }
                      } catch (err) {
                        setAuthError(err.message || 'We couldn\'t securely save your OpenAI key. Please try again.');
                      }
                      setIsSavingKey(false);
                    }}
                    disabled={isSavingKey || !settingsOpenaiInput.trim()}
                    className="flex-1 h-8 rounded-md bg-[#22d3ee]/10 text-[#22d3ee] hover:bg-[#22d3ee]/20 text-[11px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isSavingKey ? 'Saving…' : 'Save OpenAI Key'}
                  </button>
                  {openaiKey && (
                    <button
                      onClick={async () => {
                        setIsSavingKey(true);
                        setAuthError(null);
                        try {
                          await deleteOpenAIKey();
                          clearOpenAiKey();
                          setSettingsOpenaiInput('');
                        } catch (err) {
                          setAuthError(err.message || 'We couldn\'t remove your OpenAI key. Please try again.');
                        }
                        setIsSavingKey(false);
                      }}
                      disabled={isSavingKey}
                      className="h-8 px-3 rounded-md bg-red-500/10 text-red-400 hover:bg-red-500/20 text-[11px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-white/40">
                  {openaiKey
                    ? 'Used for prompt enhancement, script generation and some image paths. Stored securely to your account.'
                    : 'Used for prompt enhancement, script generation and some image paths. Add your own OpenAI key to enable them.'}{' '}
                  <Link
                    href="https://platform.openai.com/api-keys"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#22d3ee] font-semibold hover:underline"
                  >
                    Get your key at platform.openai.com
                  </Link>
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              {apiKey && (
                <button
                  onClick={handleKeyChange}
                  disabled={isSavingKey}
                  className="flex-1 h-10 rounded-md bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Change Key
                </button>
              )}
              <button
                onClick={() => { setAuthError(null); setShowSettings(false); settingsClosedAt.current = Date.now(); }}
                disabled={isSavingKey}
                className="flex-1 h-10 rounded-md bg-white/5 text-white/80 hover:bg-white/10 text-xs font-semibold transition-all border border-white/5 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      <UpgradeModal />
    </div>
  );
}
