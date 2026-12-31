/**
 * Responsive building blocks for editable landing pages. Everything user-written is rendered as React text
 * (escaped), links/images go through safeUrl/safeImageUrl, and the video / lead form keep the same tracking
 * events and token rules as the classic renderer.
 */
import { parseChoices } from './choicesField.jsx';
import { normalizeOptions, fieldRequired, afterSubmitPlan, personalizePage, hasTracking, gateSeen, markGateSeen, PointerHint } from './formOptions.jsx';
import { PixelLoader } from './optinForm.jsx';
import { tokenAnswers, leadKindFor } from '../leadPipeline.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fillTokens, splitAccent, prefillFor, safeUrl, safeImageUrl } from '../templates.js';
import { attachHls, isHlsUrl } from './hlsSource.js';
import { parseEmbed, readEmbedMeta, providerThumbnail, EMBED_LABEL } from '../enhance/embedProviders.js';
import { EmbedFrame } from './embedPlayer.jsx';
import { usePage, useThanks, useFormSettings, useViewer, ImageRegistry, useImageIndex, VideoRegistry, useVideoIndex } from './context.js';
import { imageAttrs, responsiveImage, videoPreload, observeNear } from '../enhance/performance.js';
import { ICON_PATHS } from '../siteIcons.js';
import { cuesFor, buildAnswerLead, activeCues, chaptersOf, currentChapter, seekTarget, hrefOf, anchorOf, sanitizeCues, pipAvailable, togglePip, prefersReducedMotion, parseVtt, activeTranscriptIndex, qualityOptions } from '../enhance/interactive.js';
import { parseJson, useClips, useNarrow, CueLayer, CueBox, EndScreen, PlayerBar, Transcript } from './interactiveLayer.jsx';
import { makeSubmissionId, leadMeta } from './leadMeta.js';
import { leadErrorText, HONEYPOT_STYLE } from './leadGuards.js';
import { ctaDestination, buttonHref } from './ctaPresets.js';
import { normalizeFields, validateAnswers, stepsOf, profileFields, QUALIFICATION_PRESETS, withQualification } from '../enhance/formRules.js';
import { thankYouText } from '../enhance/sales.js';
import { BookingEmbed, ButtonBookingEmbeds } from './bookingEmbed.jsx';
import { newProgress, resetProgress, stepProgress, completionCredited } from '../enhance/watchProgress.js';
import { createPlayGate } from '../enhance/playGate.js';
import { outreachCampaignId, outreachPlayerSrc } from '../../../../apps/video-outreach/src/lib/outreach/landingPage.js';


export function useTokens() {
  const { tokens, page } = usePage();
  const own = { ...tokens, duration: '' };
  return (s) => fillTokens(String(s ?? ''), own, page);
}

/** Text with [[accent]] markers: the marked words get the accent style. */
export function AccentText({ text, as: Tag = 'span', className }) {
  const t = useTokens();
  const parts = splitAccent(String(text || ''));
  return (
    <Tag className={className}>
      {parts.map((p, i) => {
        const v = t(p.text);
        if (!v) return null;
        return p.accent ? <span key={i} className="pk-accent">{v}</span> : <span key={i}>{v}</span>;
      })}
    </Tag>
  );
}

const IMAGE_PATH = /\.(png|jpe?g|webp|gif|avif|svg)$/i;
const pathOf = (u) => String(u || '').split(/[?#]/)[0];
const httpsMedia = (v) => (/^https:\/\/[^\s"'<>()\\]+$/i.test(String(v || '').trim()) ? String(v).trim() : '');
/** A page "video" that is really a picture (an image-only page keeps its image there) is not played. */
export const isPlayableVideo = (u) => !!httpsMedia(u) && !IMAGE_PATH.test(pathOf(u));

/**
 * The video slot. Always shows a round play button over the picture so people know a video goes here:
 *   - a video exists (slotVideo, else the page's video): the picture is its poster; the button starts it
 *   - no video yet: the design's mock picture (or a neutral mock) + play button + "Your video goes here" in the editor
 *   - only a picture (slotImage, or an image-only page): shown as a still, no play button
 * The user's own picture (slotImage, then the page poster) beats the design's picture. `bakedPlay` says the design's
 * picture already draws a play button, so the overlay is only added over the user's own pictures.
 */
/**
 * The video a slot plays, before any interactive-clip override: the section's own video (token-filled, e.g. {{custom3}}) when it is a playable https video, else the page's video.
 * One function for the campaign check in VideoPlayer and the native player, so a section's own video decides first and both always agree.
 */
const slotVideoSource = (filledSlotVideo, pageVideoUrl) => {
  const own = String(filledSlotVideo ?? '').trim();
  if (isPlayableVideo(own)) return httpsMedia(own);
  return isPlayableVideo(pageVideoUrl) ? pageVideoUrl : '';
};

/**
 * The video slot of a published page. A Video Outreach campaign's video is its personal player (/watch/<id>, an HTML page: each prospect's greeting and website background), which a
 * native <video src> cannot play, so a slot whose video (the active playlist / branching clip, else the section's own video, else the page's) is a campaign address embeds the player in an iframe instead (the same helper the studio's own page renderer uses; `pc` in
 * the page link is handed to the player as its contact id). Every other video (a file, HLS, an approved YouTube/Vimeo/Wistia link) goes to the player below, unchanged.
 * The address is only trusted when it is on this site; the iframe is set after the page is shown in the browser, so the server HTML and the first browser render agree.
 */
export function VideoPlayer(props) {
  const { page, preview } = usePage();
  const viewer = useViewer();
  const fillSlot = useTokens();
  // Same precedence as the native player: the active playlist / branching clip first, then the section's own video, then the page's. useClips is called here, once, and the result is handed
  // to the native player, so the clip this check looked at is the clip it plays (and a hook is never behind an early return).
  const clips = useClips(viewer);
  const effectiveUrl = clips.clip?.url || slotVideoSource(fillSlot(props.slotVideo), page?.video_url);
  const campaign = !preview && viewer?.type !== 'still' && !!outreachCampaignId(effectiveUrl, '');   // "still only" never plays a video, the personal player included
  const [frame, setFrame] = useState({ ready: false, src: '' });
  const videoUrl = effectiveUrl;
  useEffect(() => {
    if (!campaign) return;
    setFrame({ ready: true, src: outreachPlayerSrc(videoUrl, window.location.search, window.location.origin) || '' });
  }, [campaign, videoUrl]);
  if (campaign && (!frame.ready || frame.src)) {
    return (
      <div className="pk-video pk-video--embed" data-video-kind="campaign">
        <div className="pk-embed"><div className="pk-embed-stage">
          {frame.src ? <iframe src={frame.src} title={page?.title || 'Video'} allow="autoplay; fullscreen; clipboard-write" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : null}
        </div></div>
      </div>
    );
  }
  return <NativeVideoPlayer {...props} clips={clips} />;
}

function NativeVideoPlayer({ poster = '', slotImage = '', slotVideo = '', bakedPlay = '', clips }) {
  const { page, handlers, preview } = usePage();
  const viewer = useViewer();
  const fired = useRef(new Set());
  const ref = useRef(null);
  const [started, setStarted] = useState(false);
  // Subtitles are fetched with CORS here and played from a same-origin copy. The video itself is never put in CORS mode, so videos on any https host keep playing.
  const subtitlesUrl = safeUrl(viewer.subtitles);
  const subtitlesLink = subtitlesUrl && /^https:/i.test(subtitlesUrl) ? subtitlesUrl : '';
  const [subtitles, setSubtitles] = useState('');
  const [subtitleText, setSubtitleText] = useState('');   // the same .vtt file as text: the transcript can be built from it
  useEffect(() => {
    if (!subtitlesLink || typeof fetch !== 'function') { setSubtitles(''); setSubtitleText(''); return undefined; }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);   // a slow or unreachable captions host does not hold the request open
    let live = true; let made = '';
    fetch(subtitlesLink, { mode: 'cors', signal: controller.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('subtitles'))))
      .then(async (b) => { const text = await b.text().catch(() => ''); if (!live) return; made = URL.createObjectURL(new Blob([b], { type: 'text/vtt' })); setSubtitles(made); setSubtitleText(text.slice(0, 200000)); })
      .catch(() => { if (live) { setSubtitles(''); setSubtitleText(''); } });
    return () => { live = false; clearTimeout(timer); controller.abort(); if (made) URL.revokeObjectURL(made); };
  }, [subtitlesLink]);
  const [ctaShown, setCtaShown] = useState(false);
  // Interactive layer (timed cues, chapters, end screen, speed, branching, playlists). All of it is off unless configured.
  const userCues = useMemo(() => sanitizeCues(parseJson(viewer.cues, [])), [viewer.cues]);
  const layer = userCues.length > 0 || clips.active;
  // Transcript (VP-062): WebVTT pasted or uploaded in the editor, else the subtitles file when the owner asked for it. Off for pages that never set it.
  const transcriptItems = useMemo(() => {
    if (viewer.transcriptShow === 'no') return [];
    const own = parseVtt(viewer.transcript);
    return own.length ? own : viewer.transcriptShow === 'yes' ? parseVtt(subtitleText) : [];
  }, [viewer.transcript, viewer.transcriptShow, subtitleText]);
  const transcriptOn = transcriptItems.length > 0;
  // Quality choices (VP-068): extra renditions of the same video, one per line "720p | https://...". The page's own video is the first choice.
  const levels = useMemo(() => {
    const extra = String(viewer.qualities || '').split(/\r?\n/).slice(0, 6).map((line) => {
      const [name, ...rest] = line.split('|');
      const url = httpsMedia(rest.join('|'));
      const label = String(name || '').trim().slice(0, 20);
      return url && label && isPlayableVideo(url) ? { name: label, height: /^\d{3,4}p$/i.test(label) ? parseInt(label, 10) : 0, url } : null;
    }).filter(Boolean);
    return extra.length ? [{ name: 'Original', height: 0, url: '' }, ...extra] : [];
  }, [viewer.qualities]);
  const qualities = clips.active ? [] : qualityOptions(levels);
  const [quality, setQuality] = useState(0);
  const resume = useRef(null);
  // Lazy loading (VP-127): a video far from the screen fetches nothing (preload none) until it is near, or played. The first player on a page is assumed to be at the top.
  const videoIndex = useVideoIndex();
  const [near, setNear] = useState(false);
  useEffect(() => observeNear(ref.current, () => setNear(true)), []);
  const bar = layer || viewer.extras === 'yes' || qualities.length > 0;
  const [time, setTime] = useState(0);
  const [ended, setEnded] = useState(false);
  const [rate, setRate] = useState(1);
  const [pip, setPip] = useState(false);
  const [dismissed, setDismissed] = useState([]);
  const [reduced, setReduced] = useState(false);
  const formId = useRef('');
  const autoNext = useRef(false);
  // Each coarse event (play, 25/50/75, complete) is sent once per VISIT, not once per page load: the kinds are kept in sessionStorage next to the visit id,
  // so a reload, or a second player on the page, does not send them again (the numbers count visits that reached a step).
  const sessKey = `vp-f-${page?.id || ''}`;
  const savedKinds = () => { try { const v = JSON.parse(window.sessionStorage.getItem(sessKey) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const hasFired = (kind) => fired.current.has(kind) || savedKinds().includes(kind);
  const once = (kind, fn) => {
    if (preview || hasFired(kind)) return;
    fired.current.add(kind);
    try { window.sessionStorage.setItem(sessKey, JSON.stringify([...new Set([...savedKinds(), kind])].slice(0, 12))); } catch { /* private mode: once per page load */ }
    fn?.(kind);
  };
  const progress = useRef(newProgress());
  // Loading is not a play: an autoplayed (muted) start records nothing until the visitor interacts (see enhance/playGate.js).
  const gate = useRef(null); if (!gate.current) gate.current = createPlayGate();
  const root = useRef(null);
  const [engaged, setEngaged] = useState(false);
  const startPlay = (fn) => { const run = gate.current.play(fn); if (run) once('play', run); };
  const touch = () => {
    if (preview) return;
    ref.current?.setAttribute('data-vp-gate', 'open');   // the tracker reads this to start counting watched seconds
    setEngaged(true);
    const run = gate.current.touch(); if (run) once('play', run);
  };
  const touchRef = useRef(touch); touchRef.current = touch;
  useEffect(() => { if (!gate.current.touched) ref.current?.setAttribute('data-vp-gate', 'wait'); }, [engaged]);   // set in the browser only: the server-rendered page is unchanged
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const inside = (t) => !!(root.current && t && root.current.contains(t));
    const onGesture = (e) => { if (inside(e.target)) touchRef.current(); };
    const onFull = () => { if (inside(document.fullscreenElement || document.webkitFullscreenElement)) touchRef.current(); };
    // A click inside a cross-origin embed never reaches this page; the window loses focus to the iframe instead.
    const onBlur = () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME' && inside(a)) touchRef.current(); }, 0);
    ['pointerdown', 'keydown', 'touchstart'].forEach((n) => document.addEventListener(n, onGesture, true));
    document.addEventListener('fullscreenchange', onFull); document.addEventListener('webkitfullscreenchange', onFull);
    window.addEventListener('blur', onBlur);
    return () => {
      ['pointerdown', 'keydown', 'touchstart'].forEach((n) => document.removeEventListener(n, onGesture, true));
      document.removeEventListener('fullscreenchange', onFull); document.removeEventListener('webkitfullscreenchange', onFull);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  const tabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const pageVideo = isPlayableVideo(page?.video_url) ? page.video_url : '';
  // A picture or video link can carry a token ({{custom3}}, {{custom2}}), so every contact's personal link shows their own.
  // The result must still be a playable https video; an empty token or anything else falls back to the page video.
  const fill = useTokens();
  const baseSrc = clips.clip?.url || slotVideoSource(fill(slotVideo), page?.video_url);
  // Another video (another prospect, another page edit) starts from the beginning: nothing of the previous one carries over.
  const videoId = clips.active ? '' : baseSrc;
  const lastVideo = useRef(videoId);
  useEffect(() => {
    if (lastVideo.current === videoId) return;
    lastVideo.current = videoId;
    if (clips.active) return;
    setStarted(false); setEnded(false); setTime(0); setCtaShown(false); setMediaError(false);
  }, [videoId]);   // eslint-disable-line react-hooks/exhaustive-deps
  // A video file that cannot load or play (a broken link, a format the browser cannot read) says so and offers the link, instead of staying silent.
  const [mediaError, setMediaError] = useState(false);
  // The browser may have failed to load the file before the page was hydrated (the error event is then gone): read the element's own state once it is ours.
  useEffect(() => { const v = ref.current; if (v && v.error && baseSrc && !isHlsUrl(baseSrc)) setMediaError(true); }, [baseSrc]);   // eslint-disable-line react-hooks/exhaustive-deps
  const src = qualities.length && levels[quality]?.url ? levels[quality].url : baseSrc;
  // An approved YouTube / Vimeo / Wistia video plays inside this same slot (facade first, the provider's player only after play is pressed).
  const embed = useMemo(() => { const e = parseEmbed(src); return e && e.https ? e : null; }, [src]);
  const embedMeta = useMemo(() => (embed ? readEmbedMeta(src) : null), [embed, src]);
  const embedCtl = useRef(null);
  const embedTime = useRef(0);
  const embedDur = useRef(0);
  const embedWatch = useRef(null);
  const embedSeeked = useRef(false);
  // An HLS (.m3u8) playlist is attached with hls.js where the browser cannot play it itself (Safari does, natively).
  const hlsOn = isHlsUrl(src);
  const [hlsError, setHlsError] = useState('');
  useEffect(() => {
    if (!hlsOn || !ref.current) return undefined;
    let live = true; let handle = null; setHlsError('');
    attachHls(ref.current, src, { onError: (m) => { if (live) setHlsError(m); } }).then((h) => { if (live) handle = h; else h.destroy(); });
    return () => { live = false; handle?.destroy(); };
  }, [hlsOn, src]);
  const pageImage = !pageVideo && httpsMedia(page?.video_url) && IMAGE_PATH.test(pathOf(page.video_url)) ? httpsMedia(page.video_url) : '';
  // An animated cover (a GIF made in the thumbnail designer) moves over the picture until the video is played.
  // The picture the owner chose for the slot still wins over it.
  const coverUrl = safeImageUrl(viewer.cover) || '';
  const userImage = safeImageUrl(fill(slotImage)) || pageImage || coverUrl;
  const designPoster = safeImageUrl(poster) || (/^\/landing-art\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(poster) ? poster : '');
  // An embed's own picture (the one found with the video, else YouTube's) beats the design's stock picture, never the owner's own.
  const embedPicture = embed ? safeImageUrl(embedMeta?.thumbnail) || providerThumbnail(embed) : '';
  const posterUrl = (clips.clip?.poster && safeImageUrl(clips.clip.poster)) || userImage || safeImageUrl(page?.poster_url) || embedPicture || designPoster;
  const ownPicture = !!(userImage || safeImageUrl(page?.poster_url) || embedPicture);
  const still = !src && !!userImage;
  const baked = bakedPlay === true || bakedPlay === 'yes';
  const showPlay = !started && !still && !embed && (!baked || ownPicture);
  const mock = !src && !userImage;
  // Trim, start frame, subtitles, a button at a moment, and text on the video.
  const secs = (n) => { const x = Number(n); return Number.isFinite(x) && x > 0 ? Math.min(x, 86400) : 0; };
  // The start/stop window belongs to the page's own video, not to the clips of a playlist or branching video.
  const startAt = clips.active ? 0 : secs(viewer.start);
  const endAt = !clips.active && secs(viewer.end) > startAt ? secs(viewer.end) : 0;
  const frameAt = !clips.active && !ownPicture && !designPoster ? secs(viewer.posterAt) : 0;
  // A chosen start frame is a start-only fragment (an end before it would make the range invalid); the stop time is enforced while playing.
  const fragment = src && (startAt || endAt || frameAt) ? (frameAt ? `#t=${frameAt}` : `#t=${startAt}${endAt ? `,${endAt}` : ''}`) : '';
  const ctaAt = secs(viewer.ctaAt);
  const ctaOn = ctaAt > 0 && !!fill(viewer.ctaLabel) && !!(safeUrl(viewer.ctaUrl) || anchor(viewer.ctaUrl));
  const overlay = viewer.overlay ? fill(viewer.overlay) : '';
  // Before the first play the video may sit on the chosen frame: playback starts at the start time (0 included). After it reached the stop time, playing again starts over.
  const seekToStart = (v) => {
    if ((!started && frameAt) || v.currentTime < startAt) v.currentTime = startAt;   // every play stays inside the range, replays and seeks before the start too
    if (endAt && v.currentTime >= endAt - 0.05) v.currentTime = startAt;
  };
  const play = () => { touch(); if (embed) { embedCtl.current?.start?.(); return; } const v = ref.current; if (v && src) { setNear(true); seekToStart(v); void v.play?.(); } };
  const chooseQuality = (i) => { const v = ref.current; if (v) resume.current = { t: v.currentTime, play: !v.paused }; setQuality(i); };
  const fire = (kind, detail) => { if (!preview) handlers.onInteraction?.(kind, detail); };
  const mediaPlay = () => { if (embed) embedCtl.current?.play?.(); else void ref.current?.play?.(); };
  const mediaPause = () => { if (embed) embedCtl.current?.pause?.(); else ref.current?.pause?.(); };
  // ---- embedded video: the provider's events become the same play / progress / complete / watch / seek events the native player sends (plus the provider).
  const prov = embed ? { provider: embed.provider } : undefined;
  const r1 = (n) => Math.round(n * 10) / 10;
  const closeEmbedWatch = () => {
    const w = embedWatch.current; embedWatch.current = null;
    if (w && embed && w.last - w.from >= 1) fire('embed_watch', { from: r1(w.from), to: r1(w.last), provider: embed.provider });
  };
  const closeEmbedWatchRef = useRef(closeEmbedWatch); closeEmbedWatchRef.current = closeEmbedWatch;
  useEffect(() => {
    if (!embed || typeof document === 'undefined') return undefined;
    const flush = () => closeEmbedWatchRef.current();
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide, true); window.addEventListener('pagehide', flush, true);
    return () => { document.removeEventListener('visibilitychange', onHide, true); window.removeEventListener('pagehide', flush, true); flush(); };
  }, [embed?.key]);   // eslint-disable-line react-hooks/exhaustive-deps
  const embedEvents = embed ? {
    onGesture: () => touch(),
    onPlay: () => {
      setStarted(true); setEnded(false);
      startPlay(() => handlers.onPlay?.(prov));
      embedWatch.current = { from: embedTime.current, last: embedTime.current };
    },
    onPause: () => { gate.current.stop(); closeEmbedWatch(); },
    onEnded: () => {
      closeEmbedWatch(); gate.current.stop();
      if (ctaOn) setCtaShown(true);
      if (layer) setEnded(true);
      if (gate.current.touched && (!clips.active || clips.final) && completionCredited(hasFired, embedDur.current > 0)) once('complete', () => handlers.onComplete?.(prov));
    },
    onTime: (cur, duration) => {
      embedTime.current = cur; if (duration) embedDur.current = duration;
      if (!embedSeeked.current) { embedSeeked.current = true; if (startAt && cur < startAt - 0.5) { embedCtl.current?.seek(startAt); return; } }   // plays inside its start/stop range
      if (layer || transcriptOn) setTime(Math.floor(cur * 4) / 4);
      if (ctaOn && cur >= ctaAt) setCtaShown(true);
      const end = duration > 0 ? Math.min(endAt || duration, duration) : endAt;
      const walked = stepProgress(progress.current, cur, startAt, end, { hidden: tabHidden() });   // the position is always followed; milestones count only after the visitor interacted
      if (gate.current.touched) walked.forEach((k) => once(k, () => handlers.onProgress?.(k, prov)));
      if (endAt && cur >= endAt) { embedCtl.current?.pause(); closeEmbedWatch(); if (gate.current.touched && completionCredited(hasFired, end > startAt)) once('complete', () => handlers.onComplete?.(prov)); return; }
      const w = embedWatch.current;
      if (!w) embedWatch.current = { from: cur, last: cur };
      else if (cur < w.last || cur - w.last > 2.5) { closeEmbedWatch(); embedWatch.current = { from: cur, last: cur }; fire('embed_seek', { from: r1(w.last), to: r1(cur), provider: embed.provider }); }
      else { w.last = cur; if (w.last - w.from >= 15) { closeEmbedWatch(); embedWatch.current = { from: cur, last: cur }; } }
    },
  } : {};
  const cues = useMemo(() => (layer ? cuesFor({ viewerCues: userCues, viewerCtaAt: viewer.ctaAt, viewerCtaLabel: viewer.ctaLabel, viewerCtaUrl: viewer.ctaUrl }) : []), [layer, userCues, viewer.ctaAt, viewer.ctaLabel, viewer.ctaUrl]);
  useEffect(() => {
    if (!bar || typeof document === 'undefined') return;
    setReduced(prefersReducedMotion());
    setPip(pipAvailable(document, ref.current));
  }, [bar, src]);
  useEffect(() => {   // a clip chosen at the end screen starts by itself
    if (!autoNext.current) return;
    autoNext.current = false;
    setEnded(false); setTime(0); setStarted(true);
    mediaPlay();
  }, [src]);
  const seek = (t) => {
    touch();
    if (embed) {   // the provider's own player seeks; the same range rules apply
      const to = seekTarget(t, { startAt, endAt, duration: embedDur.current });
      closeEmbedWatch(); embedWatch.current = null;
      embedCtl.current?.seek(to); embedCtl.current?.play();
      setStarted(true); setEnded(false); setTime(to);
      return;
    }
    const v = ref.current;
    if (!v || !src) return;
    v.currentTime = seekTarget(t, { startAt, endAt, duration: Number.isFinite(v.duration) ? v.duration : 0 });
    setStarted(true); setEnded(false); setTime(v.currentTime);
    void v.play?.();
  };
  const scrollTo = (hash) => { try { document.querySelector(hash)?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); } catch { /* not a valid anchor */ } };
  const run = (action, cue) => {
    if (!action) return;
    fire('cue', { id: cue?.id, type: cue?.type });
    if (action.kind === 'seek') { seek(Number(action.value)); return; }
    if (action.kind === 'scroll') { const h = anchorOf(action.value); if (h) scrollTo(h); return; }
    const href = hrefOf(action);
    if (/^https:/i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
    else if (/^(mailto|tel|sms):/i.test(href)) window.location.assign(href);
  };
  const onCueCta = (cue) => { fire('cue', { id: cue.id, type: cue.type }); if (!preview) handlers.onCta?.(); };
  const live = !layer ? [] : preview ? cues.filter((c) => c.type !== 'end' && c.type !== 'chapter' && c.type !== 'form') : started ? activeCues(cues, time, { ended }).filter((c) => c.type !== 'form') : [];
  const formCue = layer && !preview && started && !ended ? activeCues(cues, time).find((c) => c.type === 'form' && !dismissed.includes(c.id)) : null;
  const formPreview = layer && preview ? cues.find((c) => c.type === 'form') : null;
  useEffect(() => { if (formCue && formId.current !== formCue.id) { formId.current = formCue.id; mediaPause(); fire('form_open', { id: formCue.id }); } }, [formCue?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // A question holds the video while it is open (like the in-video form): it pauses when the question appears, and again each time a seek back re-arms it.
  const questionCue = layer && !preview && started && !ended ? live.find((c) => c.type === 'question' && c.answer !== 'none') : null;
  const questionId = useRef('');
  useEffect(() => {
    if (!questionCue) { questionId.current = ''; return; }
    if (questionId.current === questionCue.id) return;
    questionId.current = questionCue.id;
    mediaPause();
  }, [questionCue?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // A cue counts as shown once per visit when it appears (ids only; the tracker keeps the once-per-visit list). Powers "click rate when shown".
  const shownIds = [...live.map((c) => c.id), ...(formCue ? [formCue.id] : [])].join('|');
  useEffect(() => { if (shownIds) shownIds.split('|').forEach((id) => fire('cue_shown', { id })); }, [shownIds]);   // eslint-disable-line react-hooks/exhaustive-deps
  const timedButtonShown = ctaOn && !layer && ctaShown;
  useEffect(() => { if (timedButtonShown) fire('cue_shown', { component: 'video-button' }); }, [timedButtonShown]);   // eslint-disable-line react-hooks/exhaustive-deps
  const closeForm = (id) => { setDismissed((d) => [...d, id]); mediaPlay(); };
  const submitFormCue = async (cue, fields) => {
    const meta = leadMeta('lead-generator', cueSubmission(cue.id));
    const res = await (handlers.onLead?.({ ...fields, message: `Video form: ${cue.label}` }, meta) ?? { error: 'Form is not available' });
    if (!res?.error) { fire('form_submit', { id: cue.id }); closeForm(cue.id); }
    return res;
  };
  const answerQuestion = async (cue, { answer, consent }) => {
    const lead = buildAnswerLead(cue, { answer, consent });
    if (lead.error) return lead;
    const res = await (handlers.onLead?.(lead.fields, leadMeta('lead-generator', cueSubmission(`${cue.id}:${answer}`))) ?? { error: 'Could not send. Please try again.' });
    if (res?.error) return { error: 'Could not send. Please try again.' };
    fire('answer', { id: cue.id });
    mediaPlay();   // the answer is in: keep watching
    return { ok: true };
  };
  const submissions = useRef({});
  const cueSubmission = (id) => { if (!submissions.current[id]) submissions.current[id] = makeSubmissionId(); return submissions.current[id]; };
  const chapters = layer ? chaptersOf(cues) : [];
  const endCues = ended ? cues.filter((c) => c.type === 'end') : [];
  const choose = (i) => { const to = clips.choose(i); if (to) { fire('branch', { to: to.id }); autoNext.current = true; setEnded(false); } };
  const playNext = () => { const to = clips.goto(clips.next); if (to) { fire('playlist', { to: to.id }); autoNext.current = true; } };
  const pick = (i) => { const to = clips.goto(i); if (to) { fire('playlist', { to: to.id }); autoNext.current = true; setEnded(false); } };
  const replay = () => {
    touch();
    setEnded(false); setTime(0); setDismissed([]);
    if (clips.active && clips.final && clips.restart()) { autoNext.current = true; return; }   // the end of a path starts again from the first clip
    if (embed) { embedCtl.current?.seek(startAt); embedCtl.current?.play(); return; }
    const v = ref.current; if (v) { v.currentTime = startAt; void v.play?.(); } };
  const nextTitle = clips.next >= 0 ? clips.list[clips.next]?.title : '';
  const narrow = useNarrow();
  const cueBox = layer ? <CueBox shown={live} fill={fill} Link={SafeLink} run={run} onCta={onCueCta} onAnswer={answerQuestion} preview={preview} below={narrow} /> : null;
  const video = (
    <div ref={root} className={`pk-video${mock ? ' pk-video--mock' : ''}${still ? ' pk-video--still' : ''}${embed ? ' pk-video--embed' : ''}`} data-video-kind={embed ? 'embed' : undefined}>
      {embed ? <EmbedFrame key={embed.key} embed={embed} meta={embedMeta || {}} poster={posterUrl} label={embedMeta?.title || page?.title || ''} startAt={startAt} ctlRef={embedCtl} events={embedEvents} /> : <video
        ref={ref}
        controls={!!src}
        onVolumeChange={(e) => { if (!e.currentTarget.muted && e.currentTarget.volume > 0) touch(); }}
        onPause={() => gate.current.stop()}
        playsInline
        preload={videoPreload({ index: Math.max(0, videoIndex), nearViewport: near })}
        src={src && !hlsOn ? `${fragment ? src.replace(/#t=[^#]*$/, '') : src}${fragment}` : undefined}
        poster={posterUrl || undefined}
        aria-label={still || mock ? (page?.title ? `Picture for ${page.title}` : 'Video placeholder') : (page?.title || 'Video')}
        onError={hlsOn ? () => setHlsError((m) => m || 'This video could not be played.') : () => setMediaError(true)}
        onLoadedData={() => setMediaError(false)}
        onLoadedMetadata={(e) => { const r = resume.current; if (!r) return; resume.current = null; const v = e.currentTarget; v.currentTime = Math.min(r.t, Number.isFinite(v.duration) ? v.duration : r.t); if (r.play) void v.play?.(); }}
        onPlay={(e) => { setNear(true); seekToStart(e.currentTarget); setStarted(true); setEnded(false); startPlay(() => handlers.onPlay?.()); }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (!started) return;   // a start-frame seek before play is not watching: no progress, no timed button
          if (layer || transcriptOn) setTime(Math.floor(v.currentTime * 4) / 4);
          if (ctaOn && v.currentTime >= ctaAt) setCtaShown(true);
          // Progress (25/50/75%) counts over the part that plays: from the start time to the stop time (or the end).
          const known = !!v.duration && Number.isFinite(v.duration);
          const end = known ? Math.min(endAt || v.duration, v.duration) : endAt;   // a stop time past the video's real end counts to the real end
          const walked = stepProgress(progress.current, v.currentTime, startAt, end, { hidden: tabHidden() });   // followed always, credited only after the visitor interacted
          if (gate.current.touched) walked.forEach((k) => once(k, handlers.onProgress));
          if (endAt && v.currentTime >= endAt) { v.pause(); if (gate.current.touched && completionCredited(hasFired, end > startAt)) once('complete', () => handlers.onComplete?.()); return; }
        }}
        onEnded={() => {
          gate.current.stop();
          if (ctaOn) setCtaShown(true);
          if (layer) setEnded(true);
          const len = ref.current?.duration;
          if (gate.current.touched && (!clips.active || clips.final) && completionCredited(hasFired, !!len && Number.isFinite(len))) once('complete', () => handlers.onComplete?.());
        }}
        onSeeking={() => resetProgress(progress.current)}
      >
        {subtitles ? <track kind="subtitles" src={subtitles} srcLang="en" label="Captions" default /> : null}
      </video>}
      {embed && (viewer.extras === 'yes' || levels.length > 0 || subtitlesLink) ? <p className="pk-embed-note" role="note" data-embed-note>Speed, quality, picture-in-picture and captions for this {EMBED_LABEL[embed.provider]} video use {EMBED_LABEL[embed.provider]}&apos;s own controls. Chapters, buttons and the transcript still follow the video.</p> : null}
      {hlsError ? <p className="pk-status" role="alert">{hlsError}</p> : null}
      {mediaError && !embed && !hlsOn && src ? <div className="pk-embed-error" role="alert" data-video-error><p className="pk-embed-error-title">This video can&apos;t be played here.</p><a className="pk-btn pk-btn--secondary pk-embed-error-link" href={src} target="_blank" rel="noopener noreferrer">Open the video in a new tab</a></div> : null}
      {overlay ? <span className="pk-video-overlay">{overlay}</span> : null}
      {ctaOn && !layer && (preview || ctaShown) ? <SafeLink className="pk-btn pk-btn--primary pk-video-cta" href={viewer.ctaUrl} onClick={() => { if (!preview) handlers.onCta?.(); }}>{fill(viewer.ctaLabel)}</SafeLink> : null}
      {showPlay ? <button type="button" className="pk-video-play" aria-label={src ? 'Play video' : 'Video placeholder: your video goes here'} onClick={play} tabIndex={src ? 0 : -1} /> : null}
      {mock && preview ? <span className="pk-video-label">Your video goes here</span> : null}
      {layer ? <CueLayer shown={live} fill={fill} run={run} preview={preview} form={formCue ? { cue: formCue, submit: (f) => submitFormCue(formCue, f), skip: () => closeForm(formCue.id) } : formPreview ? { cue: formPreview } : null} /> : null}
      {layer && !narrow ? cueBox : null}
      {layer && ended ? <EndScreen cues={endCues} choices={clips.choices} hasNext={clips.next >= 0} nextTitle={nextTitle} fill={fill} Link={SafeLink} run={run} onCta={onCueCta} onChoose={choose} onNext={playNext} onReplay={replay} /> : null}
    </div>
  );
  const transcript = transcriptOn ? <Transcript items={transcriptItems} active={started ? activeTranscriptIndex(transcriptItems, time) : -1} onSeek={(t) => { fire('transcript', { at: Math.round(t) }); seek(t); }} fill={fill} /> : null;
  if (!bar) return transcript ? <>{video}{transcript}</> : video;
  return (
    <>
      {video}
      {narrow ? cueBox : null}
      <PlayerBar
        chapters={chapters} current={currentChapter(chapters, time)} onSeek={(c) => { fire('chapter', { id: c.id }); seek(c.start); }} fill={fill}
        qualities={embed ? [] : qualities} quality={quality} onQuality={chooseQuality}
        speed={(layer || viewer.extras === 'yes') && !!src && !still && !embed} rate={rate} onRate={(r) => { setRate(r); if (ref.current) { ref.current.defaultPlaybackRate = r; ref.current.playbackRate = r; } }}
        pip={pip && !!src && !embed} onPip={() => { void togglePip(ref.current); }}
        list={clips.mode === 'playlist' ? clips.list : []} index={clips.index} onPick={pick}
      />
      {transcript}
    </>
  );
}

const DEFAULT_FIELDS = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'email', label: 'Email', type: 'email', required: true },
];

/** One page-wide claim so only one gate opens when several forms have it switched on. */
let gateOwner = null;

// A form is "advanced" only when it uses steps, conditional boxes or a qualification question. Every other form renders as it always did.
const isAdvanced = (fields, o) => !!o.qualification || fields.some((f) => Number(f.step) > 1 || (f.showIf && f.showIf.key));

/** The form's boxes in the shape formRules.js validates (dropdown choices as {label,value}, rules as {key,op,value}). */
export function advancedFields(fields, o = {}) {
  const base = fields.map((f) => ({
    ...f,
    options: f.type === 'select' ? (Array.isArray(f.options) ? f.options : parseChoices(f.options).map((c) => ({ label: c, value: c }))) : undefined,   // questions from the "Form and scoring" panel already carry {label,value}
    showIf: f.showIf && f.showIf.key && f.showIf.op ? { key: String(f.showIf.key), op: f.showIf.op, value: f.showIf.op === 'in' && typeof f.showIf.value === 'string' ? f.showIf.value.split(',') : f.showIf.value } : undefined,
    required: fieldRequired(f, o.kind),
  }));
  const preset = QUALIFICATION_PRESETS[o.qualification];
  if (preset && !base.some((f) => f.key === preset.key)) base.push({ ...preset, step: Math.max(1, ...base.map((f) => Number(f.step) || 1)) });
  return normalizeFields(base);
}

export { leadErrorText };

function LeadFormBody({ title, subtitle, submitLabel = 'Send', successMessage = 'Thanks!', privacy, fields: ownFields = DEFAULT_FIELDS, o, onDone }) {
  const { handlers, preview, tokens, page } = usePage();
  // Questions chosen in the "Form and scoring" panel are asked after the form's own boxes, unless the form already asks that key. Pages with none render as before.
  const fields = useMemo(() => (o.kind === 'personalizer' ? ownFields : withQualification(ownFields, page?.qualification ?? page?.config?.qualification)), [ownFields, o.kind, page?.qualification, page?.config?.qualification]);
  const t = useTokens();
  const [state, setState] = useState({ status: 'idle', error: '' });
  const root = useFormSettings();
  const [picked, setPicked] = useState(null);   // the plan chosen by a conversion action rule once the visitor has sent the form
  const plan = picked || afterSubmitPlan(o, root);
  const advanced = isAdvanced(fields, o) || fields !== ownFields;
  const defs = useMemo(() => (advanced ? advancedFields(fields, o) : []), [advanced, fields, o]);
  const typeOf = Object.fromEntries(fields.map((f) => [f.key, f.type]));
  const [typed, setTyped] = useState({});
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const submissionId = useRef('');
  const formEl = useRef(null);
  const honeypot = useRef(null);
  const [consent, setConsent] = useState(false);
  const consentNotice = String(page?.consent?.notice ?? page?.config?.consent?.notice ?? '').trim();
  const valueOf = (f) => (typed[f.key] !== undefined ? typed[f.key] : prefillFor(f.key, tokens) || '');
  const answers = Object.fromEntries(defs.map((f) => [f.key, valueOf(f)]));
  // Boxes the personal link already answers (name, company...) are not asked again; their values still go in the submission.
  const known = new Set(profileFields(fields, tokens).known.map((k) => k.key));
  const steps = advanced ? stepsOf(defs, answers).map((s) => ({ ...s, fields: s.fields.filter((f) => !known.has(f.key)) })).filter((s) => s.fields.length).map((s, i) => ({ ...s, index: i })) : [];
  const at = Math.min(step, Math.max(0, steps.length - 1));
  useEffect(() => { if (state.status === 'done' && plan.action === 'scroll') { try { document.querySelector(plan.url)?.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); } catch { /* no such section */ } } }, [state.status]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (state.status === 'done') {
    const thanks = /\{\{\s*name\s*\}\}/.test(successMessage || '') ? thankYouText(successMessage, tokens) : successMessage;
    return (
      <div className="pk-form pk-form--done">
        <p className="pk-thanks">{t(thanks) || 'Thanks!'}</p>
        {plan.action === 'button' && safeUrl(plan.url) ? <a className="pk-btn pk-btn--primary" href={safeUrl(plan.url)} target="_blank" rel="noopener noreferrer" data-booking-fallback>{plan.text}</a> : null}
        {plan.action === 'button' && plan.embed ? <BookingEmbed url={plan.url} title={plan.text || 'Book a time'} /> : null}
      </div>
    );
  }
  const finish = async (data, sendFields) => {
    if (state.status === 'sending') return;   // double click while the first send is pending
    setState({ status: 'sending', error: '' });
    // Saved the way the timeline's List Builder / Lead Generator saves: answers keyed by the box tokens, with the form's kind.
    if (!submissionId.current) submissionId.current = makeSubmissionId();
    const kind = leadKindFor(o.kind);
    const meta = { ...leadMeta(kind, submissionId.current), ...(honeypot.current?.value ? { honeypot: honeypot.current.value } : {}), ...(consentNotice ? { consent } : {}) };
    const answerMap = Object.fromEntries(sendFields.map((f) => [f.key, String(data[f.key] ?? '')]));
    const res = await (handlers.onLead?.(tokenAnswers(sendFields, data), meta) ?? { error: 'Form is not available' });
    if (res?.error) { setState({ status: 'idle', error: leadErrorText(res) }); return; }
    const chosen = afterSubmitPlan(o, root, answerMap);
    setPicked(chosen);
    setState({ status: 'done', error: '' });
    if (o.kind === 'personalizer' && personalizePage(tokenAnswers(sendFields, data))) return;
    const go = chosen.action === 'redirect' ? safeUrl(chosen.url) : '';
    if (go && /^https:/i.test(go)) setTimeout(() => { try { window.location.assign(go); } catch { /* the thank-you message stays */ } }, 1500);
    onDone?.(data);
  };
  const onSubmit = async (e) => {
    e.preventDefault();
    if (preview) { setState({ status: 'idle', error: 'Preview only: nothing is sent.' }); return; }
    if (state.status === 'sending') return;
    if (consentNotice && !consent) { setState({ status: 'idle', error: leadErrorText({ code: 'CONSENT' }) }); return; }
    if (advanced) {
      if (at < steps.length - 1) { next(); return; }
      const all = validateAnswers(defs, answers);
      if (!all.ok) {
        setErrors(all.errors);
        const bad = steps.find((s) => s.fields.some((f) => all.errors[f.key]));
        if (bad) setStep(bad.index);
        return;
      }
      setErrors({});
      await finish(all.clean, defs);
      return;
    }
    const data = {};
    new FormData(e.currentTarget).forEach((v, k) => { if (k !== 'website' && k !== 'pk-consent') data[k] = String(v); });
    known.forEach((k) => { data[k] = prefillFor(k, tokens); });   // boxes the personal link answered are not shown but are still sent
    await finish(data, fields);
  };
  const next = () => {
    const res = validateAnswers(defs, answers, { onlyStep: steps[at].step });
    setErrors(res.errors);
    if (!res.ok) { setTimeout(() => formEl.current?.querySelector?.('[aria-invalid="true"]')?.focus?.(), 0); return; }
    setStep(at + 1);
    setTimeout(() => formEl.current?.querySelector?.('input, select, textarea')?.focus?.(), 0);
  };
  const boxStyle = o.boxRadius != null ? { borderRadius: `${o.boxRadius}px` } : undefined;
  const shown = advanced ? (steps[at]?.fields || []) : fields.filter((f) => !known.has(f.key));
  const last = !advanced || at >= steps.length - 1;
  return (
    <form className="pk-form" onSubmit={onSubmit} data-kind={o.kind} ref={formEl} noValidate={advanced || undefined} onInvalidCapture={(e) => setState({ status: 'idle', error: e.target.validationMessage || 'Please check this box.' })}>
      {title ? <AccentText as="h2" className="pk-form-title" text={title} /> : null}
      {subtitle ? <p className="pk-form-sub">{t(subtitle)}</p> : null}
      {o.pointer && !preview ? <PointerHint text={o.pointerText} seconds={o.pointerSeconds} /> : null}
      {advanced && steps.length > 1 ? <p className="pk-steps-progress" aria-live="polite">{`Step ${at + 1} of ${steps.length}`}</p> : null}
      {shown.map((f) => {
        if (advanced) {
          const err = errors[f.key];
          const common = { name: f.key, value: valueOf(f), onChange: (e) => setTyped((s) => ({ ...s, [f.key]: e.target.value })), style: boxStyle, 'aria-invalid': err ? 'true' : undefined, 'aria-describedby': err ? `${f.key}-err` : undefined, 'aria-required': f.required || undefined };
          if (f.type === 'checkbox') {
            return (
              <label key={f.key} className="pk-field pk-field--check" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" name={f.key} checked={['true', 'yes', 'on', '1'].includes(String(valueOf(f)).toLowerCase())} onChange={(e) => setTyped((s) => ({ ...s, [f.key]: e.target.checked ? 'yes' : '' }))} aria-invalid={err ? 'true' : undefined} aria-describedby={err ? `${f.key}-err` : undefined} aria-required={f.required || undefined} />
                <span>{t(f.label)}</span>
                {err ? <span className="pk-field-err" id={`${f.key}-err`} role="alert">{err}</span> : null}
              </label>
            );
          }
          return (
            <label key={f.key} className="pk-field">
              <span className="pk-sr">{f.label}</span>
              {f.type === 'select'
                ? <select {...common}><option value="" disabled>{t(f.placeholder || f.label)}</option>{f.options.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
                : f.type === 'textarea'
                  ? <textarea {...common} rows={3} placeholder={t(f.placeholder || f.label)} maxLength={2000} />
                  : <input {...common} type={['email', 'tel', 'number', 'date'].includes(typeOf[f.key]) ? typeOf[f.key] : 'text'} placeholder={t(f.placeholder || f.label)} maxLength={2000} />}
              {err ? <span className="pk-field-err" id={`${f.key}-err`} role="alert">{err}</span> : null}
            </label>
          );
        }
        const required = fieldRequired(f, o.kind);
        return (
          <label key={f.key} className="pk-field">
            <span className="pk-sr">{f.label}</span>
            {f.type === 'select'
              ? (
                <select name={f.key} required={required} defaultValue="" style={boxStyle}>
                  <option value="" disabled>{t(f.placeholder || f.label)}</option>
                  {parseChoices(f.options).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )
              : f.type === 'textarea'
              ? <textarea name={f.key} rows={3} required={required} placeholder={t(f.placeholder || f.label)} defaultValue={prefillFor(f.key, tokens) || ''} maxLength={2000} style={boxStyle} />
              : <input name={f.key} type={['text', 'email', 'tel', 'number', 'date'].includes(f.type) ? f.type : 'text'} required={required} placeholder={t(f.placeholder || f.label)} defaultValue={prefillFor(f.key, tokens) || ''} maxLength={2000} style={boxStyle} />}
          </label>
        );
      })}
      <div aria-hidden="true" style={HONEYPOT_STYLE}><input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></div>
      {consentNotice && last ? (
        <label className="pk-field pk-field--check" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" name="pk-consent" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{consentNotice}</span>
        </label>
      ) : null}
      {!advanced
        ? <button type="submit" className="pk-btn pk-btn--primary" disabled={state.status === 'sending'} style={o.buttonColor ? { background: o.buttonColor, borderColor: o.buttonColor } : undefined}>{t(submitLabel)}</button>
        : (
          <div className="pk-step-nav">
            {at > 0 ? <button type="button" className="pk-btn pk-btn--secondary" onClick={() => { setErrors({}); setStep(at - 1); }}>Back</button> : null}
            {last
              ? <button key="send" type="submit" className="pk-btn pk-btn--primary" disabled={state.status === 'sending'} style={o.buttonColor ? { background: o.buttonColor, borderColor: o.buttonColor } : undefined}>{t(submitLabel)}</button>
              : <button key="next" type="button" className="pk-btn pk-btn--primary" onClick={next} style={o.buttonColor ? { background: o.buttonColor, borderColor: o.buttonColor } : undefined}>Next</button>}
          </div>
        )}
      <p className="pk-status" role="status">{state.error}</p>
      {privacy || o.privacyLink ? <p className="pk-privacy">{privacy ? t(privacy) : null}{privacy && o.privacyLink ? ' ' : null}{o.privacyLink ? <a href={o.privacyLink} target="_blank" rel="noopener noreferrer">{o.privacyLinkText}</a> : null}</p> : null}
    </form>
  );
}

/** The design's own form, shown full screen before the page is used (once per visitor). Public page only. */
function FormGate(props) {
  const { page, preview } = usePage();
  const { o } = props;
  const [open, setOpen] = useState(false);
  const token = useRef({}).current;
  useEffect(() => {
    if (preview || !page?.id || typeof document === 'undefined') return undefined;
    if (!o.askEveryVisit && gateSeen(page.id)) return undefined;
    if (gateOwner && gateOwner !== token) return undefined;
    gateOwner = token; setOpen(true);
    return () => { if (gateOwner === token) gateOwner = null; };
  }, [preview, page?.id, o.askEveryVisit, token]);
  if (!open || typeof document === 'undefined') return null;
  const close = () => { if (!o.askEveryVisit) markGateSeen(page.id); setOpen(false); };
  const themed = document.querySelector('.pk-page');
  return createPortal(
    <div className={themed?.className || 'pk-page'} data-pk-gate="1" role="dialog" aria-modal="true" aria-label={props.title || 'Sign up'}
      ref={(el) => { if (el && themed) el.style.cssText = `${themed.style.cssText};position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;min-height:0;background:rgba(8,12,24,.78);overflow:auto;padding:16px`; }}>
      <div className="pk-gate-card" style={{ background: 'var(--pk-bg, #fff)', color: 'var(--pk-ink, inherit)', borderRadius: 18, padding: 20, width: 'min(460px, 100%)', boxShadow: '0 20px 60px rgba(0,0,0,.45)', position: 'relative' }}>
        <LeadFormBody {...props} o={{ ...o, gate: false }} onDone={() => setTimeout(close, 1600)} />
        {o.skip ? <button type="button" className="pk-gate-skip" onClick={close} style={{ marginTop: 10, background: 'none', border: 0, color: 'inherit', opacity: 0.75, cursor: 'pointer', textDecoration: 'underline', font: 'inherit' }}>{o.skipText}</button> : null}
      </div>
    </div>,
    document.body,
  );
}

/** The form every design uses. `options` adds the List Builder / Lead Generator features (see formOptions.jsx). */
export function LeadForm({ options, ...props }) {
  const o = useMemo(() => normalizeOptions(options), [options]);
  return (
    <>
      <LeadFormBody {...props} o={o} />
      {o.gate ? <FormGate {...props} o={o} /> : null}
      {hasTracking(o) ? <PixelLoader config={o} /> : null}
    </>
  );
}

// In-page anchors (#lead, #contact...) are safe and let buttons scroll to a section.
const anchor = (v) => (/^#[a-z0-9_-]{1,40}$/i.test(String(v || '').trim()) ? String(v).trim() : '');

export function SafeLink({ href, children, className, onClick }) {
  const url = safeUrl(href) || anchor(href);
  if (!url) return null;
  const external = /^https?:/i.test(url);
  return <a className={className} href={url} onClick={onClick} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>;
}

export function Icon({ name, className = 'pk-ico' }) {
  const d = ICON_PATHS[name];
  if (!d) return null;
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

const asList = (v) => (Array.isArray(v) ? v : []);
const split = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

/** An email box that records a lead through the page's normal lead handler. */
export function EmailSignup({ placeholder = 'Enter your email', label = 'Subscribe', source = '', className = '' }) {
  const { handlers, preview, page } = usePage();
  const t = useTokens();
  const thanks = useThanks();
  const [state, setState] = useState({ status: 'idle', error: '' });
  const [consent, setConsent] = useState(false);
  const submissionId = useRef('');   // one id per box, so a double click or a retry after a lost answer stores one lead
  const consentNotice = String(page?.consent?.notice ?? page?.config?.consent?.notice ?? '').trim();
  if (state.status === 'done') return <p className="pk-thanks">{t(thanks) || 'Thanks!'}</p>;
  const onSubmit = async (e) => {
    e.preventDefault();
    if (preview) { setState({ status: 'idle', error: 'Preview only: nothing is sent.' }); return; }
    if (state.status === 'sending') return;
    if (consentNotice && !consent) { setState({ status: 'idle', error: leadErrorText({ code: 'CONSENT' }) }); return; }
    const form = new FormData(e.currentTarget);
    const email = form.get('email');
    const trap = String(form.get('website') || '');
    setState({ status: 'sending', error: '' });
    if (!submissionId.current) submissionId.current = makeSubmissionId();
    const meta = { kind: 'lead-form', submissionId: submissionId.current, ...(trap ? { honeypot: trap } : {}), ...(consentNotice ? { consent } : {}) };
    const res = await (handlers.onLead?.({ email: String(email || ''), message: `Signed up: ${source}` }, meta) ?? { error: 'Form is not available' });
    setState(res?.error ? { status: 'idle', error: leadErrorText(res) } : { status: 'done', error: '' });
  };
  return (
    <form className={`pk-mini ${className}`} onSubmit={onSubmit}>
      <label className="pk-mini-field"><span className="pk-sr">Email</span><input name="email" type="email" required maxLength={200} placeholder={t(placeholder)} /></label>
      <div aria-hidden="true" style={HONEYPOT_STYLE}><input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></div>
      {consentNotice ? (
        <label className="pk-field pk-field--check" style={{ display: 'flex', gap: 8, alignItems: 'center', flexBasis: '100%' }}>
          <input type="checkbox" name="pk-consent" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{consentNotice}</span>
        </label>
      ) : null}
      <button type="submit" className="pk-btn pk-btn--primary" disabled={state.status === 'sending'}>{t(label)}</button>
      <span className="pk-status" role="status">{state.error}</span>
    </form>
  );
}

/* ---------- page sections ---------- */

/**
 * A logo imported from the owner's approved business profile (VP-023): drawn through an <img> only (an SVG is never inline), at its own shape (never stretched),
 * no taller than the slot allows, on a backing chip when the logo and the background would not contrast. A picture that fails to load is dropped (`onFail`), so the
 * page never shows a broken image and the business name shows as text instead.
 */
function LogoImg({ src, alt, w, h, max, maxW, backing, onFail, className = '' }) {
  const url = safeImageUrl(src);
  if (!url) return null;
  const mh = Math.max(16, Math.min(160, Number(max) || 40)); const mw = Math.max(16, Math.min(320, Number(maxW) || 200));
  const W = Math.round(Number(w)) || 0; const H = Math.round(Number(h)) || 0;
  const img = <img className={`pk-logo-img ${className}`.trim()} src={url} alt={alt} {...(W && H ? { width: W, height: H } : {})} decoding="async" data-logo-img style={{ width: 'auto', height: 'auto', maxHeight: mh, maxWidth: mw, objectFit: 'contain', borderRadius: 0, ...(W && H ? { aspectRatio: `${W} / ${H}` } : {}) }} onError={onFail} />;
  return ['light', 'dark'].includes(backing) ? <span className={`pk-logo-chip pk-logo-chip--${backing}`} data-logo-backing={backing}>{img}</span> : img;
}

export function NavBar({ brand, logo, logoAlt, logoW, logoH, logoMax, logoMaxW, logoBacking, logoMode, links, loginLabel, loginUrl, ctaLabel }) {
  const t = useTokens();
  const [failed, setFailed] = useState(false);
  const filledLogo = t(logo);   // {{companylogo}} is filled from the contact; an empty or unsafe result shows no image
  const logoUrl = safeImageUrl(filledLogo) || (/^\/landing-art\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(filledLogo) ? filledLogo : '');
  const imported = !!(logoUrl && (logoAlt || logoMax) && safeImageUrl(logoUrl));   // an imported logo carries its own alt text and size limit; a bare address keeps the design's 34px square
  const name = t(brand);
  const showLogo = imported && !failed;
  const logoOnly = showLogo && logoMode === 'logo';
  return (
    <nav className="pk-nav" aria-label="Site">
      <a className="pk-brand" href="#top" {...(showLogo ? { 'data-brand-logo': 'yes' } : {})}>
        {imported ? (showLogo ? <LogoImg src={logoUrl} alt={t(logoAlt) || name} w={logoW} h={logoH} max={logoMax} maxW={logoMaxW} backing={logoBacking} onFail={() => setFailed(true)} /> : null) : (logoUrl ? <img src={logoUrl} alt="" width="34" height="34" /> : null)}
        <span {...(showLogo ? { 'aria-hidden': 'true' } : {})} className={logoOnly ? 'pk-sr' : undefined}>{name}</span>
      </a>
      <ul className="pk-nav-links">
        {asList(links).map((l, i) => (
          <li key={i}>{safeUrl(l.url) ? <SafeLink href={l.url}>{t(l.label)}</SafeLink> : <span>{t(l.label)}</span>}</li>
        ))}
      </ul>
      <div className="pk-nav-right">
        {loginLabel ? (safeUrl(loginUrl) ? <SafeLink className="pk-nav-login" href={loginUrl}>{t(loginLabel)}</SafeLink> : <span className="pk-nav-login">{t(loginLabel)}</span>) : null}
        {ctaLabel ? <a className="pk-btn pk-btn--primary pk-nav-cta" href="#lead">{t(ctaLabel)}</a> : null}
      </div>
    </nav>
  );
}

const cssImage = (v) => {
  const u = safeImageUrl(v) || (/^\/landing-art\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(String(v || '')) ? String(v) : '');
  // Never let quotes, brackets, backslashes or spaces anywhere near a style value.
  return u && !/["'()\\\s<>]/.test(u) ? `url(${JSON.stringify(u)})` : '';
};

export function Hero({ variant = 'copy-video-form', logo, logoAlt, logoW, logoH, logoMax, logoMaxW, logoBacking, background, eyebrow, headline, subhead, bullets, chip, photo, slotImage, slotVideo, bakedPlay, formOptions, formTitle, formSubtitle, submitLabel, formFields, privacy, buttons, showForm = 'yes' }) {
  const t = useTokens();
  const fields = asList(formFields).filter((f) => f.key && f.label).map((f) => ({ ...f, key: String(f.key).replace(/[^a-z0-9_]/gi, '').toLowerCase() }));
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <header className={`pk-hero pk-hero--${variant}`} id="top" style={cssImage(background) ? { '--pk-hero-bg': cssImage(background) } : undefined}>
      <div className="pk-hero-copy">
        {logo && !logoFailed ? <p className="pk-hero-logo"><LogoImg src={t(logo)} alt={t(logoAlt) || ''} w={logoW} h={logoH} max={logoMax} maxW={logoMaxW} backing={logoBacking} onFail={() => setLogoFailed(true)} /></p> : null}
        {eyebrow ? <span className="pk-eyebrow">{t(eyebrow)}</span> : null}
        <AccentText as="h1" className="pk-headline" text={headline} />
        {subhead ? <p className="pk-subhead">{t(subhead)}</p> : null}
        {asList(bullets).length ? <ul className="pk-bullets">{asList(bullets).map((b, i) => <li key={i}>{t(b.text)}</li>)}</ul> : null}
        {asList(buttons).length ? <div className="pk-actions">{asList(buttons).map((b, i) => <SafeLink key={i} className={`pk-btn pk-btn--${b.style === 'primary' ? 'primary' : 'secondary'}`} href={buttonHref(b)}>{t(b.label)}</SafeLink>)}</div> : null}
        <ButtonBookingEmbeds buttons={buttons} />
      </div>
      <div className="pk-hero-video" id="video">
        <VideoPlayer poster={photo} slotImage={slotImage} slotVideo={slotVideo} bakedPlay={bakedPlay} />
        {chip ? <div className="pk-chip">{t(chip)}</div> : null}
      </div>
      {showForm === 'yes' ? <div className="pk-hero-form" id="lead"><LeadForm options={formOptions} title={formTitle} subtitle={formSubtitle} submitLabel={submitLabel} privacy={privacy} fields={fields.length ? fields : undefined} /></div> : null}
    </header>
  );
}

export function Strip({ kind = 'logos', title, items }) {
  const t = useTokens();
  return (
    <section className={`pk-strip pk-strip--${kind}`}>
      {title ? <p className="pk-strip-title">{t(title)}</p> : null}
      <ul className="pk-strip-row">
        {asList(items).map((it, i) => (
          <li key={i} className="pk-strip-item">
            {kind === 'benefits' ? <>{imgUrl(it.image) ? <img className="pk-strip-photo" src={imgUrl(it.image)} alt="" loading="lazy" /> : null}<Icon name={it.icon} className="pk-ico pk-ico--lg" /><span><b>{t(it.title)}</b>{it.text ? <small>{t(it.text)}</small> : null}</span></>
              : kind === 'stats' ? <><b className="pk-stat-value">{t(it.value)}</b><span>{t(it.title)}</span></>
                : <span className="pk-logo-word">{t(it.title)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Band({ title, text, buttonLabel, placeholder, social, tagline, brand }) {
  const t = useTokens();
  return (
    <section className="pk-band">
      <div className="pk-band-in">
        {tagline || brand ? <div className="pk-band-brand">{brand ? <b>{t(brand)}</b> : null}{tagline ? <span>{t(tagline)}</span> : null}</div> : null}
        <div className="pk-band-text"><b>{t(title)}</b>{text ? <span>{t(text)}</span> : null}</div>
        <EmailSignup placeholder={placeholder} label={buttonLabel || 'Subscribe'} source={title} className="pk-mini--band" />
        {social ? <p className="pk-social">{t(social)}</p> : null}
      </div>
    </section>
  );
}

/** A contact form band with any number of fields (name, email, company, message...). */
export function ContactBand({ eyebrow, title, text, fields, submitLabel, successMessage, formOptions }) {
  const t = useTokens();
  return (
    <section className="pk-band pk-band--contact" id="contact">
      <div className="pk-band-in pk-band-in--contact">
        <div className="pk-band-text">{eyebrow ? <small className="pk-eyebrow-plain">{t(eyebrow)}</small> : null}<b>{t(title)}</b>{text ? <span>{t(text)}</span> : null}</div>
        <LeadForm options={formOptions} submitLabel={submitLabel || 'Contact us'} successMessage={successMessage} fields={asList(fields).filter((f) => f.key && f.label)} />
      </div>
    </section>
  );
}

export function Footer({ text, links, logo, logoAlt, logoW, logoH, logoMax, logoMaxW, logoBacking }) {
  const t = useTokens();
  const [failed, setFailed] = useState(false);
  return (
    <footer className="pk-footer">
      {logo && !failed ? <p className="pk-footer-logo"><LogoImg src={t(logo)} alt={t(logoAlt) || ''} w={logoW} h={logoH} max={logoMax} maxW={logoMaxW} backing={logoBacking} onFail={() => setFailed(true)} /></p> : null}
      {text ? <p>{t(text)}</p> : null}
      <ul>{asList(links).map((l, i) => <li key={i}>{safeUrl(l.url) ? <SafeLink href={l.url}>{t(l.label)}</SafeLink> : <span>{t(l.label)}</span>}</li>)}</ul>
    </footer>
  );
}

export function TextBlock({ eyebrow, title, text, align = 'center' }) {
  const t = useTokens();
  return (
    <section className={`pk-textblock pk-textblock--${align}`}>
      {eyebrow ? <span className="pk-eyebrow-plain">{t(eyebrow)}</span> : null}
      {title ? <AccentText as="h2" className="pk-h2" text={title} /> : null}
      {text ? <p className="pk-lede">{t(text)}</p> : null}
    </section>
  );
}

/* ---------- cards (live inside a Grid) ---------- */

const imgUrl = (v) => safeImageUrl(v) || (/^\/landing-art\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(String(v || '')) ? String(v) : '');

const span = (n) => ({ '--pk-span': Math.max(1, Math.min(6, Number(n) || 1)) });

export function CardShell({ children, columns, tone, className = '' }) {
  return <article className={`pk-card pk-card--${tone || 'plain'} ${className}`} style={span(columns)}>{children}</article>;
}

export function LeadMagnetCard({ columns, tag, title, text, cover, buttonLabel, placeholder }) {
  const t = useTokens();
  return (
    <CardShell columns={columns} className="pk-card--magnet">
      <div className="pk-book" aria-hidden="true"><b>{t(cover || title)}</b></div>
      <div className="pk-magnet-body">
        {tag ? <span className="pk-tag">{t(tag)}</span> : null}
        <h3 className="pk-card-title">{t(title)}</h3>
        {text ? <p className="pk-card-text">{t(text)}</p> : null}
        <EmailSignup placeholder={placeholder} label={buttonLabel || 'Send it to me'} source={title} />
      </div>
    </CardShell>
  );
}

export function TableCard({ columns, title, windowTitle, windowSubtitle, sidebar, kpis, headings, rows }) {
  const t = useTokens();
  const heads = split(headings);
  const body = (
    <>
      {asList(kpis).length ? <div className="pk-kpis">{asList(kpis).map((k, i) => <div key={i} className="pk-kpi-cell"><b>{t(k.value)}</b><span>{t(k.label)}</span></div>)}</div> : null}
      <div className="pk-table" role="table">
        {heads.length ? <div className="pk-tr pk-tr--head" role="row">{heads.map((h, i) => <span key={i} role="columnheader">{h}</span>)}</div> : null}
        {asList(rows).map((r, i) => (
          <div key={i} className="pk-tr" role="row">
            <span className="pk-td-who" role="cell"><i className="pk-dot" aria-hidden="true">{String(r.name || '?').slice(0, 1).toUpperCase()}</i><b>{t(r.name)}</b></span>
            {r.col2 ? <span role="cell">{t(r.col2)}</span> : null}{r.col3 ? <span role="cell">{t(r.col3)}</span> : null}
            {r.tag ? <span className="pk-pill" role="cell">{t(r.tag)}</span> : null}
          </div>
        ))}
      </div>
    </>
  );
  return (
    <CardShell columns={columns} className="pk-card--table">
      {windowTitle || asList(sidebar).length ? (
        <div className="pk-win">
          <div className="pk-win-bar"><span className="pk-win-dots"><i /><i /><i /></span>{windowTitle ? <b>{t(windowTitle)}</b> : null}{windowSubtitle ? <small>{t(windowSubtitle)}</small> : null}</div>
          <div className="pk-win-body">
            <ul className="pk-win-side">{asList(sidebar).map((s, i) => <li key={i} className={i === 0 ? 'is-on' : ''}>{t(s.label)}</li>)}</ul>
            <div>{body}</div>
          </div>
        </div>
      ) : <>{title ? <h3 className="pk-card-title">{t(title)}</h3> : null}{body}</>}
    </CardShell>
  );
}

export function StatsCard({ columns, title, items }) {
  const t = useTokens();
  return (
    <CardShell columns={columns} className="pk-card--stats">
      {title ? <h3 className="pk-card-title">{t(title)}</h3> : null}
      <div className="pk-stats">{asList(items).map((it, i) => <div key={i} className="pk-stat">{it.icon ? <Icon name={it.icon} /> : null}<b>{t(it.value)}</b><span>{t(it.label)}</span></div>)}</div>
    </CardShell>
  );
}

export function ChecklistCard({ columns, title, text, items }) {
  const t = useTokens();
  return (
    <CardShell columns={columns}>
      <h3 className="pk-card-title">{t(title)}</h3>
      {text ? <p className="pk-card-text">{t(text)}</p> : null}
      <ul className="pk-checks">{asList(items).map((it, i) => <li key={i}><Icon name="check" className="pk-ico pk-ico--box" /><span>{t(it.label)}</span>{it.value ? <em>{t(it.value)}</em> : null}</li>)}</ul>
    </CardShell>
  );
}

export function QuoteCard({ columns, heading, quotes }) {
  const t = useTokens();
  return (
    <CardShell columns={columns} className="pk-card--quotes">
      {heading ? <h3 className="pk-card-title">{t(heading)}</h3> : null}
      {asList(quotes).map((q, i) => (
        <figure key={i} className="pk-quote">
          <blockquote>{`\u201C${t(q.text)}\u201D`}</blockquote>
          <figcaption>{imgUrl(q.avatar) ? <img className="pk-avatar" src={imgUrl(q.avatar)} alt="" loading="lazy" width="46" height="46" /> : <i className="pk-dot pk-dot--lg">{String(q.name || '?').slice(0, 1).toUpperCase()}</i>}<span><b>{t(q.name)}</b><small>{t(q.role)}</small>{q.meta ? <small className="pk-quote-meta">{t(q.meta)}</small> : null}</span></figcaption>
        </figure>
      ))}
    </CardShell>
  );
}

export function StepsCard({ columns, title, layout = 'list', items }) {
  const t = useTokens();
  return (
    <CardShell columns={columns} className={`pk-card--steps pk-steps--${layout}`}>
      {title ? <h3 className="pk-card-title">{t(title)}</h3> : null}
      <ol className="pk-steps">{asList(items).map((it, i) => <li key={i}><span className="pk-step-n">{i + 1}</span>{it.icon ? <Icon name={it.icon} className="pk-ico pk-ico--lg" /> : null}<b>{t(it.title)}</b>{it.text ? <span>{t(it.text)}</span> : null}</li>)}</ol>
    </CardShell>
  );
}

export function FeaturesCard({ columns, title, items }) {
  const t = useTokens();
  return (
    <CardShell columns={columns}>
      {title ? <h3 className="pk-card-title">{t(title)}</h3> : null}
      <ul className="pk-feats">{asList(items).map((it, i) => <li key={i}><Icon name={it.icon || 'check'} className="pk-ico pk-ico--lg" /><span><b>{t(it.title)}</b>{it.text ? <small>{t(it.text)}</small> : null}</span></li>)}</ul>
    </CardShell>
  );
}

export function FaqCard({ columns, title, items }) {
  const t = useTokens();
  return (
    <CardShell columns={columns}>
      {title ? <h3 className="pk-card-title">{t(title)}</h3> : null}
      {asList(items).map((it, i) => <details key={i} className="pk-faq"><summary>{t(it.q)}</summary><p>{t(it.a)}</p></details>)}
    </CardShell>
  );
}

export function KpiCard({ columns, title, value, note }) {
  const t = useTokens();
  return (
    <CardShell columns={columns}>
      <h3 className="pk-card-title">{t(title)}</h3>
      <b className="pk-kpi-value">{t(value)}</b>
      <svg className="pk-spark" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 52 L25 46 L50 48 L75 36 L100 40 L125 26 L150 30 L175 12 L200 4 L200 60 L0 60 Z" className="pk-spark-area" /><path d="M0 52 L25 46 L50 48 L75 36 L100 40 L125 26 L150 30 L175 12 L200 4" className="pk-spark-line" fill="none" /></svg>
      {note ? <small className="pk-card-text">{t(note)}</small> : null}
    </CardShell>
  );
}

export function ScheduleCard({ columns, title, text, month, days, time, buttonLabel , weekdays }) {
  const t = useTokens();
  return (
    <CardShell columns={columns}>
      <h3 className="pk-card-title">{t(title)}</h3>
      {text ? <p className="pk-card-text">{t(text)}</p> : null}
      {month ? <div className="pk-cal-month">{t(month)}</div> : null}
      <div className="pk-cal-grid pk-cal-head">{(split(weekdays).length === 7 ? split(weekdays) : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="pk-cal-grid">{split(days).map((d, i) => <span key={i} className={`pk-cal-day${d.startsWith('*') ? ' is-on' : ''}`}>{d.replace(/^\*/, '')}</span>)}</div>
      {time ? <div className="pk-cal-time">{t(time)}</div> : null}
      {buttonLabel ? <a className="pk-btn pk-btn--primary" href="#lead">{t(buttonLabel)}</a> : null}
    </CardShell>
  );
}

export function ButtonCard({ columns, eyebrow, title, text, buttons }) {
  const t = useTokens();
  return (
    <CardShell columns={columns}>
      {eyebrow ? <span className="pk-eyebrow-plain">{t(eyebrow)}</span> : null}
      <h3 className="pk-card-title">{t(title)}</h3>
      {text ? <p className="pk-card-text">{t(text)}</p> : null}
      <div className="pk-actions">{asList(buttons).map((b, i) => <SafeLink key={i} className={`pk-btn pk-btn--${b.style === 'primary' ? 'primary' : 'secondary'}`} href={buttonHref(b)}>{t(b.label)}</SafeLink>)}</div>
      <ButtonBookingEmbeds buttons={buttons} />
    </CardShell>
  );
}

const RATIOS = { '16/9': [1600, 900], '4/3': [1600, 1200], '1/1': [1200, 1200], '3/4': [1200, 1600], '9/16': [900, 1600], '21/9': [2100, 900] };
const pct = (v) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null; };

/** Focal point, fit and aspect ratio of a picture: class + CSS variables + the width/height that stop the page jumping while it loads. */
export function imageLook({ fit, focusX, focusY, ratio, imgWidth, imgHeight } = {}) {
  const style = {};
  const x = pct(focusX); const y = pct(focusY);
  if (x !== null) style['--pk-fx'] = `${x}%`;
  if (y !== null) style['--pk-fy'] = `${y}%`;
  if (fit === 'contain' || fit === 'cover') style['--pk-fit'] = fit;
  const dims = RATIOS[ratio] || null;
  if (dims) style['--pk-ar'] = ratio;
  const w = Number(imgWidth); const h = Number(imgHeight);
  const size = dims ? { width: dims[0], height: dims[1] } : w > 0 && h > 0 ? { width: w, height: h } : {};
  const className = dims ? ' pk-image--ratio' : Object.keys(style).length ? ' pk-image--fit' : '';
  return { className, style: Object.keys(style).length ? style : undefined, size };
}

/** Puts a page's pictures in render order so only the first is eager. */
export function ImageScope({ children }) {
  const reg = useRef(null);
  const videos = useRef(null);
  if (!reg.current) reg.current = new Map();
  if (!videos.current) videos.current = new Map();
  return <ImageRegistry.Provider value={reg.current}><VideoRegistry.Provider value={videos.current}>{children}</VideoRegistry.Provider></ImageRegistry.Provider>;
}

export function PageImage({ src: rawSrc, alt, rounded = 'yes', fit, focusX, focusY, ratio, imgWidth, imgHeight, optimise }) {
  const index = useImageIndex();
  const src = useTokens()(rawSrc);
  const url = safeImageUrl(src) || (/^\/landing-art\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(String(src || '')) ? src : '');
  if (!url) return null;
  const look = imageLook({ fit, focusX, focusY, ratio, imgWidth, imgHeight });
  const attrs = index >= 0 ? imageAttrs({ index, ...look.size }) : { loading: 'lazy', ...look.size };
  const resp = optimise === 'yes' || optimise === true ? responsiveImage(url) : null;
  return <img className={`pk-image${rounded === 'yes' ? ' pk-image--round' : ''}${look.className}`} src={resp?.src || url} {...(resp?.srcSet ? { srcSet: resp.srcSet, sizes: resp.sizes } : {})} alt={alt || ''} style={look.style} {...attrs} {...(resp?.srcSet ? { onError: (e) => { const el = e.currentTarget; if (el.getAttribute('src') !== url) { el.removeAttribute('srcset'); el.src = url; } } } : {})} />;
}

/** Text with a tick list and a button next to a picture (e.g. "See it in action" with a laptop mock-up), or a banner with a photo behind it. */
export function Showcase({ variant = 'split', title, text, bullets, buttonLabel, buttonUrl, image: rawImage, imageAlt, background, side = 'right', points, fit, focusX, focusY, ratio }) {
  const t = useTokens();
  const image = t(rawImage);
  const index = useImageIndex();
  const look = imageLook({ fit, focusX, focusY, ratio });
  const attrs = index >= 0 ? imageAttrs({ index, ...look.size }) : { loading: 'lazy', ...look.size };
  const img = safeImageUrl(image) || (/^\/landing-art\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(String(image || '')) ? image : '');
  return (
    <section className={`pk-showcase pk-showcase--${variant === 'band' ? 'band' : 'split'} pk-showcase--${side === 'left' ? 'left' : 'right'}`} style={cssImage(background) ? { '--pk-showcase-bg': cssImage(background) } : undefined}>
      <div className="pk-showcase-copy">
        {title ? <AccentText as="h2" className="pk-showcase-title" text={title} /> : null}
        {text ? <p className="pk-showcase-text">{t(text)}</p> : null}
        {asList(bullets).length ? <ul className="pk-bullets">{asList(bullets).map((b, i) => <li key={i}>{t(b.text)}</li>)}</ul> : null}
        {buttonLabel ? <SafeLink className="pk-btn pk-btn--primary pk-showcase-btn" href={buttonUrl || '#video'}>{t(buttonLabel)}</SafeLink> : null}
      </div>
      {variant === 'band' ? (
        asList(points).length ? <ul className="pk-showcase-points">{asList(points).map((b, i) => <li key={i}>{t(b.text)}</li>)}</ul> : null
      ) : img ? <div className="pk-showcase-art"><img src={img} alt={imageAlt || ''} {...attrs} {...(look.className ? { className: look.className.trim(), style: look.style } : {})} /></div> : null}
    </section>
  );
}

/** A full-width button bar (usually the last thing on a phone-style page). */
export function CtaBar({ text, label, url, icon, icons, ctaPreset }) {
  const t = useTokens();
  // A typed phone number or e-mail address (button type "Call business" / "Send email") becomes tel: / mailto:; any other value is checked as before.
  const href = (ctaPreset && ctaDestination(ctaPreset, url)) || safeUrl(url) || anchor(url) || '#lead';
  const ext = /^https?:/i.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  const social = (Array.isArray(icons) ? icons : []).filter((i) => i && ICON_PATHS[i.icon] && (safeUrl(i.url) || anchor(i.url))).slice(0, 6);
  if (!text) {
    const bar = <a className="pk-ctabar" href={href} {...ext}>{icon ? <Icon name={icon} /> : null}<span>{t(label)}</span></a>;
    if (!social.length) return bar;
    return (
      <div className="pk-ctabar pk-ctabar--social">
        <span>{t(label)}</span>
        {social.map((i, n) => <SafeLink key={n} className="pk-ctabar-social" href={i.url}><Icon name={i.icon} /><span className="pk-sr">{i.icon}</span></SafeLink>)}
      </div>
    );
  }
  return (
    <section className="pk-ctabar pk-ctabar--split">
      {icon ? <Icon name={icon} className="pk-ico pk-ico--lg" /> : null}
      <p>{t(text)}</p>
      <a className="pk-btn pk-btn--cta" href={href} {...ext}>{t(label)}</a>
    </section>
  );
}

/**
 * "#lead" buttons scroll to the hero form. Designs without a hero form keep their form in the contact band
 * (id="contact"), so those buttons fall back to it. Done on click, so no element needs a duplicate id.
 */
export function LeadAnchorFallback() {
  useEffect(() => {
    const onClick = (e) => {
      const a = e.target?.closest?.('a[href="#lead"]');
      if (!a || document.getElementById('lead')) return;
      const target = document.getElementById('contact');
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return null;
}

/**
 * A slim strip shown ONLY to someone who opened a personal link (the page knows their name or company):
 * "A personal video for Dana". Generic visitors see nothing, so a design looks exactly as designed for them.
 */
export function PersonalGreeting({ text }) {
  const t = useTokens();
  const { tokens } = usePage();
  const known = ['firstname', 'company'].some((k) => String(tokens?.[k] ?? '').trim());
  const out = known && String(text || '').trim() ? t(text) : '';
  if (!out) return null;
  return <div className="pk-greeting" role="note">{out}</div>;
}
