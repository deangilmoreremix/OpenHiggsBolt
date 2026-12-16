/**
 * Small pure helpers for the facts of Task 03 (VP-007 videos, VP-008 offers, VP-009 contact details).
 * No imports, so businessProfile.js, savedProfile.js and the editor can all use them without a cycle.
 *
 *   classifyVideoUrl(url)       what kind of video address it is (hosted file / embed provider), or null
 *   videoPlayerSource(video)    the address the page's own video player can play, or '' (embeds are offered as a link instead)
 *   validatePhone(raw)          { ok, value, display, tel, error }   never adds a country code that was not published
 *   validateEmail(raw)          { ok, value, personal, error }
 *   offerStatus(offer, now)     'expired' | 'upcoming' | 'active' | 'undated'
 *   contactDisplay(contact)     the text a contact detail is shown with
 */

const clip = (v, n = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------------------------------------------------------------------------------------------------------------
// videos

const FILE_EXT = /\.(mp4|webm|mov|m4v|ogv|m3u8)(?:[?#]|$)/i;
/** Files the published page's player (a plain <video>, with hls.js for .m3u8) can play. */
const PLAYABLE_EXT = /\.(mp4|webm|mov|m4v|m3u8)(?:[?#]|$)/i;
/**
 * Embed providers the page's video player can play inside itself. The player is a plain <video> element (plus hls.js), so it
 * plays files only: a YouTube, Vimeo or Wistia address is offered as a link instead. Add a provider here only together with a
 * player that really plays it (and a browser test).
 */
export const PLAYER_EMBED_PROVIDERS = Object.freeze([]);
export const EMBED_PROVIDERS = Object.freeze(['youtube', 'vimeo', 'wistia']);

/** @returns {{ kind:'file'|'embed', provider:string, key:string, playableFile:boolean, https:boolean }|null} */
export function classifyVideoUrl(input) {
  let u;
  try { u = new URL(String(input ?? '').trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || !u.hostname || u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const path = u.pathname || '';
  const https = u.protocol === 'https:';
  const embed = (provider, id) => ({ kind: 'embed', provider, key: `${provider}:${id}`, playableFile: false, https });
  let m;
  if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    if ((m = /^\/(?:embed|shorts|live)\/([\w-]{6,})/.exec(path))) return embed('youtube', m[1]);
    if (path === '/watch' && (m = /(?:^|&)v=([\w-]{6,})/.exec(u.search.slice(1)))) return embed('youtube', m[1]);
  }
  if (host === 'youtu.be' && (m = /^\/([\w-]{6,})/.exec(path))) return embed('youtube', m[1]);
  if (host === 'player.vimeo.com' && (m = /^\/video\/(\d+)/.exec(path))) return embed('vimeo', m[1]);
  if (host === 'vimeo.com' && (m = /^\/(?:channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d{5,})/.exec(path))) return embed('vimeo', m[1]);
  if ((host === 'fast.wistia.net' || host === 'fast.wistia.com' || host === 'wistia.com' || host.endsWith('.wistia.com')) && (m = /\/(?:embed\/iframe|embed\/medias|medias)\/([a-z0-9]{6,})/i.exec(path))) return embed('wistia', m[1].toLowerCase());
  if (FILE_EXT.test(path)) return { kind: 'file', provider: '', key: `${host}${path}`, playableFile: PLAYABLE_EXT.test(path) && https, https };
  return null;
}

/**
 * The address to put in the page's video player for an approved video, or '' when the player cannot play it (an embed whose
 * provider the player does not support, or a file format it does not play). Those are offered as a link instead.
 */
export function videoPlayerSource(video) {
  const c = classifyVideoUrl(video?.url);
  if (!c || !c.https) return '';
  if (c.kind === 'file') return c.playableFile ? String(video.url) : '';
  return PLAYER_EMBED_PROVIDERS.includes(c.provider) ? String(video.url) : '';
}

export const PROVIDER_LABEL = Object.freeze({ youtube: 'YouTube', vimeo: 'Vimeo', wistia: 'Wistia' });
/** "Video file", "YouTube embed", ... for the review. */
export function videoKindLabel(video) {
  if (video?.kind === 'embed') return `${PROVIDER_LABEL[video.provider] || 'Embedded'} embed`;
  return 'Video file';
}

// ---------------------------------------------------------------------------------------------------------------
// phone numbers

const EXT = /\s*(?:ext\.?|extension|x)\s*(\d{1,6})\s*$/i;

/**
 * A phone number as a person would read it. Valid: only digits, spaces and + ( ) - . characters, 7 to 15 digits, a leading + only
 * at the start, no run of one repeated digit. `value` is the number as published (whitespace tidied); `display` groups a North
 * American number and otherwise keeps the published grouping; `tel` is the dialling form for a tel: link. No country code is added.
 * @returns {{ok:true,value:string,display:string,tel:string,error:''}|{ok:false,value:string,display:'',tel:'',error:string}}
 */
export function validatePhone(raw) {
  const bad = (error) => ({ ok: false, value: clip(raw, 60), display: '', tel: '', error });
  let s = clip(raw, 60);
  if (!s) return bad('Enter a phone number');
  s = s.replace(/^tel:/i, '').replace(/%20/g, ' ').replace(/%2B/gi, '+');
  const ext = EXT.exec(s);
  const main = ext ? s.slice(0, ext.index).trim() : s;
  if (/[^\d\s+().-]/.test(main)) return bad('A phone number can only have digits, spaces and + ( ) - .');
  if (/\+/.test(main.slice(1))) return bad('The + can only be at the start of the number');
  const digits = main.replace(/\D/g, '');
  if (digits.length < 7) return bad('That phone number is too short');
  if (digits.length > 15) return bad('That phone number is too long');
  if (/^(\d)\1+$/.test(digits)) return bad('That does not look like a real phone number');
  if (main.startsWith('+') && digits.startsWith('0')) return bad('A number starting with + needs a country code that does not begin with 0');
  const plus = main.startsWith('+');
  const tidy = main.replace(/\s+/g, ' ').trim();
  let display = tidy;
  const nanp = plus ? (digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : '') : (digits.length === 10 ? digits : '');
  if (nanp && /^[2-9]\d{2}[0-9]\d{6}$/.test(nanp)) display = `${plus ? '+1 ' : ''}(${nanp.slice(0, 3)}) ${nanp.slice(3, 6)}-${nanp.slice(6)}`;
  const value = ext ? `${tidy} ext. ${ext[1]}` : tidy;
  return { ok: true, value, display: ext ? `${display} ext. ${ext[1]}` : display, tel: `${plus ? '+' : ''}${digits}${ext ? `;ext=${ext[1]}` : ''}`, error: '' };
}

// ---------------------------------------------------------------------------------------------------------------
// email addresses

const FILE_TLDS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'css', 'js', 'ico', 'avif', 'woff', 'woff2', 'pdf']);
const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|rocketmail|hotmail|outlook|live|msn|aol|icloud|me|mac|proton|protonmail|pm|gmx|mail|zoho|yandex|qq|163|126|fastmail|hey)\.[a-z.]{2,}$/i;
const ROLE_WORDS = new Set(['info', 'contact', 'hello', 'hi', 'sales', 'support', 'admin', 'office', 'mail', 'team', 'service', 'services', 'help', 'enquiries', 'enquiry', 'inquiries', 'inquiry', 'booking', 'bookings', 'reservations', 'orders', 'billing', 'accounts', 'jobs', 'careers', 'hr', 'press', 'media', 'marketing', 'reception', 'frontdesk', 'studio', 'shop', 'store', 'estimates', 'quotes', 'welcome']);

/**
 * @returns {{ok:true,value:string,personal:boolean,error:''}|{ok:false,value:string,personal:false,error:string}}
 * `personal` is true when the address looks like a private person's rather than the business's own: a free-mail provider
 * (gmail, outlook ...) or a first.last name before the @ that is not a role such as info@ or sales@. It is a warning, never a block.
 */
export function validateEmail(raw) {
  const s = clip(raw, 254).replace(/^mailto:/i, '').split('?')[0].trim();
  const bad = (error) => ({ ok: false, value: s, personal: false, error });
  if (!s) return bad('Enter an email address');
  if (!/^[A-Za-z0-9._%+'-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(s) || /\.\./.test(s) || /^\.|\.@/.test(s)) return bad('That does not look like an email address');
  const [local, domain] = s.toLowerCase().split('@');
  if (FILE_TLDS.has(domain.split('.').pop())) return bad('That is a file name, not an email address');
  const role = ROLE_WORDS.has(local.replace(/[._-]+/g, ''));
  const personal = FREE_MAIL.test(domain) || (!role && /^[a-z]{2,}[._-][a-z]{2,}$/.test(local));
  return { ok: true, value: s.toLowerCase(), personal, error: '' };
}

// ---------------------------------------------------------------------------------------------------------------
// offers

/**
 * Where an offer stands: `expired` when its published end date is before today (the whole end day still counts), `upcoming` when
 * it has not started, `active` when a date range includes today, `undated` when the site published no usable date.
 */
export function offerStatus(offer, now = Date.now()) {
  const end = /^\d{4}-\d{2}-\d{2}$/.test(String(offer?.endsAt || '')) ? Date.parse(`${offer.endsAt}T23:59:59Z`) : NaN;
  const start = /^\d{4}-\d{2}-\d{2}$/.test(String(offer?.startsAt || '')) ? Date.parse(`${offer.startsAt}T00:00:00Z`) : NaN;
  if (Number.isFinite(end) && end < now) return 'expired';
  if (Number.isFinite(start) && start > now) return 'upcoming';
  return Number.isFinite(end) || Number.isFinite(start) ? 'active' : 'undated';
}

// ---------------------------------------------------------------------------------------------------------------
// contact details

export const CONTACT_KINDS = Object.freeze(['phone', 'email', 'address', 'hours', 'contact_page', 'contact_form']);
export const CONTACT_KIND_LABEL = Object.freeze({ phone: 'Phone', email: 'Email', address: 'Address', hours: 'Opening hours', contact_page: 'Contact page', contact_form: 'Contact form' });

/** The text a contact detail is shown with (a phone number grouped for reading, an address as written, a link as its address). */
export function contactDisplay(contact) {
  if (!contact) return '';
  if (contact.kind === 'phone') { const v = validatePhone(contact.value); return v.ok ? v.display : clip(contact.value, 60); }
  return clip(contact.value, 300);
}

/** Digits of a phone number, the key two spellings of one number share. */
export const phoneKey = (v) => String(v ?? '').replace(/\D/g, '');
