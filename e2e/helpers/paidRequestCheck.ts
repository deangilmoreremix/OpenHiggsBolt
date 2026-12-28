// The "no paid speech API was contacted" check, as a pure function so it can be tested (including a negative control) and so
// the real-browser specs can run it on the requests they captured DURING speech generation, in the same test.
// A run that captured nothing is a failure: an empty list proves nothing.
export const PAID_HOST = /(^|\.)(elevenlabs\.io|api\.openai\.com|api\.minimax\.io|api\.minimaxi\.com|minimax\.io|minimaxi\.com|texttospeech\.googleapis\.com|speech\.platform\.bing\.com|[a-z0-9-]+\.tts\.speech\.microsoft\.com|polly\.[a-z0-9-]+\.amazonaws\.com|api\.muapi\.ai|api\.beam\.cloud|beam\.cloud)$/i;
export const PAID_PATH = /\/api\/(agent-audio|api\/v1\/|personalization\/(image-edit|image-smart-edit|image-analyze|recast))|\/v1\/(audio\/speech|text-to-speech)|\/api\/[^?]*(tts|text-to-speech|elevenlabs|minimax)/i;
// The route pattern above is for this app's own /api routes and unknown hosts. The model host is free and its own paths may contain "tts"
// (huggingface.co/api/resolve-cache/models/Supertone/supertonic-3/.../onnx%2Ftts.json is a model config file): never read as a paid route.
export const MODEL_HOST = /(^|\.)(huggingface\.co|hf\.co)$/i;
// hosts a free, in-browser speech run may talk to: the app itself, the model host and its CDN, script/font CDNs
export const FREE_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$|(^|\.)huggingface\.co$|(^|\.)hf\.co$|^cdn\.jsdelivr\.net$|^fonts\.(googleapis|gstatic)\.com$|^clerk\.example\.com$/i;

/** `urls`: every request URL captured during the generation (data: and blob: are ignored) */
export interface RequestVerdict { total: number; hosts: string[]; paid: string[]; unknownHosts: string[]; ok: boolean }
interface Opts { freeHost?: RegExp; extraAllowedHost?: RegExp | null; strictHosts?: boolean }
export function checkRequests(urls: string[], { freeHost = FREE_HOST, extraAllowedHost = null }: Opts = {}): RequestVerdict {
  const seen: URL[] = [];
  for (const u of urls) { if (/^(data|blob):/i.test(u)) continue; try { seen.push(new URL(u)); } catch { /* not a URL */ } }
  const paid = seen.filter((u) => PAID_HOST.test(u.hostname) || (PAID_PATH.test(u.pathname) && !MODEL_HOST.test(u.hostname) && !/^\/(src|node_modules)\//.test(u.pathname))).map((u) => u.host + u.pathname);
  const unknownHosts = [...new Set(seen.filter((u) => !freeHost.test(u.host) && !(extraAllowedHost && extraAllowedHost.test(u.host))).map((u) => u.host))];
  return { total: seen.length, hosts: [...new Set(seen.map((u) => u.host))].sort(), paid, unknownHosts, ok: seen.length > 0 && paid.length === 0 && unknownHosts.length === 0 };
}

/** Throws unless at least one request was captured and none was paid or to a host outside the allow-list. Returns the summary. */
export function assertNoPaidRequests(urls: string[], opts: Opts = {}): RequestVerdict {
  const r = checkRequests(urls, opts);
  if (r.total === 0) throw new Error('No requests were captured during speech generation, so "no paid API was contacted" is unproven (the capture was not running in the same test as the generation).');
  if (r.paid.length) throw new Error(`Paid speech request(s) were made: ${r.paid.join(', ')}`);
  if (opts.strictHosts !== false && r.unknownHosts.length) throw new Error(`Request(s) to hosts outside the free allow-list: ${r.unknownHosts.join(', ')}`);
  return r;
}
