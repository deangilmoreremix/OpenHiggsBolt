'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Archive as ArchiveIcon,
  Bell,
  ChevronLeft,
  Settings2,
  X,
} from 'lucide-react';
import { useNotification } from '@/components/NotificationProvider';
import { setBadge } from './BadgeManager';
import { broadcast, resyncOnVisibility } from '@/lib/notifications/crossTabSync';
import NotificationSettings from './NotificationSettings';
import NotificationTestButton from './NotificationTestButton';

export const CATEGORY_LABELS = {
  leads: 'Lead',
  hot_prospects: 'Hot prospect',
  video_engagement: 'Video',
  personalization: 'Personalization',
  video_production: 'Video',
  image_production: 'Image',
  audio: 'Audio',
  social: 'Publishing',
  email_outreach: 'Email',
  analytics: 'Analytics',
  workflows: 'Workflow',
  account: 'Account',
  system: 'Alert',
};

const CATEGORY_TINT = {
  leads: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  hot_prospects: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  video_engagement: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  personalization: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  video_production: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  image_production: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  audio: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  social: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  email_outreach: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  analytics: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  workflows: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  account: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  system: 'border-red-500/30 bg-red-500/10 text-red-300',
};

const PRIORITY_DOT = { urgent: 'bg-red-500', high: 'bg-[#22d3ee]' };

function relativeTime(createdAt) {
  if (!createdAt) return '';
  const ms = Date.now() - new Date(createdAt).getTime();
  if (ms < 60000) return 'Just now';
  const min = Math.floor(ms / 60000);
  if (min < 60) return `${min}m ago`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}h ago`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day}d ago`;
  return new Date(createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function NotificationCenter({ onClose }) {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    unreadByCategory,
    markRead,
    markUnread,
    archive,
    delete: deleteNotification,
  } = useNotification();
  const [view, setView] = useState('list');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(false);
    setBadge(unreadCount);
  }, [notifications, unreadCount]);

  useEffect(() => {
    return resyncOnVisibility(({ action }) => {
      if (action === 'visibility') broadcast('visibility', {});
    });
  }, []);

  const filtered = useMemo(
    () => (filter === 'all' ? notifications : notifications.filter((n) => n.category === filter)),
    [notifications, filter]
  );

  const handleOpen = useCallback(
    (n) => {
      if (!n.read_at) void markRead(n.id).catch((e) => setError(String(e?.message || e)));
      const url = n.action_url || n.actionUrl;
      if (url) void router.push(url);
      broadcast('read', { id: n.id });
    },
    [markRead, router]
  );

  const handleToggleRead = useCallback(
    (n) => {
      void (n.read_at ? markUnread(n.id) : markRead(n.id)).catch((e) =>
        setError(String(e?.message || e))
      );
      broadcast(n.read_at ? 'unread' : 'read', { id: n.id });
    },
    [markRead, markUnread, setError]
  );

  const handleMarkAllRead = useCallback(async () => {
    for (const n of notifications) {
      if (!n.read_at) await markRead(n.id).catch(() => {});
    }
  }, [notifications, markRead]);

  const handleArchiveRead = useCallback(async () => {
    for (const n of notifications) {
      if (n.read_at) {
        await archive(n.id).catch(() => {});
        broadcast('archive', { id: n.id });
      }
    }
  }, [notifications, archive]);

  const handleDeleteAllArchived = useCallback(async () => {
    if (!window.confirm('Delete all notifications? This cannot be undone.')) return;
    for (const n of notifications) {
      await deleteNotification(n.id).catch(() => {});
      broadcast('delete', { id: n.id });
    }
  }, [notifications, deleteNotification]);

  const isPage = !onClose;

  return (
    <>
      {!isPage && (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      )}
      <div
        role="dialog"
        aria-modal={true}
        aria-label="Notifications"
        className={`transition-all duration-300 bg-[#0a0a0a]/95 backdrop-blur-xl border border-white/10 shadow-2xl text-white ${
          isPage
            ? 'mx-auto mt-8 mb-12 w-full max-w-5xl px-4 rounded-3xl'
            : 'fixed z-50 bottom-0 left-0 right-0 h-[88vh] rounded-t-3xl border-t md:top-[5rem] md:right-4 md:bottom-auto md:left-auto md:h-auto md:max-h-[80vh] md:w-[440px] md:rounded-2xl md:border md:shadow-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.03]">
          {view === 'settings' ? (
            <button
              onClick={() => setView('list')}
              className="flex items-center gap-2 rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[12px] font-medium text-white/80 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ChevronLeft size={16} />
              <span className="hidden sm:inline">Notification Settings</span>
            </button>
          ) : (
            <>
              <div className="flex flex-col">
                <h2 className="font-semibold text-white">Notifications</h2>
                <p className="text-[11px] text-white/40">
                  {unreadCount} unread
                </p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <button
                  onClick={() => setView('settings')}
                  className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                  aria-label="Notification settings"
                >
                  <Settings2 size={16} />
                </button>
                {onClose && (
                  <button
                    onClick={onClose}
                    className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {view === 'settings' ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4">
            <NotificationSettings onClose={() => setView('list')} />
          </div>
        ) : (
          <>
            <div className="px-3 pb-2">
              <NotificationTestButton />
            </div>
            {error && (
              <div className="px-3 mb-2 p-3 rounded-lg border border-red-500/20 bg-red-500/10 text-red-300 text-xs leading-relaxed">
                {error}
                <button
                  onClick={() => setError(null)}
                  className="ml-2 text-[10px] text-red-400 underline"
                  aria-label="Dismiss error"
                >
                  Dismiss
                </button>
              </div>
            )}

            {notifications.length > 0 && (
              <div className="px-3 pb-1">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleMarkAllRead}
                    className="px-2.5 py-1 rounded-md border border-white/10 bg-white/5 text-[11px] font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    Mark all as read
                  </button>
                  <button
                    onClick={handleArchiveRead}
                    className="px-2.5 py-1 rounded-md border border-white/10 bg-white/5 text-[11px] font-medium text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                  >
                    Archive all read
                  </button>
                  <button
                    onClick={handleDeleteAllArchived}
                    className="px-2.5 py-1 rounded-md border border-red-500/20 bg-red-500/5 text-[11px] font-medium text-red-300 hover:bg-red-500/10 hover:text-red-200 transition-colors"
                  >
                    Delete all archived
                  </button>
                </div>
              </div>
            )}

            <div className="px-3 pb-1">
              <div className="flex gap-2 overflow-x-auto scrollbar-none">
                <button
                  onClick={() => setFilter('all')}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                    filter === 'all'
                      ? 'border-[#22d3ee]/20 bg-[#22d3ee]/10 text-[#22d3ee]'
                      : 'border-transparent text-white/40 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  All <span className="text-white/50">({unreadCount})</span>
                </button>
                {Object.entries(CATEGORY_LABELS).map(([category, label]) => (
                  <button
                    key={category}
                    onClick={() => setFilter(category)}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                      filter === category
                        ? 'border-[#22d3ee]/20 bg-[#22d3ee]/10 text-[#22d3ee]'
                        : 'border-transparent text-white/40 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {label}
                    <span className="text-white/50">
                      ({unreadByCategory[category] || 0})
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3">
              {loading && (
                <div className="flex flex-col gap-3">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-12 w-full rounded-lg border border-white/[0.04] bg-white/5 animate-pulse"
                    />
                  ))}
                </div>
              )}
              {!loading && filtered.length === 0 && (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Bell size={34} className="mb-3 text-white/10" />
                  <h3 className="font-semibold text-white">No notifications</h3>
                  <p className="mt-1 text-xs text-white/40">
                    You&rsquo;re all caught up &mdash; grab a coffee.
                  </p>
                </div>
              )}
              {!loading && filtered.length > 0 && (
                <ul role="list" className="divide-y divide-white/[0.03]">
                  {filtered.map((n) => {
                    const unread = !n.read_at;
                    const tint = CATEGORY_TINT[n.category] || 'border-gray-500/30 bg-gray-500/10 text-gray-300';
                    const label = CATEGORY_LABELS[n.category] || n.category;
                    const dot = PRIORITY_DOT[n.priority];
                    return (
                      <li key={n.id} className="group">
                        <button
                          onClick={() => handleOpen(n)}
                          className={`flex w-full items-start gap-3 p-3 rounded-lg border border-transparent transition-colors ${
                            unread
                              ? 'border-l-2 border-l-[#22d3ee] bg-white/[0.02] hover:border-white/10 hover:bg-white/5'
                              : 'hover:border-white/10 hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[9px] font-bold uppercase tracking-tighter ${tint}`}
                            >
                              {label}
                            </span>
                            {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex justify-between items-baseline gap-2">
                              <h3
                                className={`text-sm font-semibold leading-tight truncate ${unread ? 'text-white' : 'text-white/60'}`}
                              >
                                {n.title}
                              </h3>
                              <time className="text-[10px] text-white/40">
                                {relativeTime(n.created_at)}
                              </time>
                            </div>
                            <p className="mt-0.5 text-[12px] leading-snug text-white/50 line-clamp-2">
                              {n.summary}
                            </p>
                          </div>
                        </button>
                        <div className="px-3 pb-2 flex justify-end gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleRead(n);
                            }}
                            className="px-2 py-1 rounded-md border border-white/10 bg-white/5 text-[11px] font-medium text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                          >
                            {unread ? 'Mark read' : 'Mark unread'}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              void archive(n.id).catch((err) => setError(String(err?.message || err)));
                              broadcast('archive', { id: n.id });
                            }}
                            className="px-2 py-1 rounded-md border border-white/10 bg-white/5 text-[11px] font-medium text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                            title="Archive"
                          >
                            <ArchiveIcon size={14} className="shrink-0" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              void deleteNotification(n.id).catch((err) =>
                                setError(String(err?.message || err))
                              );
                              broadcast('delete', { id: n.id });
                            }}
                            className="px-2 py-1 rounded-md border border-white/10 bg-white/5 text-[11px] font-medium text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                            title="Delete"
                          >
                            <X size={14} className="shrink-0" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
