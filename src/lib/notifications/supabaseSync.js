// src/lib/notifications/supabaseSync.js
import { supabase } from '@/lib/supabase';

/**
 * Sync between Supabase Realtime (postgres_changes on public.owner_notifications)
 * and the local PersistentStore.
 *
 * Realtime is the primary transport: INSERT/UPDATE/DELETE on owner_notifications
 * update the store immediately. If the realtime channel errors/times out, a
 * polling fallback refreshes the unread set every 30s.
 *
 * Usage:
 *   const sync = createSupabaseSync({ supabase, store, userId, onChange });
 *   sync.start();   // call once the user is signed in
 *   sync.stop();    // call on unmount / account switch
 */
export function createSupabaseSync({
  supabase: client = supabase,
  store,
  userId,
  onChange,
  onInsert,
} = {}) {
  let channel = null;
  let pollTimer = null;
  let stopped = false;

  const notify = () => {
    if (typeof onChange === 'function') onChange();
  };

  const applyChange = (payload) => {
    const eventType = payload.eventType; // INSERT | UPDATE | DELETE
    const record = payload.new || payload.record;
    const old = payload.old;
    try {
      if (eventType === 'INSERT' && record) {
        void store.save(record);
        if (typeof onInsert === 'function') {
          try { onInsert(record); } catch { /* ignore */ }
        }
      } else if (eventType === 'UPDATE') {
        if (record) void store.save(record);
        // An id change (rare) removes the old row.
        if (old && old.id && record && record.id !== old.id) {
          void store.delete(old.id);
        }
      } else if (eventType === 'DELETE') {
        const id = old ? old.id : record ? record.id : null;
        if (id != null) void store.delete(id);
      }
    } catch {
      // Sync of a single change must never throw.
    }
    notify();
  };

  /** Polling fallback: fetch the current user's unread notifications. */
  const syncUnread = async () => {
    const { data, error } = await client
      .from('owner_notifications')
      .select('*')
      .eq('clerk_user_id', userId)
      .is('read_at', null)
      .is('archived_at', null)
      .order('created_at', { ascending: false });
    if (error) throw error;
    for (const n of data || []) await store.save(n);
    notify();
  };

  const ensurePolling = () => {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (stopped) return;
      void syncUnread().catch(() => {});
    }, 30000);
  };

  const start = () => {
    stopped = false;
    channel = client
      .channel(`owner-notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'owner_notifications',
          // RLS already scopes rows to the caller; the filter is belt-and-braces.
          filter: `clerk_user_id=eq.${userId}`,
        },
        applyChange
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // Realtime is live: pull the current unread set once.
          void syncUnread();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          // Realtime unavailable: polling keeps the store fresh.
          ensurePolling();
        }
      });
    // Polling runs as a safety net even when realtime is healthy.
    ensurePolling();
  };

  const stop = () => {
    stopped = true;
    clearInterval(pollTimer);
    pollTimer = null;
    if (channel) {
      try {
        client.removeChannel(channel);
      } catch {
        // ignore
      }
      channel = null;
    }
  };

  return { start, stop, syncUnread };
}
