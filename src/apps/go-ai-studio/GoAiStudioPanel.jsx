'use client';

// GO AI Studio tab (id `muapi-studio`): generate with any model in the MuAPI catalog.
//
// Auth and network: the signed-in user's OWN MuAPI key is sent to this app's /api/v1 proxy
// (app/api/v1/[...slug]/route.ts), which applies the SMARTVIDEO_GO entitlement exactly as for every other studio.
// With no key the studio shows "Connect your MuAPI key" and the button opens the app's own key modal.
//
// What the /api/v1 proxy does not forward is left out instead of failing at runtime: the MuAPI media library and
// deleting generated files (removing a card only hides it here). Finished pictures and videos get an
// "Add to Video Page" button on their card.

import GoAiStudio from './GoAiStudio';

export default function GoAiStudioPanel({ apiKey, onRequestApiKey, renderPersonalizeAction }) {
  return (
    <div className="absolute inset-0">
      <GoAiStudio apiKey={apiKey || ''} onRequestApiKey={onRequestApiKey} renderPersonalizeAction={renderPersonalizeAction} />
    </div>
  );
}
