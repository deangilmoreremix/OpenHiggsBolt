'use client';

// Library tab: everything the signed-in account has generated.
// Results made in GO are saved by src/lib/accountGenerations.js (public.smartvideo_generations) through /api/generations.
// With a MuAPI key it also lists the account's MuAPI history (the same list GO AI Studio shows), so work made before
// GO saved to the account, or outside GO, is here too. Those entries can be saved to the account with one click.
import { useCallback, useEffect, useState } from 'react';
import { claimLocalHistory, listAccountGenerations, deleteAccountGeneration, saveGenerationToAccount } from '../../lib/accountGenerations.js';
import { listMuapiHistory, mergeLibrary } from '../../lib/muapiHistory.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
];

export default function Library({ apiKey = '' }) {
  const [items, setItems] = useState(null);
  const [muapi, setMuapi] = useState([]);
  const [muapiNext, setMuapiNext] = useState(null);
  const [muapiLoading, setMuapiLoading] = useState(false);
  const [muapiError, setMuapiError] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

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

  const loadMuapi = useCallback(async (cursor) => {
    if (!apiKey) return;
    setMuapiLoading(true);
    setMuapiError('');
    try {
      const page = await listMuapiHistory(apiKey, cursor);
      setMuapi((list) => (cursor ? [...list, ...page.entries] : page.entries));
      setMuapiNext(page.next);
    } catch {
      setMuapiError('Your MuAPI history could not be loaded. The results saved to your account are shown below.');
    } finally {
      setMuapiLoading(false);
    }
  }, [apiKey]);
  useEffect(() => { setMuapi([]); setMuapiNext(null); loadMuapi(); }, [loadMuapi]);

  const saveToLibrary = async (entry) => {
    await saveGenerationToAccount('muapi', entry.type, { url: entry.url, prompt: entry.prompt, model: entry.model, timestamp: entry.created_at });
    try { setItems(await listAccountGenerations()); } catch { /* the list refreshes next time it opens */ }
  };

  const remove = async (url) => {
    if (!window.confirm('Remove this from your library? The file itself is not deleted.')) return;
    try {
      await deleteAccountGeneration(url);
      setItems((list) => (list || []).filter((i) => i.url !== url));
    } catch {
      setError('Could not remove it. Try again.');
    }
  };

  const shown = mergeLibrary(items || [], muapi).filter((i) => filter === 'all' || i.type === filter);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-8 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Library</h1>
          <p className="text-sm text-white/60">Everything you have generated: saved to your account, plus your MuAPI history.</p>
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
      {muapiError && <p role="status" className="mb-4 text-sm text-amber-300">{muapiError}</p>}
      {items === null && <p className="text-white/60" aria-busy="true">Loading your library…</p>}
      {items !== null && !shown.length && !error && !muapiLoading && (
        <p className="text-white/60">Nothing here yet. Images and videos you make in the studios will appear here.</p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {shown.map((item) => (
          <figure key={item.id || item.url} className="group rounded-lg overflow-hidden border border-white/10 bg-white/5">
            <a href={item.url} target="_blank" rel="noopener noreferrer" className="block aspect-square bg-black">
              {item.type === 'video'
                ? <video src={item.url} muted preload="metadata" className="w-full h-full object-cover" />
                : item.type === 'audio'
                  ? <span className="flex w-full h-full items-center justify-center text-4xl" aria-label="Audio">♪</span>
                  : <img src={item.thumbnail_url || item.url} alt={item.prompt || 'Generated image'} loading="lazy" className="w-full h-full object-cover" />}
            </a>
            <figcaption className="p-2 text-xs">
              <p className="line-clamp-2 text-white/80" title={item.prompt}>{item.prompt || 'No prompt'}</p>
              <div className="mt-1 flex items-center justify-between text-white/50">
                <span title={item.source === 'muapi' ? 'From your MuAPI history' : item.studio}>{item.model || item.studio}</span>
                <span className="flex gap-3">
                  <a href={item.url} download target="_blank" rel="noopener noreferrer" className="hover:text-white">Download</a>
                  {item.source === 'muapi'
                    ? <button onClick={() => saveToLibrary(item)} title="Keep a permanent copy in your account" className="hover:text-cyan-300">Save</button>
                    : <button onClick={() => remove(item.url)} className="hover:text-red-300">Remove</button>}
                </span>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>

      {muapiLoading && <p className="mt-4 text-white/60" aria-busy="true">Loading your MuAPI history…</p>}
      {muapiNext && !muapiLoading && (
        <button onClick={() => loadMuapi(muapiNext)} className="mt-6 px-4 py-2 rounded-md border border-white/20 bg-white/5 text-sm font-bold hover:bg-white/10">
          Load older MuAPI history
        </button>
      )}
    </div>
  );
}
