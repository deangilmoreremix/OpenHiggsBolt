'use client';

// Muapi Studio tab: a muapi.ai/studio-style studio (Image, Video, Audio, Avatar, 3D, Tools, Text, More) that can
// generate with any model in the MuAPI catalog. The component is the prebuilt package in packages/muapi-studio,
// imported by relative path so the frozen pnpm lockfile is untouched.
//
// Auth and network: the signed-in user's OWN MuAPI key is sent to this app's /api/v1 proxy
// (app/api/v1/[...slug]/route.ts), which applies the SMARTVIDEO_GO entitlement exactly as for every other studio.
// With no key the studio shows "Connect your MuAPI key" and the button opens the app's own key modal.
//
// Two things that proxy does not provide are switched off here instead of failing at runtime:
//   - the media library (/app/media-library is not under /api/v1);
//   - deleting generated files (the proxy only allows DELETE for social accounts).
// Everything else the studio uses (model catalog and schemas, cost estimates, submit, polling, history, balance and
// uploads) is forwarded by the proxy.

import { useEffect, useState } from 'react';
import { VideoPageStep, isHostedUrl } from '@/components/VideoPageStep';
import { MuapiStudio } from '../../../packages/muapi-studio/index.js';
import '../../../packages/muapi-studio/style.css';

// The studio is a prebuilt bundle with no hook for "a result finished", so its own saved history is read here (it keeps
// every run in localStorage under this prefix) and the newest finished pictures and videos get an "Add to Video Page" button.
const HISTORY_KEY = 'muapi-studio:history:v1';
const kindOf = (url) => (/\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(url) ? 'image' : /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url) ? 'video' : null);

export function readRecentResults(storage = globalThis.localStorage, limit = 8) {
  const found = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || (key !== HISTORY_KEY && !key.startsWith(`${HISTORY_KEY}:`))) continue;
      for (const item of JSON.parse(storage.getItem(key) || '[]')) {
        if (item?.status !== 'completed' || !Array.isArray(item.outputs)) continue;
        for (const url of item.outputs) {
          const kind = typeof url === 'string' && isHostedUrl(url) ? kindOf(url) : null;
          if (kind) found.push({ id: `${item.id}:${url}`, url, kind, title: (item.prompt || '').slice(0, 80) || 'Generated', at: item.createdAt || 0 });
        }
      }
    }
  } catch { /* unreadable history: show nothing */ }
  return found.sort((a, b) => b.at - a.at).slice(0, limit);
}

const FEATURES = { library: false, deleteMedia: false };

function RecentResults() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const refresh = () => setItems((prev) => {
      const next = readRecentResults();
      return prev.length === next.length && prev.every((p, i) => p.id === next[i].id) ? prev : next;
    });
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, []);
  if (!items.length) return null;
  return (
    <div data-testid="muapi-recent-results" className="flex items-center gap-2 overflow-x-auto border-t border-white/10 bg-black/40 px-3 py-2">
      <span className="flex-shrink-0 text-[11px] font-bold uppercase tracking-wide text-white/40">Recent results</span>
      {items.map((it) => (
        <div key={it.id} className="flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-1 pr-1.5">
          {it.kind === 'image'
            ? <img src={it.url} alt="" className="h-9 w-9 rounded object-cover" />
            : <video src={it.url} className="h-9 w-9 rounded object-cover" muted preload="metadata" />}
          <VideoPageStep mediaUrl={it.url} mediaType={it.kind} title={it.title} studio="muapi-studio"
            className="flex items-center gap-1.5 rounded-md border border-white/10 px-2 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export default function MuapiStudioPanel({ apiKey, onRequestApiKey }) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className="min-h-0 flex-1">
      <MuapiStudio
        apiBase=""
        apiKey={apiKey || ''}
        onRequestApiKey={onRequestApiKey}
        theme="cyan"
        layout="tabs"
        showHeader={false}
        features={FEATURES}
      />
      </div>
      <RecentResults />
    </div>
  );
}
