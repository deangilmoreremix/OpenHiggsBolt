'use client';

// GO-Viral's viewer. Pictures get the image stage (view and editing tools, full screen); videos get the shared video
// viewer, laid out like the Library's. Details and actions sit on the right (stacked on phones).
//
// Stacking: z-[45], like the Library viewer, under the studio picker, publish, Video Pages, Personalize and the AI editor.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MediaViewerEmbed } from '../modals/MediaViewerEmbed';
import { useSocialPublish } from '@/components/SocialPublishProvider';
import { VideoPageStep } from '@/components/VideoPageStep';
import CaptionStudioAction from '@/components/CaptionStudioAction';
import { useDemoPersonalize } from '@/shared/personalization';
import { buildViralPersonalizeSource } from '@/shared/personalization/demoSources';
import ImageEditorModal from '@/shared/personalization/image-editor/ImageEditorModal';
import { loadImageBlob } from '@/shared/personalization/backgroundRemoval/loadImageBlob';
import { saveUploadedFile } from '../../../packages/studio/src/lib/assetStore';
import { EDIT_GROUPS, openInEditor } from '../../../packages/studio/src/editHandoff';
import { createImageStage } from './imageStage.js';
import { attachImageEdits } from './imageEdits.js';
import FirstFrame from './FirstFrame';
import { holdReferrer } from './videoReferrer';

const ACTION = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/5 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10';
const PRIMARY = `${ACTION} !border-[#22d3ee]/50 !text-[#22d3ee]`;
const HEADING = 'mt-5 mb-2 text-[11px] font-bold uppercase tracking-widest text-white/40';
const NOT_SAVED = 'This picture could not be saved to your account. Sign in and try again.';

// The feed labels some videos as pictures: the same item, as the video its file is.
const asVideo = (item, url) => ({
  ...item, type: 'video', sourceType: 'video', url, fallbacks: [], poster: '',
  record: { ...item.record, mediaType: 'video', media: [{ type: 'video', role: 'result', previewUrl: url, sourceUrl: url }] },
});

// Every address an item has, once each.
const addresses = (item) => [...new Set([item.url, ...(item.fallbacks || [])].filter(Boolean))];

// Tries each address as a video, in turn, and reports the first that is one. Returns the way to give up.
function probeVideo(addressList, found) {
  let stopped = false;
  let stopCurrent = () => {};
  const attempt = ([address, ...rest]) => {
    if (stopped || !address) return;
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'metadata';
    const release = holdReferrer(address);
    stopCurrent = () => { release(); video.removeAttribute('src'); };
    video.addEventListener('loadedmetadata', () => { release(); if (!stopped) found(address); }, { once: true });
    video.addEventListener('error', () => { release(); attempt(rest); }, { once: true });
    video.src = address;
  };
  attempt(addressList);
  return () => { stopped = true; stopCurrent(); };
}

export default function ViralViewer(props) {
  const [found, setFound] = useState({});
  const url = found[props.item.id];
  return <Viewer {...props} item={url ? asVideo(props.item, url) : props.item} onFoundVideo={(id, address) => setFound((f) => ({ ...f, [id]: address }))} />;
}

// A related picture from any of its addresses, else the first frame of the video it turns out to be; else the entry goes.
function Related({ other, onSelect }) {
  const list = other.type === 'video' ? [other.poster] : addresses(other);
  // Steps through the addresses as pictures, then again as videos.
  const [step, setStep] = useState(0);
  const asVideoFrame = step >= list.length;
  if (other.type === 'video' ? step > 0 && other.poster : step >= list.length * 2) return null;
  const src = list[step % list.length];
  const next = () => setStep((n) => n + 1);
  return (
    <li className="shrink-0">
      <button type="button" onClick={() => onSelect(other)} aria-label={`Open ${other.title}`} className="block h-20 w-24 overflow-hidden rounded-md border border-white/10 bg-black hover:border-white/40">
        {asVideoFrame && other.type !== 'video'
          ? <FirstFrame key={src} url={src} onError={next} className="h-full w-full object-cover" />
          : <img src={src} alt="" loading="lazy" onError={other.type === 'video' ? undefined : next} className="h-full w-full object-cover" />}
      </button>
    </li>
  );
}

function Viewer({ item, items = /** @type {any[]} */ ([]), onSelect, onClose, onCreateStyle, covered = false, onFoundVideo }) {
  const dialog = useRef(null);
  const host = useRef(null);
  const stage = useRef(null);
  const edits = useRef(null);
  const wasFull = useRef(false);
  const uploads = useRef(new Map());
  const [url, setUrl] = useState(item.url);
  const [editor, setEditor] = useState(null);
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(false);
  const { openPublish } = useSocialPublish();
  const { openPersonalize } = useDemoPersonalize();

  const image = item.type === 'image';
  // video.twimg.com refuses (403) a request that names another site. While such a video is open, send no address.
  const hideAddress = !image && /^https:\/\/video\.twimg\.com\//.test(item.url);
  useLayoutEffect(() => (hideAddress ? holdReferrer(item.url) : undefined), [hideAddress, item.url]);
  const index = items.findIndex((i) => i.id === item.id);
  const edited = url !== item.url && url.startsWith('data:');
  const step = (by) => {
    if (items.length < 2 || index < 0) return;
    wasFull.current = !!stage.current?.isFullscreen();
    onSelect(items[(index + by + items.length) % items.length]);
  };

  const stepRef = useRef(step);
  stepRef.current = step;

  // The stage is rebuilt per picture, so an edit still running on the last one cannot land on this one.
  useEffect(() => {
    setUrl(item.url);
    setStatus('');
    setEditor(null);
    if (!image || !host.current) return undefined;
    const s = createImageStage({ url: item.url, alt: item.title });
    const e = attachImageEdits(s, {
      toast: setStatus,
      // The editor is drawn under the full-screen stage, so full screen ends first.
      deps: { openAiEditor: async ({ url: from, onApply }) => { s.exitFullscreen(); setEditor({ url: from, onApply }); return () => setEditor(null); } },
    });
    const others = (item.fallbacks || []).filter((u) => u !== item.url);
    let live = true;
    let stopProbe = () => {};
    const onError = () => {
      const next = others.shift();
      if (next) s.setUrl(next);
      // No address shows as a picture: it may be a video.
      else stopProbe = probeVideo(addresses(item).filter((u) => /^https?:/i.test(u)), (address) => { if (live) onFoundVideo(item.id, address); });
    };
    const onChange = () => setUrl(s.getUrl());
    s.img.addEventListener('error', onError);
    s.el.addEventListener('ims:change', onChange);
    if (items.length > 1) s.addSteps((by) => stepRef.current(by));
    host.current.appendChild(s.el);
    stage.current = s;
    edits.current = e;
    if (wasFull.current) s.enterFullscreen();
    wasFull.current = false;
    return () => {
      live = false; stopProbe();
      s.img.removeEventListener('error', onError);
      s.el.removeEventListener('ims:change', onChange);
      e.destroy();
      s.destroy();
      s.el.remove();
      stage.current = null;
    };
  }, [item.id, item.url, image]);

  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      const at = document.activeElement;
      const ours = !at || at === document.body || dialog.current?.contains(at);
      // A window opened from here (editor, studio picker, publish) owns the keyboard.
      if (editor || covered || !ours || e.defaultPrevented) return;
      if (e.key === 'Tab') {
        const controls = [...dialog.current.querySelectorAll('button:not([disabled]), a[href], input, video[controls]')].filter((c) => !c.closest('[hidden]'));
        const first = controls[0];
        const last = controls[controls.length - 1];
        const edge = e.shiftKey ? first : last;
        if (at === edge || !dialog.current.contains(at) || at === dialog.current) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (stage.current?.isFullscreen()) stage.current.exitFullscreen();
        else onClose();
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && image && at?.tagName !== 'INPUT') {
        e.preventDefault();
        step(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Edited pictures exist only on this device; anything that needs a web address saves them first, on demand.
  const webUrl = async () => {
    if (!edited) return url;
    if (!uploads.current.has(url)) {
      const blob = await loadImageBlob(url);
      const saved = await saveUploadedFile(new File([blob], `edited-picture.${blob.type === 'image/jpeg' ? 'jpg' : 'png'}`, { type: blob.type }));
      if (!saved?.url) throw new Error(NOT_SAVED);
      uploads.current.set(url, saved.url);
    }
    return uploads.current.get(url);
  };
  // An upload can outlive the picture: a late one must not open anything for what is no longer on screen.
  const latest = useRef(url);
  latest.current = url;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const shownUrl = async () => {
    const from = url;
    const web = await webUrl();
    return alive.current && latest.current === from ? web : null;
  };
  // What leaves the viewer: the item as picked, or with its edited picture in place of the original.
  const shownItem = async () => {
    if (!edited) return item;
    const web = await shownUrl();
    if (!web) return null;
    return { ...item, url: web, record: { ...item.record, mediaType: 'image', media: [{ type: 'image', role: 'result', previewUrl: web, sourceUrl: web }] } };
  };
  // A message belongs to the picture it was about: one that finishes late says nothing on the next.
  const onScreen = useRef(item.id);
  onScreen.current = item.id;
  const say = (message) => { if (alive.current && onScreen.current === item.id) setStatus(message); };
  const run = (work) => async () => {
    say('');
    try { await work(); } catch (err) { say(err?.message || 'That did not work. Please try again.'); }
  };
  const createStyle = run(async () => { const shown = await shownItem(); if (shown) onCreateStyle(shown); });
  const copy = (text, done) => run(async () => { await navigator.clipboard.writeText(await text()); say(done); });
  // A browser ignores "download" on another site's file, so read it and save it here.
  const saveVideo = async (event) => {
    event.preventDefault();
    say('Downloading…');
    try {
      const res = await fetch(item.url, { referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error();
      const href = URL.createObjectURL(await res.blob());
      Object.assign(document.createElement('a'), { href, download: `go-viral-${item.id}.mp4` }).click();
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
      say('');
    } catch {
      say('The video could not be downloaded. Open it from Source instead.');
    }
  };

  const download = run(async () => {
    const blob = await loadImageBlob(url);
    const href = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href, download: `go-viral-${item.id}.${(blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  const save = run(async () => {
    const blob = await loadImageBlob(url);
    const saved = await saveUploadedFile(new File([blob], `go-viral-${item.id}.${blob.type === 'image/jpeg' ? 'jpg' : 'png'}`, { type: blob.type }));
    if (!saved) throw new Error(NOT_SAVED);
    say('Saved to your Assets.');
  });
  const regenerate = () => {
    if (!image) openInEditor('video', { url: item.url, regenerate: true, prompt: item.prompt });
    else createStyle();
  };

  const related = items.filter((i) => i.id !== item.id && i.tags?.some((t) => item.tags?.includes(t))).slice(0, 4);
  const kind = image ? 'image' : 'video';

  const view = (
    <div
      className="fixed inset-0 z-[45] flex items-center justify-center bg-black/90 p-2 md:p-6 [&:has(.ims.is-fullscreen)]:z-[10050]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={image ? 'Image viewer' : 'Video viewer'}
        tabIndex={-1}
        className="relative grid w-full max-w-6xl max-h-full overflow-y-auto rounded-2xl border border-white/10 bg-[#0e0e10] text-white outline-none md:grid-cols-[minmax(0,1fr)_360px] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden"
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 h-9 w-9 rounded-full border border-white/10 bg-black/70 text-white/80 hover:text-white">✕</button>

        <div className="relative min-w-0 p-3 pt-14 md:min-h-0 md:overflow-y-auto md:pt-3">
          {image
            ? <div ref={host} className="h-[60vh] md:h-[82vh]" />
            : <MediaViewerEmbed key={item.url} src={item.url} type="video" autoplay loop maxHeight="62vh" poster={item.poster || undefined} ariaLabel={item.title} />}
          {items.length > 1 && index >= 0 && (
            <div className="mt-2 flex items-center justify-center gap-3 text-xs text-white/50">
              <button type="button" onClick={() => step(-1)} aria-label="Previous" className={ACTION}>‹</button>
              <span>{index + 1} / {items.length}</span>
              <button type="button" onClick={() => step(1)} aria-label="Next" className={ACTION}>›</button>
            </div>
          )}
        </div>

        <aside className="min-w-0 border-t border-white/10 p-4 md:max-h-[88vh] md:overflow-y-auto md:border-l md:border-t-0">
          <h2 className="line-clamp-2 pr-10 text-lg font-bold">{item.title}</h2>
          <p className="mt-1 text-xs text-white/50">{[item.model, item.author, ...(item.tags || []).slice(0, 3)].filter(Boolean).join(' · ')}</p>

          <h3 className={HEADING}>Prompt</h3>
          <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-white/70">{item.prompt}</p>
          <button type="button" onClick={copy(async () => item.prompt, 'Prompt copied')} className={`${ACTION} mt-2`}>Copy prompt</button>

          <h3 className={HEADING}>Actions</h3>
          <div className="flex flex-wrap gap-2">
            {image
              ? <button type="button" onClick={download} className={PRIMARY}>Download image</button>
              : <a href={item.url} download target="_blank" rel="noopener noreferrer" onClick={hideAddress ? saveVideo : undefined} className={PRIMARY}>Download MP4</a>}
            <button type="button" onClick={copy(webUrl, 'Link copied')} className={ACTION}>Get link</button>
            <button type="button" onClick={run(async () => { const web = await shownUrl(); if (web) openPublish({ mediaUrl: web, mediaType: kind, title: item.title.slice(0, 50) }); })} className={ACTION}>Publish to Social</button>
            <button type="button" onClick={(e) => {
              const trigger = e.currentTarget;
              const open = (shown) => openPersonalize({ source: buildViralPersonalizeSource(shown.record), trigger });
              if (!edited) open(item);
              else run(async () => { const shown = await shownItem(); if (shown) open(shown); })();
            }} className={ACTION}>Personalize</button>
            <VideoPageStep mediaUrl={url} resolveUrl={edited ? shownUrl : undefined} mediaType={kind} title={item.title} studio="go-ai-viral" label={image ? 'Video Pages' : 'Create landing page'} className={ACTION} />
            <button type="button" onClick={createStyle} className={ACTION}>Create This Style</button>
            {!image && <CaptionStudioAction videoUrl={item.url} className={ACTION}>💬 Add AI Captions</CaptionStudioAction>}
            {item.prompt && <button type="button" onClick={regenerate} className={ACTION}>Regenerate</button>}
            {image && <button type="button" onClick={save} className={ACTION}>Save to Assets</button>}
            {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className={ACTION}>Source ↗</a>}
            {!image && <button type="button" onClick={() => setEditing((o) => !o)} aria-expanded={editing} className={PRIMARY}>Edit video {editing ? '▴' : '▾'}</button>}
          </div>
          {!image && editing && (
            <div className="mt-2 rounded-lg bg-white/5 p-3">
              {EDIT_GROUPS.map((group) => (
                <div key={group.title} className="mb-2 last:mb-0">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-white/40">{group.title}</p>
                  <div className="flex flex-wrap gap-2">
                    {group.editors.map((ed) => <button key={ed.id} type="button" onClick={() => openInEditor(ed.id, item)} className={ACTION}>{ed.label}</button>)}
                  </div>
                </div>
              ))}
            </div>
          )}
          <p role="status" className="mt-2 text-xs text-amber-300">{status}</p>

          {related.length > 0 && (
            <>
              <h3 className={HEADING}>More like this</h3>
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {related.map((other) => <Related key={other.id} other={other} onSelect={onSelect} />)}
              </ul>
            </>
          )}
        </aside>
      </div>
      {editor && (
        <ImageEditorModal
          open
          asset={{ id: 'viewer-image', name: item.title, imageUrl: editor.url, originalImageUrl: editor.url, source: 'current-job' }}
          onClose={() => setEditor(null)}
          onApply={(result) => { editor.onApply(result); setEditor(null); }}
        />
      )}
    </div>
  );
  return typeof document === 'undefined' ? null : createPortal(view, document.body);
}
