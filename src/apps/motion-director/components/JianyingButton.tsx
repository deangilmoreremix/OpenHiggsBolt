import React, { useRef, useState } from 'react';
import type { ProjectData } from '../types';
import { createDownloadUrl, exportMp4, guardTabWhileRendering } from '../webRenderer';

/**
 * "Download JianYing draft" (upstream video-shotcraft's JianYing export): renders the plate (the film with no captions
 * and no sound) in this tab, then zips it with the sounds, the timeline and the scripts that build and install the
 * editable draft on the person's own computer (see lib/jianyingExport.ts).
 */
export const JianyingButton: React.FC<{ project: ProjectData; style?: React.CSSProperties }> = ({ project, style }) => {
  const [state, setState] = useState<{ busy: boolean; progress?: number; note?: string }>({ busy: false });
  const abort = useRef<AbortController | null>(null);
  const download = async () => {
    abort.current = new AbortController();
    setState({ busy: true, progress: 0 });
    const release = guardTabWhileRendering();
    try {
      const { jianyingZip } = await import('../lib/jianyingExport');
      const { zip, filename, timeline } = await jianyingZip(project, {
        name: project.name || 'Motion Director film',
        renderPlate: async (p) => (await exportMp4({ project: p, scale: 1, signal: abort.current!.signal, onProgress: (progress) => setState((s) => ({ ...s, progress })) })).blob,
        fetchFile: async (url) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`${url.split('/').pop()} did not load (${res.status})`);
          return new Uint8Array(await res.arrayBuffer());
        },
      });
      const href = createDownloadUrl(new Blob([zip as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
      setState({ busy: false, note: `JianYing draft: ${timeline.shots.length} shots, ${timeline.captions.length} captions, ${timeline.sfx.length} sound effects. Unzip it and follow its README (Mac or Windows).` });
    } catch (error) {
      setState({ busy: false, note: abort.current?.signal.aborted ? undefined : `The JianYing draft could not be made: ${error instanceof Error ? error.message : 'error'}.` });
    } finally {
      release();
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => (state.busy ? abort.current?.abort() : void download())}
        className="px-4 py-2 rounded-lg text-xs"
        style={style}
        data-testid="film-download-jianying"
        title="An editable JianYing (CapCut China) draft: the shots as separate segments, the captions as text, the sounds on their own tracks"
      >
        {state.busy ? `Rendering the plate… ${Math.round((state.progress ?? 0) * 100)}% (cancel)` : 'Download JianYing draft'}
      </button>
      {state.note && <span className="w-full text-[11px]" data-testid="film-download-jianying-note">{state.note}</span>}
    </>
  );
};
