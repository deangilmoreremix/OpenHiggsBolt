/**
 * One studio, two products: the address picks whose colors it wears (the same mapping as the Clerk instances,
 * deploy/CLERK_SIGN_IN.md). Add addresses with NEXT_PUBLIC_SMARTVID_HOSTS (comma separated hostnames);
 * everything else is OpenHiggsBolt. Colors and button shapes are mirrored in assets/css/brand.css.
 */
export type BrandId = 'go' | 'smartvid'

export const BRANDS = {
  /** OpenHiggsBolt: tailwind.config.js, app/globals.css, PromptComposer.jsx. */
  go: {
    primary: '#22d3ee', hover: '#06b6d4', on: '#000000',
    bg: '#030303', panel: '#0a0a0a', card: '#111111', border: 'rgba(255,255,255,0.08)'
  },
  /** remix-new-editor: src/styles/variables.css. */
  smartvid: {
    primary: '#d9ff00', hover: '#c4e600', on: '#000000',
    bg: '#050505', panel: '#0a0a0a', card: '#141414', border: '#27272a'
  }
} as const

const SMARTVID_HOSTS = ['smartdrama.smartvid.app', 'smartvid.app', ...(process.env.NEXT_PUBLIC_SMARTVID_HOSTS || '')
  .split(',').map((host) => host.trim().toLowerCase()).filter(Boolean)]

export function resolveBrand(hostname: string): BrandId {
  return SMARTVID_HOSTS.includes(hostname.toLowerCase()) ? 'smartvid' : 'go'
}

/** Runs in <head>, before first paint. */
export const BRAND_BOOTSTRAP_SCRIPT = `document.documentElement.dataset.brand=${JSON.stringify(SMARTVID_HOSTS)}.indexOf(location.hostname.toLowerCase())>-1?'smartvid':'go'`

/** Read at module load: the head script has already run, and nothing themed renders on the server. */
export const brand = BRANDS[typeof document !== 'undefined' && document.documentElement.dataset.brand === 'smartvid' ? 'smartvid' : 'go']

export const brandAlpha = (alpha: number) => {
  const n = parseInt(brand.primary.slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}
