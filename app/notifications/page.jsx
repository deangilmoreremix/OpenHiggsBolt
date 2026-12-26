'use client';
import NotificationCenter from '@/components/notifications/NotificationCenter';

export default function NotificationsPage() {
  return (
    <main className="min-h-screen flex flex-col bg-[#030303] text-white">
      <div className="flex-1 px-4 sm:px-6 lg:px-8 py-8">
        <NotificationCenter />
      </div>
    </main>
  );
}
