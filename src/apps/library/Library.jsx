'use client';

// Library tab: everything the signed-in account has generated.
// Results made in GO are saved by src/lib/accountGenerations.js (public.smartvideo_generations) through /api/generations.
// With a provider key it also lists the account's older results (the same list GO AI Studio shows), so work made before
// GO saved to the account, or outside GO, is here too. Those entries can be saved to the account with one click.
import { useCallback, useEffect, useState } from 'react';
import { claimLocalHistory, listAccountGenerations, deleteAccountGeneration, saveGenerationToAccount, setAccountThumbnail } from '../../lib/accountGenerations.js';
import { listMuapiHistory, mergeLibrary } from '../../lib/muapiHistory.js';
import { PublishStep } from '@/components/SocialPublishProvider';
import { VideoPageStep } from '@/components/VideoPageStep';
import LibraryViewer from './LibraryViewer';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
];

const MAX_OLDER = 500; // keeps a very large account from freezing the page

// Copies an image to the clipboard. Needs HTTPS/localhost and a CORS-enabled image host.
async function copyImage(url) {
  if (!window.isSecureContext || !navigator.clipboard?.write || typeof window.ClipboardItem === 'undefined') {
    throw new Error('Image clipboard access requires HTTPS or localhost.');
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image request failed with status ${response.status}.`);
  const blob = await response.blob();
  await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
}

export default function Library({ apiKey = '' }) {
  const [items, setItems] = useState(null);
  const [older, setOlder] = useState([]);
  const [olderNext, setOlderNext] = useState(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const [olderError, setOlderError] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [viewingUrl, setViewingUrl] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      await claimLocalHistory(); // uploads this browser's earlier results once, then the list below includes them
      setItems(await listAccountGenerations());
    } catch {
      setItems([]);
      setError('Your library could not be loaded. Try again in a moment.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadOlder = useCallback(async (cursor) => {
    if (!apiKey) return;
    setOlderLoading(true);
    setOlderError('');
    try {
      const page = await listMuapiHistory(apiKey, cursor);
      setOlder((list) => (cursor ? [...list, ...page.entries] : page.entries).slice(0, MAX_OLDER));
      setOlderNext(page.next);
    } catch (err) {
      // A missing, expired or rejected key just means there are no older results to list; only a real failure is worth a notice.
      if (err?.status !== 401 && err?.status !== 403) setOlderError('Some older results could not be loaded. The results saved to your account are shown below.');
    } finally {
      setOlderLoading(false);
    }
  }, [apiKey]);
  useEffect(() => { setOlder([]); setOlderNext(null); loadOlder(); }, [loadOlder]);

  const saveToLibrary = async (entry) => {
    await saveGenerationToAccount('library', entry.type, { url: entry.url, prompt: entry.prompt, model: entry.model, timestamp: entry.created_at });
    try {
      const list = await listAccountGenerations();
      setItems(list);
      // Saving may copy the file to a new address; keep the viewer on it.
      const row = list.find((i) => i.parameters?.source_url === entry.url);
      if (row) setViewingUrl((open) => (open === entry.url ? row.url : open));
    } catch { /* the list refreshes next time it opens */ }
  };

  const setThumbnail = async (url, image) => {
    const thumbnailUrl = await setAccountThumbnail(url, image);
    setItems((list) => (list || []).map((i) => (i.url === url ? { ...i, thumbnail_url: thumbnailUrl } : i)));
  };

  const remove = async (url) => {
    if (!window.confirm('Remove this from your library? The file itself is not deleted.')) return;
    try {
      await deleteAccountGeneration(url);
      setItems((list) => (list || []).filter((i) => i.url !== url));
      setViewingUrl((open) => (open === url ? '' : open));
    } catch {
      setError('Could not remove it. Try again.');
    }
  };

  const everything = mergeLibrary(items || [], older);
  const shown = everything.filter((i) => filter === 'all' || i.type === filter);
  const videos = everything.filter((i) => i.type === 'video');
  // Looked up by address, so the open viewer follows the list (a saved older result stops offering Save).
  const viewing = videos.find((i) => i.url === viewingUrl);
  const closeViewer = useCallback(() => setViewingUrl(''), []);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Library</h1>
          <p className="text-sm text-white/60">Everything you have generated.</p>
        </div>
        <div className="flex gap-2" role="tablist" aria-label="Filter library">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-md border text-[13px] font-bold ${filter === f.id ? 'bg-white/15 border-white/30' : 'bg-white/5 border-white/10 text-white/70 hover:text-white'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
      {olderError && <p role="status" className="mb-4 text-sm text-amber-300">{olderError}</p>}
      {items === null && <p className="text-white/60" aria-busy="true">Loading your library…</p>}
      {items !== null && !shown.length && !error && !olderLoading && (
        <p className="text-white/60">Nothing here yet. Images, videos and audio you make in the studios will appear here.</p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {shown.map((item) => (
          <figure key={item.id || item.url} className="group rounded-lg overflow-hidden border border-white/10 bg-white/5">
            {item.type === 'video'
              ? (
                <button type="button" onClick={() => setViewingUrl(item.url)} aria-label={`Play ${item.prompt || 'video'}`} className="block w-full aspect-square bg-black">
                  <video src={item.url} poster={item.thumbnail_url || undefined} muted preload="metadata" className="w-full h-full object-cover" />
                </button>
              )
              : (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="block aspect-square bg-black">
                  {item.type === 'audio'
                    ? <span className="flex w-full h-full items-center justify-center text-4xl" aria-label="Audio">♪</span>
                    : <img src={item.thumbnail_url || item.url} alt={item.prompt || 'Generated image'} loading="lazy" className="w-full h-full object-cover" />}
                </a>
              )}
            <figcaption className="p-2 text-xs">
              <p className="line-clamp-2 text-white/80" title={item.prompt}>{item.prompt || 'No prompt'}</p>
              <div className="mt-1 flex items-center justify-between text-white/50">
                <span title={item.source === 'older' ? 'Not saved to your account yet' : item.studio}>{item.model || item.studio}</span>
                <span className="flex gap-3">
                  <a href={item.url} download target="_blank" rel="noopener noreferrer" className="hover:text-white">Download</a>
                  {item.source === 'older'
                    ? <button onClick={() => saveToLibrary(item)} title="Keep a permanent copy in your account" className="hover:text-cyan-300">Save</button>
                    : <button onClick={() => remove(item.url)} className="hover:text-red-300">Remove</button>}
                </span>
              </div>
              {(item.type === 'image' || item.type === 'video') && (
                <div className="mt-2 flex items-center gap-1.5">
                  {item.type === 'image' && (
                    <button
                      type="button"
                      title="Copy image"
                      onClick={() => copyImage(item.url).catch(() => setError('Could not copy the image. Copying needs HTTPS or localhost, and an image host that allows it.'))}
                      className="flex-1 py-1 rounded-md border border-white/10 bg-white/5 text-[10px] font-bold text-white/70 hover:text-white hover:bg-white/10"
                    >
                      Copy image
                    </button>
                  )}
                  <PublishStep
                    mediaUrl={item.url}
                    mediaType={item.type}
                    title={item.prompt ? item.prompt.slice(0, 50) : undefined}
                    className="flex-1 py-1 rounded-md border border-white/10 bg-white/5 text-[10px] font-bold text-white/70 hover:text-white hover:bg-white/10 inline-flex items-center justify-center gap-1"
                  />
                  <VideoPageStep
                    mediaUrl={item.url}
                    mediaType={item.type}
                    title={item.prompt}
                    studio={item.studio || undefined}
                    label="Video Page"
                    className="flex-1 py-1 rounded-md border border-white/10 bg-white/5 text-[10px] font-bold text-white/70 hover:text-white hover:bg-white/10"
                  />
                </div>
              )}
            </figcaption>
          </figure>
        ))}
      </div>

      {olderLoading && <p className="mt-4 text-white/60" aria-busy="true">Loading older results…</p>}
      {olderNext && !olderLoading && (
        <button onClick={() => loadOlder(olderNext)} className="mt-6 px-4 py-2 rounded-md border border-white/20 bg-white/5 text-sm font-bold hover:bg-white/10">
          Load older results
        </button>
      )}

      {viewing && (
        <LibraryViewer
          item={viewing}
          others={videos.filter((i) => i.url !== viewing.url).slice(0, 12)}
          onSelect={(i) => setViewingUrl(i.url)}
          onClose={closeViewer}
          onSave={viewing.source === 'older' ? () => saveToLibrary(viewing).catch(() => setError('Could not save it. Try again.')) : undefined}
          onThumbnail={viewing.source === 'older' ? undefined : (image) => setThumbnail(viewing.url, image)}
          onRemove={viewing.source === 'older' ? undefined : () => remove(viewing.url)}
        />
      )}
    </div>
  );
}
