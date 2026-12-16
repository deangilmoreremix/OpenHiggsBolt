import React, { useState } from 'react';
import type { ProjectData } from '../types';
import { createDownloadUrl } from '../webRenderer';

/**
 * "Download Remotion project": the film as a Remotion project (its JSON, the code that plays it, a Root and
 * a package.json), zipped in this tab. The project code is fetched only when the button is pressed.
 */
export const RemotionProjectButton: React.FC<{ project: ProjectData; style?: React.CSSProperties }> = ({ project, style }) => {
  const [state, setState] = useState<{ busy: boolean; note?: string }>({ busy: false });
  const download = async () => {
    setState({ busy: true });
    try {
      const { remotionProjectZip } = await import('../lib/remotionExport');
      const { zip, filename, localOnly } = await remotionProjectZip(project, { title: project.name || 'Motion Director film' });
      const url = createDownloadUrl(new Blob([zip as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState({ busy: false, note: localOnly ? `${localOnly} file${localOnly === 1 ? '' : 's'} you added from your computer must be added again (see the README).` : undefined });
    } catch (error) {
      setState({ busy: false, note: `The project could not be made: ${error instanceof Error ? error.message : 'error'}.` });
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void download()}
        disabled={state.busy}
        className="px-4 py-2 rounded-lg text-xs"
        style={style}
        data-testid="film-download-project"
        title="The film as a Remotion project: open it in Remotion Studio, edit it, and render it on your own computer"
      >
        {state.busy ? 'Preparing project…' : 'Download Remotion project'}
      </button>
      {state.note && <span className="w-full text-[11px]" data-testid="film-download-project-note">{state.note}</span>}
    </>
  );
};
