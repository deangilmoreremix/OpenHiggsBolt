'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { colors, semantic } from '@/shared/styles/designTokens';
import { deepDiveForStudio, relatedDeepDivesForStudio, type StudioDeepDive } from '@/data/studioDeepDives';
import { demoForStudio, formatDemoLength, type StudioDemo } from '@/data/studioDemos';

export interface HelpSource {
  id: string;
  title: string;
  url: string;
  /** Studio sources: the Academy step-by-step guide for that studio. */
  guideUrl?: string;
  kind: 'studio' | 'academy' | 'reseller' | 'app';
}
interface Msg {
  role: 'user' | 'assistant';
  content: string;
  sources?: HelpSource[];
  error?: string;
  pending?: boolean;
  /** Shown when the customer tries to ask but has no (valid) OpenAI key. */
  needsKey?: 'missing' | 'invalid';
}

const ENDPOINT = '/api/help/chat';

export const STUDIO_SUGGESTIONS: Record<string, string[]> = {
  apps: ['How do I connect Stripe to my app?', 'How do I connect Claude or ChatGPT to Netlify, Clerk and Stripe?', 'How do I connect my own domain?'],
  image: ['How do I generate an image from a prompt?', 'How many reference images can I upload?', 'Which lessons teach product photography?'],
  'brand-studio': ['How do I set up a brand?', 'How do I generate on-brand campaign assets?', 'Which lessons help me sell brand work?'],
  video: ['How do I create a video from an image?', 'What should I do if a generation fails?', 'Which lessons teach AI video ads?'],
  edit: ['How do I edit and combine clips?', 'How do I export my edit?', 'Which lessons cover assembling a finished video?'],
  audio: ['How do I make a voiceover?', 'How do I generate music or sound effects?', 'Which lessons cover voice cloning and dubbing?'],
  clipping: ['How do I turn a long video into short clips?', 'How do I choose the best clips?', 'Which lessons cover Shorts and Reels?'],
  'motion-control': ['How do I drive a character with a reference video?', 'What inputs does Motion Control need?', 'Which lessons cover camera and motion?'],
  lipsync: ['How do I lip sync a video to audio?', 'What kind of portrait works best?', 'Which lessons cover voices and dialogue?'],
  cinema: ['How do I control the camera in Cinema Studio?', 'How do I keep shots consistent?', 'Which lessons teach filmmaking?'],
  storyboard: ['How do I build a storyboard?', 'How do I turn a storyboard into video?', 'Which lessons cover storyboarding?'],
  zackd: ['How do I render a video from a template?', 'How do I change the text and media in a template?', 'Which lessons cover content production?'],
  marketing: ['How do I make a product ad?', 'How do I create several ad variations?', 'Which lessons cover selling ads to clients?'],
  'motion-director': ['How does the AI director build a film?', 'How do I use my own footage and brand?', 'Which lessons cover shots and editing?'],
  recast: ['How do I swap a person in a video?', 'What do I need to upload for Body Swap?', 'Which lessons cover consistent characters?'],
  layers: ['How do I separate or upscale image layers?', 'How do I extend an image?', 'Which lessons cover batch image workflows?'],
  workflows: ['How do I build a workflow?', 'How do I run a workflow on many inputs?', 'Which lessons cover automation?'],
  agents: ['How do I create an agent?', 'How do I chat with an agent?', 'Which lessons cover agents?'],
  'design-agent': ['How do I design with the Design Agent?', 'How do I refine a design with follow-up messages?', 'Which lessons cover designs that sell?'],
  'vfx-studio': ['How do I apply an effect to a video?', 'Which effects are available?', 'Which lessons cover motion and effects?'],
  'thumbnail-studio': ['How do I design a thumbnail?', 'How do I make a thumbnail click-worthy?', 'Which lessons cover thumbnail design?'],
  'muapi-studio': ['How do I connect my MuAPI key?', 'How do I pick a model and see its cost?', 'How do I compare two models?'],
  'smartwarmupai': ['What is SmartWarmupAI?', 'How does mailbox warmup work?', 'Does it send real email?'],
  'agentsdr': ['What is SmartAgentSDR?', 'Does it send real email and LinkedIn messages?', 'Do I sign in separately?'],
  'smartsales': ['What is SmartSales AI?', 'Do I need an API key to practise?', 'Why does Advanced AI take a while to start?'],
  'video-pages': ['How do I turn a video into a landing page?', 'How do I publish and share my page?', 'How do I see who watched my page?'],
  'ai-influencer': ['How do I create a consistent AI character?', 'How do I make content with my character?', 'Which lessons cover monetizing a character?'],
  'go-ai-viral': ['How do I plan a viral short?', 'How do I produce a batch of shorts?', 'Which lessons cover short-form content?'],
  'photo-studio': ['How do I make a product photo?', 'How do I make a portrait?', 'Which lessons cover product photography?'],
  'social-publishing': ['How do I connect a social account?', 'How do I publish a video?', 'What should I do if a publish fails?'],
  'smartdownloader': ['How do I download a video with Smart Downloader?', 'What download quality should I choose?', 'Which lessons teach using AI video clips?'],
  'video-outreach': ['How do I make a personalised video campaign?', 'How do I import my prospects from a CSV?', 'Which lessons help me find clients?'],
};
const GENERIC = ['What can I do in this studio?', 'Where do I start as a beginner?', 'How do I fix a failed generation?'];

/** Turn [S1] markers into numbered links to the matching source. */
export function linkCitations(text: string, sources: HelpSource[] = []): string {
  return text.replace(/\s?\[S(\d+)\]/g, (_m, n: string) => {
    const s = sources[Number(n) - 1];
    return s ? ` [${n}](${s.url})` : '';
  });
}
export function citedSources(text: string, sources: HelpSource[] = []): HelpSource[] {
  const ids = [...text.matchAll(/\[S(\d+)\]/g)].map((m) => Number(m[1]) - 1);
  const uniq = [...new Set(ids)].map((i) => sources[i]).filter(Boolean);
  const urls = new Set<string>();
  return uniq.filter((s) => (urls.has(s.url) ? false : (urls.add(s.url), true)));
}

type Clip = { kind: 'full' | 'demo' | 'related'; id: string; name: string; tagline: string; seconds: number; videoSrc: string; posterSrc: string };

const clipOf = (kind: Clip['kind'], v: { id: string; name: string; tagline: string; seconds: number; videoSrc: string; posterSrc: string }): Clip => ({
  kind, id: v.id, name: v.name, tagline: v.tagline, seconds: v.seconds, videoSrc: v.videoSrc, posterSrc: v.posterSrc,
});

/**
 * "Watch how to use this studio": the studio's own videos, shown at the top of the assistant only while the visitor
 * is on that studio: the full deep dive, plus the short demo when the studio has one (a switch picks between them).
 * The poster turns into the player when pressed, so nothing downloads until then.
 */
type Direction = { feature: string; steps: string[]; tip?: string; notConfirmed?: string };
type StudioStepsData = { name: string; howToSteps: string[]; featureDirections: Direction[]; advancedFeatureDirections: Direction[] };

/**
 * The studio's step-by-step directions, shown straight away with no AI call: the studio's how-to steps, then each
 * feature with its steps and tip. The data file is loaded only when the panel shows a studio.
 */
export function StudioSteps({ studioId }: { studioId: string }) {
  const [data, setData] = useState<StudioStepsData | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    import('@/data/studioSteps.json')
      .then((m) => { if (live) setData(((m.default as unknown) as Record<string, StudioStepsData>)[studioId] ?? null); })
      .catch(() => { if (live) setData(null); });
    return () => { live = false; };
  }, [studioId]);
  if (!data) return null;
  const features = [...data.featureDirections, ...data.advancedFeatureDirections];
  return (
    <section className="rounded-xl border p-3" style={{ borderColor: 'rgba(34,211,238,0.3)', background: 'rgba(34,211,238,0.05)' }} data-testid="help-studio-steps" aria-label={`How to use ${data.name}`}>
      <h3 className="text-sm font-extrabold text-white">How to use {data.name}</h3>
      {data.howToSteps.length > 0 && (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.9)' }}>
          {data.howToSteps.map((step, i) => <li key={i}>{step}</li>)}
        </ol>
      )}
      {features.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {features.map((f) => (
            <details key={f.feature} className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: 'rgba(255,255,255,0.12)' }}>
              <summary className="cursor-pointer text-xs font-bold text-white">{f.feature}</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.85)' }}>
                {f.steps.map((step, i) => <li key={i}>{step}</li>)}
              </ol>
              {f.tip && <p className="mt-2 text-[11px]" style={{ color: semantic.textSecondary }}>Tip: {f.tip}</p>}
              {f.notConfirmed && <p className="mt-1 text-[11px] italic" style={{ color: semantic.textSecondary }}>Not confirmed: {f.notConfirmed}</p>}
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

export function HowToVideo({ dive, demo, related = [] }: { dive?: StudioDeepDive; demo?: StudioDemo; related?: readonly StudioDeepDive[] }) {
  const clips: Clip[] = [dive && clipOf('full', dive), demo && clipOf('demo', demo)].filter(Boolean) as Clip[];
  const [kind, setKind] = useState<Clip['kind']>(clips[0]?.kind ?? 'full');
  const [relatedId, setRelatedId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const picked = kind === 'related' ? related.find((r) => r.id === relatedId) : undefined;
  const clip = (picked && clipOf('related', picked)) || clips.find((c) => c.kind === kind) || clips[0] || (related[0] && clipOf('related', related[0]));
  if (!clip) return null;
  const noun = clip.kind === 'demo' ? 'demo' : 'how-to';
  return (
    <div className="rounded-xl border p-2.5" style={{ borderColor: 'rgba(168,85,247,0.6)', background: 'rgba(168,85,247,0.08)' }} data-testid="help-howto-video">
      <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: '#c4b5fd' }}>
        Watch how to use {clip.name}{clip.seconds > 0 ? ` · ${formatDemoLength(clip.seconds)}` : ''}
      </p>
      {clips.length > 1 && (
        <div className="mt-2 flex gap-1.5" role="group" aria-label="Choose a video">
          {clips.map((c) => (
            <button
              key={c.kind}
              type="button"
              aria-pressed={c.kind === clip.kind}
              onClick={() => { setKind(c.kind); setRelatedId(null); setPlaying(false); }}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={c.kind === clip.kind ? { background: '#a855f7', color: '#fff' } : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }}
            >
              {c.kind === 'full' ? 'Full how-to' : 'Quick demo'} {formatDemoLength(c.seconds)}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 overflow-hidden rounded-lg bg-black" style={{ border: '1px solid rgba(168,85,247,0.6)' }}>
        {playing ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video key={clip.videoSrc} className="block aspect-video w-full bg-black" controls autoPlay playsInline poster={clip.posterSrc} aria-label={`${clip.name} ${noun} video`}>
            <source src={clip.videoSrc} type="video/mp4" />
          </video>
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Play the ${clip.name} ${noun} video`} className="relative block w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={clip.posterSrc} alt="" loading="lazy" decoding="async" className="aspect-video w-full object-cover" />
            <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/30">
              <span className="grid h-11 w-11 place-items-center rounded-full" style={{ background: colors.primary }}>
                <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="#000"><path d="M8 5v14l11-7z" /></svg>
              </span>
            </span>
          </button>
        )}
      </div>
      {related.length > 0 && (
        <div className="mt-2" data-testid="help-related-videos">
          <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: '#c4b5fd' }}>Related videos</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {related.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={clip.kind === 'related' && clip.id === r.id}
                aria-label={`Watch the ${r.name} how-to video`}
                onClick={() => { setKind('related'); setRelatedId(r.id); setPlaying(true); }}
                className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={clip.kind === 'related' && clip.id === r.id ? { background: '#a855f7', color: '#fff' } : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }}
              >
                {r.name} {formatDemoLength(r.seconds)}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug" style={{ color: 'rgba(255,255,255,0.65)' }}>
        {clip.tagline}.{' '}
        <a href={`/how-to-create#${clip.kind === "demo" ? `demo-${clip.id}` : clip.id}`} className="font-semibold underline" style={{ color: '#c4b5fd' }}>All how-to videos</a>
      </p>
    </div>
  );
}

export default function HelpAgent({
  studioId = null,
  studioLabel = null,
  onRequestApiKey,
}: {
  studioId?: string | null;
  studioLabel?: string | null;
  /** Opens the API keys modal (available inside the studio shell). */
  onRequestApiKey?: () => void;
}) {
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let off = false;
    fetch(ENDPOINT, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { available: false }))
      .then((j) => { if (!off) setAvailable(!!j.available); })
      .catch(() => !off && setAvailable(false));
    return () => { off = true; };
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }); }, [msgs]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    const history = [...msgs.filter((m) => !m.error && !m.pending), { role: 'user' as const, content: question }];
    setMsgs((m) => [...m, { role: 'user', content: question }, { role: 'assistant', content: '', pending: true }]);
    setInput('');
    setBusy(true);
    const ctl = new AbortController();
    abortRef.current = ctl;
    const patch = (fn: (m: Msg) => Msg) => setMsgs((all) => all.map((m, i) => (i === all.length - 1 ? fn(m) : m)));
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-6).map(({ role, content }) => ({ role, content })), studioId }),
      });
      if (res.status === 409) {
        patch((m) => ({ ...m, pending: false, needsKey: 'missing' }));
        return;
      }
      if (!res.ok || !res.body) {
        const msg = res.status === 429 ? 'You are asking quickly — please wait a moment and try again.' : res.status === 401 ? 'Please sign in to use the assistant.' : res.status === 403 ? 'The assistant is not included in your plan.' : 'The assistant is unavailable right now.';
        patch((m) => ({ ...m, pending: false, error: msg }));
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (.+)$/m.exec(block)?.[1];
          const raw = /^data: (.+)$/m.exec(block)?.[1];
          if (!ev || !raw) continue;
          const data = JSON.parse(raw);
          if (ev === 'sources') patch((m) => ({ ...m, sources: data }));
          else if (ev === 'delta') patch((m) => ({ ...m, content: m.content + data.text }));
          else if (ev === 'error') {
            if (data.code === 'OPENAI_KEY_INVALID') patch((m) => ({ ...m, pending: false, needsKey: 'invalid' }));
            else patch((m) => ({ ...m, error: data.message }));
          }
          else if (ev === 'done') patch((m) => ({ ...m, pending: false }));
        }
      }
      patch((m) => ({ ...m, pending: false }));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') patch((m) => ({ ...m, pending: false, error: 'Connection lost. Please try again.' }));
    } finally {
      setBusy(false);
    }
  }, [busy, msgs, studioId]);

  if (!available) return null;
  const suggestions = (studioId && STUDIO_SUGGESTIONS[studioId]) || GENERIC;
  const dive = deepDiveForStudio(studioId);
  const demo = demoForStudio(studioId);
  const related = relatedDeepDivesForStudio(studioId);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask GO AI — open the help assistant"
          className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold shadow-[0_8px_30px_rgba(0,0,0,0.6)] transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2"
          style={{ background: colors.primary, color: '#000' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
          Ask GO AI
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Ask GO AI help assistant"
          className="fixed z-[70] flex flex-col overflow-hidden border shadow-[0_20px_60px_rgba(0,0,0,0.7)] inset-0 sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:max-h-[calc(100vh-2.5rem)] sm:w-[400px] sm:rounded-2xl"
          style={{ background: '#0a0a0a', borderColor: 'var(--glass-border)' }}
          data-testid="help-agent"
        >
          <header className="flex items-center justify-between gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--glass-border)' }}>
            <div>
              <h2 className="text-sm font-extrabold text-white">Ask GO AI</h2>
              <p className="text-[11px]" style={{ color: semantic.textSecondary }}>{studioLabel ? `Help for ${studioLabel} and the whole app` : 'Help for every studio, the Academy and reseller setup'}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close help assistant" className="rounded px-2 py-1 text-xs font-semibold" style={{ color: colors.primary }}>Close</button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {(dive || demo || related.length > 0) && <HowToVideo dive={dive} demo={demo} related={related} />}
            {studioId && <StudioSteps studioId={studioId} />}
            {msgs.length === 0 && (
              <div>
                <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.85)' }}>Ask how to do anything in SmartVideo GO AI. Answers come from our studio guides and courses, and link to the page they came from.</p>
                <div className="mt-3 flex flex-col gap-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-lg border px-3 py-2 text-left text-xs font-semibold" style={{ borderColor: 'rgba(34,211,238,0.3)', color: colors.primary, background: 'rgba(34,211,238,0.06)' }}>{s}</button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : ''}>
                {m.role === 'user' ? (
                  <p className="max-w-[85%] rounded-2xl px-3 py-2 text-sm" style={{ background: 'rgba(34,211,238,0.15)', color: '#fff' }}>{m.content}</p>
                ) : (
                  <div className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.9)' }}>
                    {m.content ? (
                      <div className="help-md space-y-2 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_p]:my-1">
                        <ReactMarkdown
                          components={{ a: ({ href, children }) => <a href={href} style={{ color: colors.primary }}>{children}</a> }}
                        >
                          {linkCitations(m.content, m.sources)}
                        </ReactMarkdown>
                      </div>
                    ) : m.pending ? (
                      <span style={{ color: semantic.textSecondary }}>Thinking…</span>
                    ) : null}
                    {m.needsKey && (
                      <div className="rounded-xl border p-3" style={{ borderColor: 'rgba(34,211,238,0.3)', background: 'rgba(34,211,238,0.06)' }} data-testid="help-needs-key">
                        <p className="text-sm font-bold text-white">{m.needsKey === 'invalid' ? 'Your OpenAI key was rejected' : 'Add your OpenAI key to get an answer'}</p>
                        <p className="mt-1 text-xs leading-relaxed" style={{ color: semantic.textSecondary }}>
                          {m.needsKey === 'invalid' ? 'OpenAI did not accept the saved key. Update it in the API keys settings, then ask again.' : 'Ask GO AI runs on your own OpenAI account. Add your key in the API keys settings, then ask again.'}
                        </p>
                        {onRequestApiKey ? (
                          <button type="button" onClick={() => { setOpen(false); onRequestApiKey(); }} className="mt-2 rounded-lg px-3 py-1.5 text-xs font-bold" style={{ background: colors.primary, color: '#000' }}>Open API keys</button>
                        ) : (
                          <a href="/studio" className="mt-2 inline-block rounded-lg px-3 py-1.5 text-xs font-bold" style={{ background: colors.primary, color: '#000' }}>Go to the studio to add your key</a>
                        )}
                      </div>
                    )}
                    {m.error && <p role="alert" className="mt-1 text-xs" style={{ color: semantic.error }}>{m.error}</p>}
                    {!m.pending && !m.error && m.sources && m.sources.length > 0 && (() => {
                      const cited = citedSources(m.content, m.sources);
                      const list = cited.length ? cited : m.sources.slice(0, 3);
                      return (
                        <div className="mt-2">
                          <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: semantic.textLabel }}>{cited.length ? 'Sources' : 'Related pages'}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {list.map((s) => (
                              <React.Fragment key={s.id}>
                                <a href={s.url} className="rounded-full border px-2.5 py-1 text-[11px] font-semibold" style={{ borderColor: 'rgba(34,211,238,0.3)', color: colors.primary }}>{s.kind === 'studio' ? `Open: ${s.title}` : s.title}</a>
                                {s.guideUrl && (
                                  <a href={s.guideUrl} className="rounded-full border px-2.5 py-1 text-[11px] font-semibold" style={{ borderColor: 'rgba(168,85,247,0.4)', color: '#c4b5fd' }}>Academy guide</a>
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <form
            className="flex items-end gap-2 border-t p-3"
            style={{ borderColor: 'var(--glass-border)' }}
            onSubmit={(e) => { e.preventDefault(); void send(input); }}
          >
            <label htmlFor="help-agent-input" className="sr-only">Your question</label>
            <textarea
              id="help-agent-input"
              ref={inputRef}
              value={input}
              rows={1}
              maxLength={1500}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
              placeholder="Ask a question…"
              className="max-h-28 min-h-[40px] flex-1 resize-none rounded-lg border bg-black px-3 py-2 text-sm text-white focus:outline-none"
              style={{ borderColor: 'var(--glass-border)' }}
            />
            <button type="submit" disabled={busy || !input.trim()} className="rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40" style={{ background: colors.primary, color: '#000' }}>Send</button>
          </form>
          <p className="px-3 pb-2 text-[10px]" style={{ color: semantic.textMuted }}>Uses your own OpenAI key — usage is billed to your OpenAI account. AI answers can be wrong; check the linked page. Never paste API keys here.</p>
        </section>
      )}
    </>
  );
}
