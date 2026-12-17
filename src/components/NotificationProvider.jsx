// src/components/NotificationProvider.jsx
'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, useClerk } from '@clerk/nextjs';
import { supabase } from '@/lib/supabase';
import { defaultBus } from '@/lib/notifications/eventBus';
import { PersistentStore } from '@/lib/notifications/persistentStore';
import { createSupabaseSync } from '@/lib/notifications/supabaseSync';
import { registerServiceWorker } from '@/lib/notifications/serviceWorker';
import { setBadge } from '@/components/notifications/BadgeManager';
import { broadcast, onCrossTabChange, resyncOnVisibility } from '@/lib/notifications/crossTabSync';
const NotificationContext = createContext(null);

const CLERK_ENABLED = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const noop = () => {};
const MUTATION_QUEUE_KEY = 'svgo:notification-mutation-queue:v1';

function readMutationQueue() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MUTATION_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMutationQueue(queue) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTATION_QUEUE_KEY, JSON.stringify(queue.slice(-200)));
  } catch {
    // best-effort
  }
}

function enqueueMutation(item) {
  const queue = readMutationQueue();
  queue.push({ ...item, ts: Date.now() });
  writeMutationQueue(queue);
}

const NOOP_VALUE = {
  notifications: [],
  unreadCount: 0,
  unreadByCategory: {},
  userId: null,
  markRead: async () => {},
  markUnread: async () => {},
  archive: async () => {},
  restore: async () => {},
  delete: async () => {},
  emit: noop,
  subscribe: () => noop,
  settings: null,
  refreshSettings: async () => {},
  pushEnabled: false,
  isOnline: true,
  isVisible: true,
  emitNotification: async () => null,
};

function isDndActive(settings) {
  if (!settings) return false;
  if (settings.dnd_until) {
    const until = new Date(settings.dnd_until).getTime();
    if (Number.isFinite(until) && until > Date.now()) return true;
  }
  const qh = settings.quiet_hours;
  if (!qh) return false;
  // quiet_hours can be boolean (legacy) or {start,end}
  if (qh === true) return true;
  if (typeof qh === 'object' && qh.start && qh.end) {
    const now = new Date();
    const [sh, sm] = String(qh.start).split(':').map(Number);
    const [eh, em] = String(qh.end).split(':').map(Number);
    if ([sh, sm, eh, em].some((n) => !Number.isFinite(n))) return false;
    const cur = now.getHours() * 60 + now.getMinutes();
    const start = sh * 60 + sm;
    const end = eh * 60 + em;
    return start <= end ? (cur >= start && cur < end) : (cur >= start || cur < end);
  }
  return false;
}

function playNotificationSound(settings) {
  if (typeof window === 'undefined') return;
  const sound = settings?.sound || 'chime';
  if (sound === 'none' || settings?.silent) return;
  const volume = typeof settings?.volume === 'number' ? Math.max(0, Math.min(1, settings.volume)) : 0.5;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = sound === 'beep' ? 880 : 660;
    gain.gain.value = volume * 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => { try { ctx.close(); } catch {} };
  } catch {
    // audio best-effort
  }
}

function maybeShowDesktopNotification(notification, settings) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  if (settings?.silent) return;
  if (isDndActive(settings)) return;
  const enabled = settings?.enabled_categories;
  if (Array.isArray(enabled) && notification?.category && !enabled.includes(notification.category)) return;
  if (enabled && !Array.isArray(enabled) && typeof enabled === 'object' && notification?.category && enabled[notification.category] === false) return;
  try {
    const n = new Notification(notification.title || 'SmartVideo GO', {
      body: notification.summary || '',
      tag: notification.id ? String(notification.id) : undefined,
      silent: Boolean(settings?.silent),
    });
    n.onclick = () => {
      try { window.focus(); } catch {}
      if (notification.action_url || notification.actionUrl) {
        window.location.href = notification.action_url || notification.actionUrl;
      }
      n.close();
    };
  } catch {
    // browser notification best-effort
  }
}

/**
 * Unified notification provider for SmartVideo GO.
 *
 * Mounts once (in app/layout.js, inside ClerkProvider) and connects three
 * layers:
 *  - eventBus        : in-memory pub/sub with (type + dedupeKey) dedup window
 *  - persistentStore : IndexedDB cache of notification rows (in-memory fallback)
 *  - supabaseSync    : Realtime postgres_changes -> store + 30s polling fallback
 *
 * No-ops when Clerk is disabled (provider not mounted inside ClerkProvider).
 */
export function NotificationProvider({ children }) {
  if (!CLERK_ENABLED) {
    return <NotificationContext.Provider value={NOOP_VALUE}>{children}</NotificationContext.Provider>;
  }
  return <ClerkNotificationProvider>{children}</ClerkNotificationProvider>;
}

function ClerkNotificationProvider({ children }) {
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { user } = useClerk();

  const [store] = useState(() => new PersistentStore());
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadByCategory, setUnreadByCategory] = useState({});
  const [settings, setSettings] = useState(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isVisible, setIsVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );

  const syncRef = useRef(null);
  const userIdRef = useRef(null);
  const settingsRef = useRef(null);
  // Tracks event names currently subscribed to, so the same event name is
  // never subscribed twice (duplicate subscriptions are rejected).
  const subscribedEventsRef = useRef(new Set());

  const refreshFromStore = useCallback(async () => {
    const all = await store.getAll();
    const active = all.filter((n) => !n.archived_at);
    const unread = active.filter((n) => !n.read_at);
    setNotifications(
      active.sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
    );
    setUnreadCount(unread.length);
    const byCat = {};
    for (const n of unread) {
      byCat[n.category] = (byCat[n.category] || 0) + 1;
    }
    setUnreadByCategory(byCat);
  }, [store]);

  // ── Account isolation: reset every layer when the Clerk user changes ──
  useEffect(() => {
    const uid = user ? user.id : null;
    const changed = userIdRef.current !== null && userIdRef.current !== uid;
    if (changed) {
      setNotifications([]);
      setUnreadCount(0);
      setUnreadByCategory({});
      setSettings(null);
      setPushEnabled(false);
      subscribedEventsRef.current.clear();
      if (syncRef.current) {
        syncRef.current.stop();
        syncRef.current = null;
      }
      void store.clear();
    }
    userIdRef.current = uid;
  }, [user ? user.id : null, store]);

  const loadSettings = useCallback(async (uid) => {
    try {
      const { data, error } = await supabase
        .from('retarget_preferences')
        .select('*')
        .eq('clerk_user_id', uid)
        .maybeSingle();
      if (error) throw error;
      const prefs = data || null;
      setSettings(prefs);
      settingsRef.current = prefs;
      setPushEnabled(Boolean(prefs && prefs.push));
    } catch {
      // Settings are optional; notifications still work without them.
    }
  }, []);

  const flushMutationQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const queue = readMutationQueue();
    if (queue.length === 0) return;
    const remaining = [];
    for (const item of queue) {
      try {
        if (item.action === 'read') {
          await supabase.rpc('mark_notifications_read', { p_ids: [item.id] });
        } else if (item.action === 'unread') {
          await supabase.rpc('mark_notifications_unread', { p_ids: [item.id] });
        } else if (item.action === 'archive') {
          await supabase.rpc('archive_notifications', { p_ids: [item.id], p_archived: item.archived !== false });
        } else if (item.action === 'delete') {
          await supabase.rpc('delete_notifications', { p_ids: [item.id] });
        }
      } catch {
        remaining.push(item);
      }
    }
    writeMutationQueue(remaining);
  }, []);

  // ── Connect store + realtime sync once signed in ──
  useEffect(() => {
    if (!authLoaded || !isSignedIn || !user?.id) {
      if (syncRef.current) {
        syncRef.current.stop();
        syncRef.current = null;
      }
      return undefined;
    }
    const uid = user.id;
    if (syncRef.current && userIdRef.current === uid) return undefined;
    if (syncRef.current) syncRef.current.stop();

    const sync = createSupabaseSync({
      supabase,
      store,
      userId: uid,
      onChange: () => void refreshFromStore(),
      onInsert: (record) => {
        // Desktop notification + sound only when tab is hidden (avoid double signal).
        if (typeof document !== 'undefined' && !document.hidden) return;
        maybeShowDesktopNotification(record, settingsRef.current);
        playNotificationSound(settingsRef.current);
      },
    });
    syncRef.current = sync;
    try {
      sync.start();
    } catch (err) {
      // Realtime is best-effort. A misconfigured/unavailable Supabase client
      // must never throw out of this effect: it lives in the root layout, so an
      // uncaught error here replaces every signed-in page with the error screen.
      if (typeof console !== 'undefined') {
        console.warn('Notification sync unavailable:', err?.message || err);
      }
    }
    void refreshFromStore();
    void loadSettings(uid);

    return () => {
      sync.stop();
    };
  }, [authLoaded, isSignedIn, user?.id, store, refreshFromStore, loadSettings]);

  // ── Online / visibility tracking ──
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => { setIsOnline(true); void flushMutationQueue(); };
    const onOffline = () => setIsOnline(false);
    const onVisibility = () => setIsVisible(!document.hidden);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushMutationQueue]);

  // Flush any queued offline mutations after sign-in/load.
  useEffect(() => {
    if (isSignedIn) void flushMutationQueue();
  }, [isSignedIn, flushMutationQueue]);

  // ── Service worker registration (push) ──
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    void registerServiceWorker();
  }, []);

  // ── Cross-tab sync: listen for mutations from other tabs, broadcast our own ──
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const unlistenCrossTab = onCrossTabChange(({ action }) => {
      // Another tab mutated notification state: refresh our local view.
      if (action === 'read' || action === 'unread' || action === 'archive' || action === 'delete' || action === 'visibility') {
        void refreshFromStore();
      }
    });
    const unlistenVisibility = resyncOnVisibility(() => void refreshFromStore());
    return () => {
      unlistenCrossTab();
      unlistenVisibility();
    };
  }, [refreshFromStore]);

  const broadcastMutation = useCallback((action, payload = {}) => {
    if (typeof BroadcastChannel !== 'undefined') broadcast(action, payload);
  }, []);

  // ── Badge: keep the OS badge in sync with unreadCount ──
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    setBadge(unreadCount);
  }, [unreadCount]);

  // ── Event bus: subscribe / emit ──
  const subscribe = useCallback((eventName, listener) => {
    if (subscribedEventsRef.current.has(eventName)) {
      // Duplicate subscription for the same event name: rejected.
      return () => {};
    }
    const unsubscribe = defaultBus.subscribe(eventName, listener);
    subscribedEventsRef.current.add(eventName);
    return () => {
      unsubscribe();
      subscribedEventsRef.current.delete(eventName);
    };
  }, []);

  const emit = useCallback((type, payload = {}) => defaultBus.emit(type, payload), []);

  // ── Persisted actions (store first, then server RPC) ──
  const markRead = useCallback(async (id) => {
    await store.markRead(id);
    await refreshFromStore();
    try {
      const { error } = await supabase.rpc('mark_notifications_read', { p_ids: [id] });
      if (error) throw error;
    } catch {
      enqueueMutation({ action: 'read', id });
    }
    broadcastMutation('read', { id });
  }, [store, refreshFromStore, broadcastMutation]);

  const markUnread = useCallback(async (id) => {
    await store.markUnread(id);
    await refreshFromStore();
    try {
      const { error } = await supabase.rpc('mark_notifications_unread', { p_ids: [id] });
      if (error) throw error;
    } catch {
      enqueueMutation({ action: 'unread', id });
    }
    broadcastMutation('unread', { id });
  }, [store, refreshFromStore, broadcastMutation]);

  const archive = useCallback(
    async (id, archived = true) => {
      await store.archive(id, archived);
      await refreshFromStore();
      try {
        const { error } = await supabase.rpc('archive_notifications', { p_ids: [id], p_archived: archived });
        if (error) throw error;
      } catch {
        enqueueMutation({ action: 'archive', id, archived });
      }
      broadcastMutation(archived ? 'archive' : 'restore', { id, archived });
    },
    [store, refreshFromStore, broadcastMutation]
  );

  const restore = useCallback(async (id) => archive(id, false), [archive]);

  const deleteNotification = useCallback(async (id) => {
    await store.delete(id);
    await refreshFromStore();
    try {
      const { error } = await supabase.rpc('delete_notifications', { p_ids: [id] });
      if (error) throw error;
    } catch {
      enqueueMutation({ action: 'delete', id });
    }
    broadcastMutation('delete', { id });
  }, [store, refreshFromStore, broadcastMutation]);

  // ── Client-raised notification via the emit_notification RPC ──
  const emitNotification = useCallback(
    async ({
      type,
      category,
      title,
      summary,
      priority = 'normal',
      actionUrl,
      resourceType,
      resourceId,
      metrics,
      dedupe,
    }) => {
      const { data, error } = await supabase.rpc('emit_notification', {
        p_type: type,
        p_category: category,
        p_title: title,
        p_summary: summary,
        p_priority: priority,
        p_action_url: actionUrl ?? null,
        p_resource_type: resourceType ?? null,
        p_resource_id: resourceId ?? null,
        p_metrics: metrics ?? {},
        p_dedupe: dedupe ?? null,
      });
      if (error) throw error;
      return data;
    },
    [supabase]
  );

  const refreshSettings = useCallback(async () => {
    if (user?.id) await loadSettings(user.id);
  }, [user?.id, loadSettings]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      unreadByCategory,
      userId: user?.id ?? null,
      markRead,
      markUnread,
      archive,
      restore,
      delete: deleteNotification,
      emit,
      subscribe,
      settings,
      refreshSettings,
      pushEnabled,
      isOnline,
      isVisible,
      emitNotification,
    }),
    [
      notifications,
      unreadCount,
      unreadByCategory,
      user?.id,
      markRead,
      markUnread,
      archive,
      restore,
      deleteNotification,
      emit,
      subscribe,
      settings,
      refreshSettings,
      pushEnabled,
      isOnline,
      isVisible,
      emitNotification,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotification must be used within a <NotificationProvider>');
  }
  return ctx;
}
