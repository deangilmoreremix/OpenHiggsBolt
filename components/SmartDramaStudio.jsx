'use client';

import { useEffect, useRef } from 'react';

// AI Micro Drama tab: SmartDrama (apps/smartdrama, built from AID Studio), exported to public/smartdrama-app by
// `pnpm run build:smartdrama` and framed from the same origin, so it signs in with this app's Clerk session.
export default function SmartDramaStudio({ onRequestApiKey }) {
  const frame = useRef(null);
  // The frame has no key screen of its own: it asks for this app's API keys window.
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'smartvid:open-api-keys') onRequestApiKey?.();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onRequestApiKey]);
  return (
    <iframe
      ref={frame}
      title="AI Micro Drama"
      src="/smartdrama-app/"
      allow="clipboard-read; clipboard-write; fullscreen; microphone; camera; autoplay"
      className="absolute inset-0 h-full w-full border-0 bg-[#030303]"
    />
  );
}
