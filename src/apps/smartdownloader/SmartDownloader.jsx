'use client';

// Smartvid Downloader tab. By default it hosts the vendored upstream Smartvid Downloader web app (apps/smartvid) in an iframe,
// themed with this app's cyan palette; access is enforced server-side by app/vidbee/[[...path]]/route.ts (Clerk auth +
// SMARTVID_ALLOWED_USERS). Light / Dark / System is switched inside Smartvid Downloader itself.
// When MEDIA_DOWNLOADER=opengrab is set on the server, the OpenGrab downloader panel (MediaDownloader) is shown instead.
import { useEffect, useState } from 'react';
import MediaDownloader from './MediaDownloader.jsx';
import { mediaDownload } from './mediaDownloadClient.js';

export default function SmartDownloader() {
  // null = still checking, so the iframe is not loaded (and then replaced) while the answer is pending
  const [openGrab, setOpenGrab] = useState(null);
  useEffect(() => {
    let live = true;
    mediaDownload.isEnabled().then((on) => { if (live) setOpenGrab(on); });
    return () => { live = false; };
  }, []);

  if (openGrab === null) return <div style={{ width: '100%', height: '100%' }} aria-busy="true" />;
  if (openGrab) return <MediaDownloader />;
  return (
    <iframe
      title="Smartvid Downloader"
      src="/vidbee?brand=higgs"
      allow="clipboard-write; fullscreen"
      style={{ width: '100%', height: '100%', minHeight: 0, border: 0, display: 'block' }}
    />
  );
}
