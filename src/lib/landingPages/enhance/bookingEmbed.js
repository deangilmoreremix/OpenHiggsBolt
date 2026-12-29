/**
 * Optional inline booking embed. This is the ONLY place that decides which address may reach a booking iframe `src`.
 *
 *   bookingEmbedUrl(value) -> the https address when it is a Calendly, Cal.com or Google Calendar appointment-scheduling page, else ''
 *
 * Allow-list of exact hosts (never "ends with"): calendly.com, www.calendly.com, cal.com, www.cal.com, app.cal.com, calendar.google.com.
 * The address must first pass safeBookingUrl (https, no credentials, no control characters), have no custom port, and a real path
 * (an account / event, or for Google Calendar the appointments/schedules path). Anything else keeps the plain booking link.
 * The page owner's booking address is used exactly as saved; a visitor's details never replace it.
 */
import { safeBookingUrl } from '../templates.js';

export const BOOKING_EMBED_HOSTS = Object.freeze(['calendly.com', 'www.calendly.com', 'cal.com', 'www.cal.com', 'app.cal.com', 'calendar.google.com']);

const GOOGLE_PATH = /^\/calendar\/(?:u\/\d+\/)?appointments\/(?:schedules\/[A-Za-z0-9_-]+|[A-Za-z0-9_.~-]+)\/?$/;

export function bookingEmbedUrl(value) {
  const href = safeBookingUrl(value);
  if (!href.startsWith('https:')) return '';
  let u;
  try { u = new URL(href); } catch { return ''; }
  if (u.port || !BOOKING_EMBED_HOSTS.includes(u.hostname.toLowerCase())) return '';
  const path = u.pathname || '/';
  if (u.hostname === 'calendar.google.com') return GOOGLE_PATH.test(path) ? u.href : '';
  return /^\/[A-Za-z0-9_.~-]+(?:\/[A-Za-z0-9_.~-]+){0,2}\/?$/.test(path) ? u.href : '';
}

/** A button's own "show the booking calendar here" choice (stored as 'yes'/true; absent = plain button). */
export const wantsEmbed = (v) => v === true || v === 'yes';
