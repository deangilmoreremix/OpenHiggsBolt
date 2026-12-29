// Inline booking embed. Lazy (IntersectionObserver), sandboxed, with the ordinary booking link ALWAYS shown under it and a visible
// message when the frame errors or never loads. A page's booking address is never replaced by a visitor's contact.
import { useEffect, useRef, useState } from 'react';
import { bookingEmbedUrl, wantsEmbed } from '../enhance/bookingEmbed.js';

export const BOOKING_LOAD_MS = 12000;

export function BookingEmbed({ url, title = 'Book a time', timeoutMs = BOOKING_LOAD_MS }) {
  const src = bookingEmbedUrl(url);
  const box = useRef(null);
  const [near, setNear] = useState(false);
  const frame = useRef(null);
  const [state, setState] = useState('idle');   // idle | loaded | failed
  useEffect(() => {
    if (!src || near) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '200px' });
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, [src, near]);
  useEffect(() => {
    if (!src || !near || state !== 'idle') return undefined;
    const id = setTimeout(() => setState((s) => (s === 'idle' ? 'failed' : s)), timeoutMs);
    return () => clearTimeout(id);
  }, [src, near, state, timeoutMs]);
  // React does not wire an `error` event on iframes; listen to it directly (a browser rarely fires it, the timeout above is the main guard).
  useEffect(() => {
    const el = frame.current; if (!el) return undefined;
    const fail = () => setState('failed'); el.addEventListener('error', fail);
    return () => el.removeEventListener('error', fail);
  }, [near, state]);
  if (!src) return null;
  return (
    <div className="pk-booking-embed" ref={box} data-booking-embed>
      {near && state !== 'failed' ? <iframe ref={frame} src={src} title={title} loading="lazy" referrerPolicy="no-referrer-when-downgrade" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" onLoad={() => setState('loaded')} /> : null}
      {state === 'failed' ? <p className="pk-booking-embed-msg" role="status" data-booking-failed>The booking calendar could not load here.</p> : null}
      <p className="pk-booking-embed-link"><a href={src} target="_blank" rel="noopener noreferrer" data-booking-fallback>Open the booking page</a></p>
    </div>
  );
}

/** Embeds for the buttons the owner opted in (button.embed = 'yes'). Plain buttons render nothing here. */
export function ButtonBookingEmbeds({ buttons }) {
  const list = (Array.isArray(buttons) ? buttons : []).filter((b) => wantsEmbed(b?.embed) && bookingEmbedUrl(b?.url));
  return list.length ? <>{list.slice(0, 1).map((b, i) => <BookingEmbed key={i} url={b.url} title={b.label || 'Book a time'} />)}</> : null;
}
