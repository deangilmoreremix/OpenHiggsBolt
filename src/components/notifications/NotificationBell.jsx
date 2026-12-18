'use client';
import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useNotification } from '@/components/NotificationProvider';
import NotificationCenter from './NotificationCenter';

export default function NotificationBell() {
  let context;
  try {
    context = useNotification();
  } catch {
    return null;
  }
  const { unreadCount } = context;
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex items-center gap-2 px-2 md:px-3 py-1.5 rounded-md border border-white/10 bg-white/5 text-white/80 hover:text-white hover:bg-white/10 hover:border-white/20 transition-colors"
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell size={16} className="text-white/70 shrink-0" />
        {unreadCount > 0 && (
          <span
            className="absolute top-[-2px] right-[-2px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#030303] bg-red-500 text-[10px] font-bold text-white shadow-sm"
            aria-label={`${unreadCount} unread notifications`}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {open && <NotificationCenter onClose={() => setOpen(false)} />}
    </div>
  );
}
