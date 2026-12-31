"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { PromptPopover, promptControlClassName } from "./prompt/PromptComposer.jsx";
import { useLandingPagePicker } from "../../../../src/apps/video-pages/LandingPagePicker";
import { listAssets, deleteAsset, onLibraryChanged } from "../lib/assetStore.js";
import { PublishStep, SocialPublishContext } from "../../../../components/SocialPublishProvider";

const KIND_LABELS = { image: "Images", video: "Videos", audio: "Audio" };

function AssetThumb({ asset }) {
  if (asset.kind === "video") {
    return <video src={asset.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />;
  }
  if (asset.kind === "audio") {
    return (
      <div className="w-full h-full flex items-center justify-center text-[#22d3ee] text-lg" aria-hidden="true">
        ♪
      </div>
    );
  }
  return <img src={asset.url} alt={asset.name || ""} className="w-full h-full object-cover" loading="lazy" />;
}

async function downloadImage(url, filename) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank");
  }
}

async function copyImage(url) {
  if (!window.isSecureContext || !navigator.clipboard?.write || typeof window.ClipboardItem === "undefined") {
    throw new Error("Image clipboard access requires HTTPS or localhost.");
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image request failed with status ${response.status}.`);
  const blob = await response.blob();
  await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
}

/**
 * "Library" button for any studio that takes images, video or audio: opens the user's saved uploads and
 * generated results (shared by every studio, kept server-side) and hands the chosen one back.
 *
 * Props: `kinds` which media types to offer (tabs when more than one); `onSelect(asset)` with
 * `{ id, kind, url, name, source }`; `label` button text.
 */
export default function AssetLibraryButton({ kinds = ["image"], onSelect, label = "Library", className = "" }) {
  // PublishStep needs the shell's SocialPublishProvider; outside it (embedded studios, tests) the Library works without that button.
  const canPublish = useContext(SocialPublishContext) != null;
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(kinds[0]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef(null);
  const { open: openVideoPage } = useLandingPagePicker();

  const latestRequest = useRef(0);

  // The studio can change which media types it takes (Lip Sync image <-> video mode): follow it.
  const kindsKey = kinds.join(",");
  useEffect(() => {
    if (!kinds.includes(kind)) setKind(kinds[0]);
  }, [kindsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setAssets([]); // never show the previous tab's items under the new tab
    const next = await listAssets({ kind });
    if (request !== latestRequest.current) return; // a newer tab/request replaced this one
    setAssets(next);
    setLoading(false);
  }, [kind]);

  useEffect(() => {
    if (!open) return undefined;
    refresh();
    return onLibraryChanged(refresh);
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [open]);

  const remove = async (e, asset) => {
    e.stopPropagation();
    if (await deleteAsset(asset.id)) setAssets((prev) => prev.filter((a) => a.id !== asset.id));
  };

  const addToVideoPage = (e, asset) => {
    e.stopPropagation();
    openVideoPage({ video: { url: asset.url, kind: asset.kind, name: asset.name || undefined, studio: asset.source || undefined } });
    setOpen(false);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        title="Your saved uploads and generations"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className={promptControlClassName({ className: `border-[#22d3ee]/30 ${className}` })}
      >
        <span className="text-xs font-semibold text-[#22d3ee]/80">{label}</span>
      </button>

      {open && (
        <PromptPopover className="w-96 max-w-[calc(100vw-2rem)] p-3 flex flex-col gap-2.5 z-50" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-xs font-bold text-white">Your library</span>
            {kinds.length > 1 && (
              <div className="flex items-center gap-1" role="tablist">
                {kinds.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={k === kind}
                    onClick={() => setKind(k)}
                    className={`px-2 py-1 rounded-full text-[11px] font-bold border ${
                      k === kind ? "border-[#22d3ee]/60 text-[#22d3ee] bg-[#22d3ee]/10" : "border-white/10 text-white/60 hover:text-white"
                    }`}
                  >
                    {KIND_LABELS[k] || k}
                  </button>
                ))}
              </div>
            )}
          </div>

          {loading && assets.length === 0 ? (
            <div className="py-6 text-center text-xs text-white/50">Loading…</div>
          ) : assets.length === 0 ? (
            <div className="py-6 text-center text-xs text-white/50">
              Nothing saved yet. Files you upload and things you generate show up here.
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2 max-h-60 overflow-y-auto custom-scrollbar p-0.5">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  title={asset.name || asset.kind}
                  className="relative group/asset aspect-square rounded-xl overflow-hidden border border-white/10 bg-black/50 cursor-pointer hover:border-[#22d3ee]/60"
                >
                  <button
                    type="button"
                    className="absolute inset-0 w-full h-full"
                    aria-label={`Use ${asset.name || asset.kind}`}
                    onClick={() => {
                      if (!kinds.includes(asset.kind)) return;
                      onSelect?.(asset);
                      setOpen(false);
                    }}
                  >
                    <AssetThumb asset={asset} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${asset.name || asset.kind} from the library`}
                    onClick={(e) => remove(e, asset)}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 hover:bg-red-500 text-white text-[10px] leading-none flex items-center justify-center border border-white/20"
                  >
                    ×
                  </button>
                  <div className="absolute bottom-0.5 left-0.5 right-0.5 flex flex-col gap-1">
                    {(asset.kind === "image" || asset.kind === "video") && (
                      <button
                        type="button"
                        aria-label={`Copy ${asset.kind}`}
                        title="Copy image"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyImage(asset.url).catch(() => {});
                        }}
                        className="w-5 h-5 rounded-full bg-black/70 hover:bg-[#22d3ee] hover:text-black text-white text-[10px] leading-none flex items-center justify-center border border-white/20 self-start ml-0.5"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="9" y="9" width="11" height="11" rx="2" />
                          <path d="M15 9V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7a2 2 0 002 2h3" />
                        </svg>
                      </button>
                    )}
                    {(asset.kind === "image" || asset.kind === "video") && (
                      <button
                        type="button"
                        aria-label={`Download ${asset.name || asset.kind}`}
                        title="Download"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadImage(asset.url, asset.name || `${asset.kind}.bin`);
                        }}
                        className="w-5 h-5 rounded-full bg-black/70 hover:bg-[#22d3ee] hover:text-black text-white text-[10px] leading-none flex items-center justify-center border border-white/20 self-start ml-0.5"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                          <path d="M7 10l5 5 5-5M12 15V3" />
                        </svg>
                      </button>
                    )}
                    {(asset.kind === "image" || asset.kind === "video") && /^https:\/\//i.test(asset.url || "") && (
                      <button
                        type="button"
                        aria-label={`Add ${asset.name || asset.kind} to a Video Page`}
                        title="Add to Video Page"
                        onClick={(e) => addToVideoPage(e, asset)}
                        className="w-full py-0.5 rounded-md bg-black/70 hover:bg-[#22d3ee] hover:text-black text-white text-[9px] font-bold leading-tight border border-white/20"
                      >
                        Add to Video Page
                      </button>
                    )}
                    {canPublish && (asset.kind === "image" || asset.kind === "video") && (
                      <PublishStep
                        mediaUrl={asset.url}
                        mediaType={asset.kind}
                        title={asset.name || undefined}
                        className="w-full py-1.5 rounded-md bg-black/70 hover:bg-[#22d3ee] hover:text-black text-white text-[9px] font-bold leading-tight border border-white/20 flex items-center justify-center gap-1"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </PromptPopover>
      )}
    </div>
  );
}
