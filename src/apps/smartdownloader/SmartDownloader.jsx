'use client';

// Smartvid Downloader tab. By default it hosts the vendored upstream Smartvid Downloader web app (apps/smartvid) in an iframe,
// themed with this app's cyan palette; access is enforced server-side by app/vidbee/[[...path]]/route.ts (Clerk auth +
// SMARTVID_ALLOWED_USERS). Light / Dark / System is switched inside Smartvid Downloader itself.
// When MEDIA_DOWNLOADER=opengrab is set on the server, the OpenGrab downloader panel (MediaDownloader) is shown instead.
import { useEffect, useRef, useState } from 'react';
import { useDownloadActions } from './useDownloadActions.jsx';
import MediaDownloader from './MediaDownloader.jsx';
import { mediaDownload } from './mediaDownloadClient.js';

// The embedded downloader hands us a file on this same site; the Library gives it a lasting link.
async function copyToLibrary(fileUrl, name) {
  const target = new URL(fileUrl, window.location.origin);
  if (target.origin !== window.location.origin || !target.pathname.startsWith('/vidbee/')) throw new Error('unexpected link');
  const res = await fetch(target, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('download failed');
  const blob = await res.blob();
  const { saveUploadedFile } = await import('studio/src/lib/assetStore.js');
  const asset = await saveUploadedFile(new File([blob], name || 'download.mp4', { type: blob.type.startsWith('video/') ? blob.type : 'video/mp4' }));
  if (!asset) throw new Error('library');
  return asset.url;
}

export default function SmartDownloader() {
  const frame = useRef(null);
  const actions = useDownloadActions();
  const { run } = actions;
  // The embedded downloader's Watch / Personalize / Video page buttons post a message to this window.
  useEffect(() => {
    const onMessage = (e) => {
      const { type, action, url, name } = e.data || {};
      if (type !== 'smartvid:download-action' || e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      run(action, name, () => copyToLibrary(url, name));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [run]);
  // null = still checking, so the iframe is not loaded (and then replaced) while the answer is pending
  const [openGrab, setOpenGrab] = useState(null);
  useEffect(() => {
    let live = true;
    mediaDownload.isEnabled().then((on) => { if (live) setOpenGrab(on); });
    return () => { live = false; };
  }, []);

  if (openGrab === null) return <div style={{ width: '100%', height: '100%' }} aria-busy="true" />;
  if (openGrab) return <><MediaDownloader onAction={actions.run} />{actions.view}</>;
  return (
    <>
      <iframe
        ref={frame}
        title="Smartvid Downloader"
        src="/vidbee?brand=higgs"
        allow="clipboard-write; fullscreen"
        style={{ width: '100%', height: '100%', minHeight: 0, border: 0, display: 'block' }}
      />
      {actions.view}
    </>
  );
}
