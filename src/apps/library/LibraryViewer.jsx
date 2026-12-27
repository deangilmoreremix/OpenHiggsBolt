'use client';

// The viewer for a video in the Library: the shared media viewer on the left; its prompt, details, actions and the
// person's other videos on the right (stacked on phones).
//
// Stacking: z-[45] keeps it under the publish modal (z-50), the Video Pages picker (z-[200]), Personalize (z-[250])
// and Free Captions, which all open on top of it.
import { useEffect, useRef, useState } from 'react';
import { MediaViewerEmbed } from '../../components/modals/MediaViewerEmbed';
import { PublishStep } from '@/components/SocialPublishProvider';
import { VideoPageStep } from '@/components/VideoPageStep';
import CaptionStudioAction from '@/components/CaptionStudioAction';
import PersonalizeVideoAction from '@/components/PersonalizeVideoAction';
import { latestCreationToPersonalizeOptions } from '@/shared/personalization/latestCreation';

import { EDIT_GROUPS, stageEditVideo } from '../../../packages/studio/src/editHandoff';

const ACTION = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 bg-white/5 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10';
const HEADING = 'mt-5 mb-2 text-[11px] font-bold uppercase tracking-widest text-white/40';

const madeOn = (item) => {
  const d = new Date(item.created_at || item.timestamp || '');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

export default function LibraryViewer({ item, others = [], onSelect, onClose, onSave, onRemove }) {
  const dialog = useRef(null);
  const [copied, setCopied] = useState('');
  const [editing, setEditing] = useState(false);

  // Focus moves into the viewer and goes back to the tile it came from.
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.focus();
    return () => opener?.focus?.();
  }, []);

  // Escape closes the viewer, but not while another window opened from it has the focus.
  useEffect(() => {
    const onKey = (e) => {
      // Tab stays inside the viewer; windows opened from it manage their own focus.
      if (e.key === 'Tab' && dialog.current?.contains(document.activeElement)) {
        const stops = [...dialog.current.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, video[controls], [tabindex]:not([tabindex="-1"])')];
        const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (document.activeElement === edge || (e.shiftKey && document.activeElement === dialog.current)) {
          e.preventDefault();
          (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
        }
        return;
      }
      const at = document.activeElement;
      const ours = !at || at === document.body || dialog.current?.contains(at);
      if (e.key === 'Escape' && !e.defaultPrevented && ours) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => setCopied(''), [item.url]);

  // Video Studio reads this hand-off and fills in the prompt. Nothing is generated until the person presses Generate.
  const regenerate = () => {
    const aspectRatio = item.parameters?.aspect_ratio || item.parameters?.aspectRatio || null;
    stageEditVideo('video', { url: item.url, regenerate: true, prompt: item.prompt, aspectRatio });
    window.location.assign('/studio/video');
  };

  const openEditor = (editor) => {
    stageEditVideo(editor, item);
    window.location.assign(`/studio/${editor}`);
  };

  const copy = async (what, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied('failed');
    }
  };

  const title = item.prompt || 'Untitled video';
  const hosted = /^https:\/\//i.test(item.url);
  const details = [item.model || item.studio, item.parameters?.aspect_ratio || item.parameters?.aspectRatio, madeOn(item)].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-[45] flex items-center justify-center bg-black/90 p-2 md:p-6"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Video viewer"
        tabIndex={-1}
        className="relative grid w-full max-w-6xl max-h-full overflow-y-auto rounded-2xl border border-white/10 bg-[#0e0e10] text-white outline-none md:grid-cols-[minmax(0,1fr)_360px] md:overflow-hidden"
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 h-9 w-9 rounded-full border border-white/10 bg-black/70 text-white/80 hover:text-white">✕</button>

        <div className="min-w-0 p-3 pt-14 md:pt-3 md:overflow-y-auto md:self-center">
          <MediaViewerEmbed key={item.url} src={item.url} type="video" autoplay loop maxHeight="62vh" poster={item.thumbnail_url || undefined} ariaLabel={title} />
        </div>

        <aside className="min-w-0 border-t border-white/10 p-4 md:max-h-[88vh] md:overflow-y-auto md:border-l md:border-t-0">
          <h2 className="line-clamp-2 pr-10 text-lg font-bold">{title}</h2>
          <p className="mt-1 text-xs text-white/50">{details.join(' · ')}</p>

          <h3 className={HEADING}>Prompt</h3>
          <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-white/70">{item.prompt || 'No prompt was saved with this video.'}</p>
          {item.prompt && <button type="button" onClick={() => copy('prompt', item.prompt)} className={`${ACTION} mt-2`}>{copied === 'prompt' ? 'Prompt copied' : 'Copy prompt'}</button>}

          <h3 className={HEADING}>Actions</h3>
          <div className="flex flex-wrap gap-2">
            <a href={item.url} download target="_blank" rel="noopener noreferrer" className={`${ACTION} !border-[#22d3ee]/50 !text-[#22d3ee]`}>Download MP4</a>
            {hosted && <button type="button" onClick={() => copy('link', item.url)} className={ACTION}>{copied === 'link' ? 'Link copied' : 'Get link'}</button>}
            <PublishStep mediaUrl={item.url} mediaType="video" title={item.prompt ? item.prompt.slice(0, 50) : undefined} label="Publish to Social" className={ACTION} />
            <VideoPageStep mediaUrl={item.url} mediaType="video" title={item.prompt} studio={item.studio || undefined} label="Create landing page" className={ACTION} />
            <CaptionStudioAction videoUrl={item.url} className={ACTION}>💬 Add AI Captions</CaptionStudioAction>
            {item.prompt && <button type="button" onClick={regenerate} title="Open Video Studio with this prompt" className={ACTION}>Regenerate</button>}
            <PersonalizeVideoAction options={latestCreationToPersonalizeOptions([item], 'video')} className={ACTION} />
            {onSave && <button type="button" onClick={onSave} title="Keep a permanent copy in your account" className={ACTION}>Save to account</button>}
            {onRemove && <button type="button" onClick={onRemove} className={`${ACTION} hover:!text-red-300`}>Remove</button>}
            <button type="button" onClick={() => setEditing((open) => !open)} aria-expanded={editing} className={`${ACTION} !border-[#22d3ee]/50 !text-[#22d3ee]`}>Edit video {editing ? '▴' : '▾'}</button>
          </div>
          {editing && (
            <div className="mt-2 rounded-lg bg-white/5 p-3">
              {EDIT_GROUPS.map((group) => (
                <div key={group.title} className="mb-2 last:mb-0">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-white/40">{group.title}</p>
                  <div className="flex flex-wrap gap-2">
                    {group.editors.map((editor) => <button key={editor.id} type="button" onClick={() => openEditor(editor.id)} className={ACTION}>{editor.label}</button>)}
                  </div>
                </div>
              ))}
            </div>
          )}
          <p role="status" className="mt-1 text-xs text-amber-300">{copied === 'failed' ? 'Copying was blocked by the browser.' : ''}</p>

          {others.length > 0 && (
            <>
              <h3 className={HEADING}>More of your videos</h3>
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {others.map((other) => (
                  <li key={other.id || other.url} className="shrink-0">
                    <button type="button" onClick={() => onSelect(other)} title={other.prompt || 'Video'} aria-label={`Open ${other.prompt || 'video'}`} className="block h-20 w-24 overflow-hidden rounded-md border border-white/10 bg-black hover:border-white/40">
                      {other.thumbnail_url
                        ? <img src={other.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                        // #t=0.1 makes the browser paint a first frame instead of a black box.
                        : <video src={`${other.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" className="h-full w-full object-cover" />}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
