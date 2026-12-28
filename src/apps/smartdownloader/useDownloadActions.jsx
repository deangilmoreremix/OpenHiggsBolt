'use client';

// What a finished download can do here: play it in the app's video viewer, Personalize it, or put it on a Video Page.
// All three need a lasting https link, so the file is copied to the Library first.
import { useCallback, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { useLandingPagePicker } from '../video-pages/LandingPagePicker';
import { useStudioPersonalize } from '@/shared/personalization/studioEntry';
import LibraryViewer from '../library/LibraryViewer';

export function useDownloadActions() {
  const [viewing, setViewing] = useState(null);
  const personalize = useStudioPersonalize();
  const picker = useLandingPagePicker();

  /** `getUrl` resolves to the hosted link of the downloaded video. */
  const run = useCallback(async (action, name, getUrl) => {
    const title = name || 'Downloaded video';
    const busy = toast.loading('Getting your video ready…');
    try {
      const url = await getUrl();
      toast.dismiss(busy);
      if (action === 'video-page') picker.open({ video: { url, kind: 'video', name: title, studio: 'smartdownloader' } });
      else if (action === 'personalize') {
        await personalize.open({ originStudio: 'smartdownloader', studioProjectId: url.split('/').pop(), title, media: { mediaType: 'video', url } });
      } else setViewing({ url, type: 'video', prompt: title, studio: 'smartdownloader' });
    } catch {
      toast.error('This video could not be copied to your Library. Files over 100 MB are too large.', { id: busy });
    }
  }, [personalize, picker]);

  const view = (
    <>
      {viewing && <LibraryViewer item={viewing} onSelect={setViewing} onClose={() => setViewing(null)} />}
      <Toaster position="top-right" containerStyle={{ zIndex: 99999 }} />
    </>
  );
  return { run, view };
}
