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

/**
 * Unified notification provider for SmartVideo GO.
 *
 * Mounts once (in app/layout.js, inside ClerkProvider) and connects three
 * layers:
 *  - eventBus        : in-memory pub/sub with (type + dedupeKey) dedup window
 *  - persistentStore : IndexedDB cache of notification rows (in-memory fallback)
 *  - supabaseSync    : Realtime postgres_changes -> store + 30s polling fallback
 *
 * Context value:
 *   { notifications, unreadCount, unreadByCategory,
 *     markRead, markUnread, archive, restore, delete,
 *     emit, subscribe, settings, pushEnabled, isOnline, isVisible,
 *     emitNotification }
 */
export function NotificationProvider({ children }) {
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
    });
    syncRef.current = sync;
    sync.start();
    void refreshFromStore();
    void loadSettings(uid);

    return () => {
      sync.stop();
    };
  }, [authLoaded, isSignedIn, user?.id, store, refreshFromStore, loadSettings]);

  // ── Online / visibility tracking ──
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => setIsOnline(true);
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
  }, []);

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
      setPushEnabled(Boolean(prefs && prefs.push));
    } catch {
      // Settings are optional; notifications still work without them.
    }
  }, [supabase]);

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
      await supabase.rpc('mark_notifications_read', { p_ids: [id] });
    } catch {
      // Server update is best-effort; realtime/polling re-syncs the store.
    }
    broadcastMutation('read', { id });
  }, [store, supabase, refreshFromStore, broadcastMutation]);

  const markUnread = useCallback(async (id) => {
    await store.markUnread(id);
    await refreshFromStore();
    try {
      await supabase.rpc('mark_notifications_unread', { p_ids: [id] });
    } catch {
      // ignore
    }
    broadcastMutation('unread', { id });
  }, [store, supabase, refreshFromStore, broadcastMutation]);

  const archive = useCallback(
    async (id, archived = true) => {
      await store.archive(id, archived);
      await refreshFromStore();
      try {
        await supabase.rpc('archive_notifications', { p_ids: [id], p_archived: archived });
      } catch {
        // ignore
      }
      broadcastMutation(archived ? 'archive' : 'restore', { id, archived });
    },
    [store, supabase, refreshFromStore, broadcastMutation]
  );

  const restore = useCallback(async (id) => archive(id, false), [archive]);

  const deleteNotification = useCallback(async (id) => {
    await store.delete(id);
    await refreshFromStore();
    try {
      await supabase.rpc('delete_notifications', { p_ids: [id] });
    } catch {
      // ignore
    }
    broadcastMutation('delete', { id });
  }, [store, supabase, refreshFromStore, broadcastMutation]);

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

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      unreadByCategory,
      markRead,
      markUnread,
      archive,
      restore,
      delete: deleteNotification,
      emit,
      subscribe,
      settings,
      pushEnabled,
      isOnline,
      isVisible,
      emitNotification,
    }),
    [
      notifications,
      unreadCount,
      unreadByCategory,
      markRead,
      markUnread,
      archive,
      restore,
      deleteNotification,
      emit,
      subscribe,
      settings,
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
