// QA host server for PM-18 (OpenHiggsBolt; development only, never part of the app build). The gaps host server (which extends the pm17 one:
// real token-route logic with a throwaway in-memory Ed25519 key and a fake signed-in session, local upload sink, asset server, event log,
// Supabase-SHAPED public-object route that answers `Content-Disposition: attachment` for `?download=`) with this page's optimizer entry.
// Environment: PM17_HOST_PORT (use 6001 for PM-18), PM17_POSTMILL_ORIGIN, PM17_ASSETS_DIR, PM17_SINK_DIR, PM17_LOG_FILE, PM17_CERT_DIR.
import { mergeConfig } from 'vite'
import base from './gaps-vite.config.mjs'

export default mergeConfig(base, {
  optimizeDeps: { entries: ['tools/postmill-render-harness/pm18.html'] },
})
