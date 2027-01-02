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
  /** No key: the question was answered from the studio guides. These are the matching features. */
  local?: boolean;
  hits?: GuideHit[];
}

const STORE = 'askGoAi:v1';
const loadSaved = (): Msg[] => { try { return JSON.parse(sessionStorage.getItem(STORE) || '[]') as Msg[]; } catch { return []; } };
const saveMsgs = (m: Msg[]) => { try { sessionStorage.setItem(STORE, JSON.stringify(m.filter((x) => !x.pending && (x.content || x.local || x.error)).slice(-30))); } catch { /* storage unavailable */ } };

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
  voice: ['How do I clone my voice?', 'How do I design a new voice?', 'Which lessons cover voices and dialogue?'],
  microdrama: ['How do I turn an idea into a short drama?', 'Can I use my own script?', 'Which lessons cover story and shots?'],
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
  'smartreports': ['What is SmartReports?', 'How do I download an audit as PowerPoint?', 'Do I need my own API key?'],
  'smartsocial': ['What is SmartSocial?', 'Does anything post without my approval?', 'Why do I see a locked preview?'],
  'smartsales': ['What is SmartSales AI?', 'Do I need an API key to practise?', 'Why does Advanced AI take a while to start?'],
  'video-pages': ['How do I turn a video into a landing page?', 'How do I publish and share my page?', 'How do I see who watched my page?'],
  'ai-influencer': ['How do I create a consistent AI character?', 'How do I make content with my character?', 'Which lessons cover monetizing a character?'],
  'go-ai-viral': ['How do I plan a viral short?', 'How do I produce a batch of shorts?', 'Which lessons cover short-form content?'],
  'photo-studio': ['How do I make a product photo?', 'How do I make a portrait?', 'Which lessons cover product photography?'],
  'social-publishing': ['How do I connect a social account?', 'How do I publish a video?', 'What should I do if a publish fails?'],
  'smartchat': ['What is SmartChat?', 'How do I edit a video by describing it in chat?', 'Why does SmartChat say it is not available yet?'],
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

/** One feature of a studio guide: what it is, why to use it, what you need, its limits, the steps and a tip. */
export type GuideFeature = {
  id: string; name: string; definition: string; whyToUse: string; inputRequired: string; restrictions: string;
  screenshot?: string; steps: string[]; tip?: string; notConfirmed?: string;
};
/** The Academy's "Create with <studio>" content for a studio: example workflows, lessons to take, related courses and the Academy's example videos. */
export type AcademyLesson = { title: string; why: string; url: string; time?: string; outcome?: string; steps?: string[]; checks?: string[]; mistakes?: string[] };
export type AcademyWorkflowData = { title: string; steps: string[] };
export type AcademyContent = {
  tagline: string; guideUrl: string;
  workflows: AcademyWorkflowData[];
  lessons: AcademyLesson[];
  courses: { title: string; url: string }[];
  videos: { title: string; src: string; poster?: string }[];
};
export type StudioGuideData = { name: string; slug: string; shortDescription: string; openUrl?: string; howToSteps: string[]; features: GuideFeature[]; academy?: AcademyContent };
export type GuideMap = Record<string, StudioGuideData>;
/** A match for a question: a feature card, or (with `lesson` / `workflow`) an Academy lesson or example workflow of the studio. */
export type GuideHit = { studioId: string; featureId: string; lesson?: string; workflow?: number };

let guidesPromise: Promise<GuideMap> | null = null;
/** Every studio's guide (generated by scripts/build-help-index.ts). A lazy chunk: it loads the first time the panel opens. */
export function loadGuides(): Promise<GuideMap> {
  if (!guidesPromise) {
    guidesPromise = import('@/data/studioSteps.json')
      .then((m) => (m.default as unknown) as GuideMap)
      .catch((e) => { guidesPromise = null; throw e; });
  }
  return guidesPromise;
}

const STOP = new Set(('the and for with how can what does that this from into your you are use using about which when where why who '
  + 'there their them then than its it my me our out get make do did have has not but all any one way want need help tell show '
  + 'studio studios smartvideo app page').split(' '));
const tokens = (t: string): string[] => (t.toLowerCase().match(/[a-z0-9]+/g) ?? ([] as string[])).filter((w: string) => (w.length > 2 || /\d/.test(w)) && !STOP.has(w));

const LESSON_INTENT = /\b(lessons?|courses?|tutorials?|learn|teach|taught|academy|class(?:es)?|training|workshops?)\b/i;

/**
 * Keyword search over every feature, Academy lesson and example workflow of every guide, for answers without an OpenAI
 * key. The studio you are in ranks first, and a question about lessons or courses ranks the Academy lessons first.
 */
export function searchGuides(guides: GuideMap, query: string, { studioId = null, limit = 5 }: { studioId?: string | null; limit?: number } = {}): GuideHit[] {
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const wantsLessons = LESSON_INTENT.test(query);
  const hits: (GuideHit & { score: number })[] = [];
  const score = (name: string, studioName: string, body: string): number => {
    let sc = 0; let matched = 0;
    for (const t of q) {
      if (name.includes(t)) { sc += 3; matched++; } else if (studioName.includes(t)) { sc += 1.5; matched++; } else if (body.includes(t)) { sc += 1; matched++; }
    }
    return sc ? sc * (0.5 + 0.5 * (matched / q.length)) : 0;
  };
  const bestLesson = new Map<string, GuideHit & { score: number }>();
  for (const [id, g] of Object.entries(guides)) {
    const studioName = g.name.toLowerCase();
    const mine = studioId && id === studioId ? 2 : 1;
    for (const f of g.features) {
      const sc = score(f.name.toLowerCase(), studioName, `${f.definition} ${f.whyToUse} ${f.inputRequired} ${f.restrictions} ${f.steps.join(' ')}`.toLowerCase());
      if (sc) hits.push({ studioId: id, featureId: f.id, score: sc * mine });
    }
    for (const l of g.academy?.lessons ?? []) {
      const sc = score(l.title.toLowerCase(), studioName, `${l.why} ${l.outcome ?? ''} ${(l.steps ?? []).join(' ')} ${(l.mistakes ?? []).join(' ')}`.toLowerCase());
      if (!sc) continue;
      const hit = { studioId: id, featureId: '', lesson: l.url, score: sc * mine * (wantsLessons ? 1.8 : 0.85) };
      const prev = bestLesson.get(l.url);
      if (!prev || hit.score > prev.score) bestLesson.set(l.url, hit); // one lesson is taught under several studios: show it once
    }
    (g.academy?.workflows ?? []).forEach((w, i) => {
      const sc = score(w.title.toLowerCase(), studioName, w.steps.join(' ').toLowerCase());
      if (sc) hits.push({ studioId: id, featureId: '', workflow: i, score: sc * mine * (wantsLessons ? 0.9 : 0.8) });
    });
  }
  hits.push(...bestLesson.values());
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score: _s, ...h }) => h);
}

const guideHref = (g: StudioGuideData, f?: GuideFeature) => `/studios/${g.slug}/${f && !f.id.startsWith('advanced-') ? `#feature-${f.id}` : ''}`;
const linkStyle = { borderColor: 'rgba(34,211,238,0.4)', background: 'rgba(34,211,238,0.1)', color: colors.primary };
const mutedLink = { borderColor: 'rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: '#fff' };

/** One feature, collapsed to its name: definition, why / needs / limits, the steps, a tip, then links to its guide section and the studio. */
export function FeatureCard({ guide, feature, open = false, showStudio = false, hideOpen = false }: { guide: StudioGuideData; feature: GuideFeature; open?: boolean; showStudio?: boolean; hideOpen?: boolean }) {
  const labelled: [string, string][] = [['Why use it', feature.whyToUse], ['What you need', feature.inputRequired], ['Limits', feature.restrictions]];
  return (
    <details open={open} className="rounded-xl border px-3 py-2" style={{ borderColor: 'rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)' }} data-testid="help-feature-card">
      <summary className="cursor-pointer text-xs font-semibold text-white">{showStudio ? `${feature.name} · ${guide.name}` : feature.name}</summary>
      <div className="space-y-1.5 pt-2 text-xs" style={{ color: semantic.textSecondary }}>
        {feature.definition && <p style={{ color: 'rgba(255,255,255,0.9)' }}>{feature.definition}</p>}
        {labelled.map(([k, v]) => v && <p key={k}><span className="font-semibold" style={{ color: colors.primary }}>{k}: </span>{v}</p>)}
        {feature.steps.length > 0 && (
          <div>
            <p className="font-semibold" style={{ color: colors.primary }}>Steps</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 leading-relaxed" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {feature.steps.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </div>
        )}
        {feature.tip && <p><span className="font-semibold" style={{ color: colors.primary }}>Tip: </span>{feature.tip}</p>}
        {feature.notConfirmed && <p className="italic">Not confirmed: {feature.notConfirmed}</p>}
        {feature.screenshot && guide.slug && (
          <a href={guideHref(guide, feature)} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border" style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={feature.screenshot} alt={`${feature.name} in ${guide.name}`} loading="lazy" className="w-full" />
          </a>
        )}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {guide.slug && <a href={guideHref(guide, feature)} target="_blank" rel="noopener noreferrer" className="rounded-full border px-2.5 py-1 text-[11px]" style={linkStyle}>Feature guide</a>}
          {guide.openUrl && !hideOpen && <a href={guide.openUrl} className="rounded-full border px-2.5 py-1 text-[11px]" style={mutedLink}>Open {guide.name}</a>}
        </div>
      </div>
    </details>
  );
}

const detailsBox = { borderColor: 'rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)' };

/** One example workflow of a studio, collapsed to its title: the numbered steps. */
export function AcademyWorkflow({ workflow, open = false }: { workflow: AcademyWorkflowData; open?: boolean }) {
  return (
    <details className="rounded-xl border px-3 py-2" style={detailsBox} open={open} data-testid="help-academy-workflow">
      <summary className="cursor-pointer text-xs font-semibold text-white">{workflow.title}</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.9)' }}>
        {workflow.steps.map((st, i) => <li key={i}>{st}</li>)}
      </ol>
    </details>
  );
}

/**
 * One Academy lesson, collapsed to its title and why to take it. Opened, it carries the lesson's content: how long it takes,
 * what you finish with, the steps it walks through, how to check yourself and the common mistakes, then a link to the lesson.
 */
export function AcademyLessonRow({ lesson, studioName, open = false }: { lesson: AcademyLesson; studioName?: string; open?: boolean }) {
  const label = { color: semantic.textLabel };
  const body = { color: 'rgba(255,255,255,0.9)' };
  if (!lesson.outcome && !lesson.steps?.length) {
    return (
      <p className="text-xs" style={{ color: semantic.textSecondary }} data-testid="help-academy-lesson-link">
        <a href={lesson.url} className="font-semibold hover:underline" style={{ color: colors.primary }}>{lesson.title}</a> — {lesson.why}
      </p>
    );
  }
  return (
    <details className="rounded-xl border px-3 py-2" style={detailsBox} open={open} data-testid="help-academy-lesson">
      <summary className="cursor-pointer text-xs font-semibold text-white">
        {lesson.title}<span className="font-normal" style={{ color: semantic.textSecondary }}> — {lesson.why}</span>
        {studioName && <span className="ml-1 font-normal" style={{ color: semantic.textLabel }}>· {studioName}</span>}
      </summary>
      <div className="mt-2 flex flex-col gap-2 text-xs leading-relaxed" style={body}>
        {(lesson.time || lesson.outcome) && (
          <p>
            {lesson.time && <span className="font-semibold">{lesson.time[0].toUpperCase() + lesson.time.slice(1)}. </span>}
            {lesson.outcome && <><span className="font-semibold" style={label}>You will finish with: </span>{lesson.outcome}.</>}
          </p>
        )}
        {lesson.steps && lesson.steps.length > 0 && (
          <div><p className="font-semibold" style={label}>What you do</p><ol className="list-decimal space-y-0.5 pl-5">{lesson.steps.map((st, i) => <li key={i}>{st}</li>)}</ol></div>
        )}
        {lesson.checks && lesson.checks.length > 0 && (
          <div><p className="font-semibold" style={label}>Check yourself</p><ul className="list-disc space-y-0.5 pl-5">{lesson.checks.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
        )}
        {lesson.mistakes && lesson.mistakes.length > 0 && (
          <div><p className="font-semibold" style={label}>Common mistakes</p><ul className="list-disc space-y-0.5 pl-5">{lesson.mistakes.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
        )}
        <a href={lesson.url} className="self-start rounded-full border px-2.5 py-1 text-[11px] font-semibold" style={linkStyle}>Open the lesson ↗</a>
      </div>
    </details>
  );
}

/** What the Academy teaches for this studio: workflows, the lessons to take, related courses and the Academy's example videos. */
export function AcademySection({ guide }: { guide: StudioGuideData }) {
  const a = guide.academy;
  if (!a || (!a.workflows.length && !a.lessons.length && !a.courses.length && !a.videos.length)) return null;
  const label = { color: semantic.textLabel };
  return (
    <section className="flex flex-col gap-2 pt-4" data-testid="help-academy" aria-label={`${guide.name} in the Academy`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide" style={label}>From the Academy · Create with {guide.name}</h3>
        <a href={a.guideUrl} className="text-[11px] hover:underline" style={{ color: colors.primary }}>Academy guide ↗</a>
      </div>
      {a.tagline && <p className="text-xs" style={{ color: semantic.textSecondary }}>{a.tagline}</p>}
      {a.workflows.length > 0 && (
        <div className="flex flex-col gap-1.5" data-testid="help-academy-workflows">
          <p className="text-[11px] font-semibold" style={label}>Example workflows</p>
          {a.workflows.map((w) => <AcademyWorkflow key={w.title} workflow={w} />)}
        </div>
      )}
      {a.lessons.length > 0 && (
        <div className="flex flex-col gap-1.5" data-testid="help-academy-lessons">
          <p className="text-[11px] font-semibold" style={label}>Lessons to take for this studio</p>
          {a.lessons.map((l) => <AcademyLessonRow key={l.url} lesson={l} />)}
        </div>
      )}
      {a.courses.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="help-academy-courses">
          {a.courses.map((c) => <a key={c.url} href={c.url} className="rounded-full border px-2.5 py-1 text-[11px] font-semibold" style={{ borderColor: 'rgba(34,211,238,0.3)', color: colors.primary }}>{c.title}</a>)}
        </div>
      )}
      {a.videos.length > 0 && (
        <div data-testid="help-academy-videos">
          <p className="pb-1 text-[11px] font-semibold" style={label}>Academy example videos</p>
          <div className="grid grid-cols-2 gap-2">
            {a.videos.map((v) => (
              <figure key={v.src} className="overflow-hidden rounded-xl border" style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
                <video src={v.src} poster={v.poster} controls preload="none" playsInline className="aspect-[9/16] w-full bg-black object-cover" aria-label={v.title} />
                <figcaption className="px-2 py-1 text-[10px] leading-snug" style={{ color: semantic.textSecondary }}>{v.title}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * The studio's guide, shown with no AI call and no key: "<studio> guide · N features" with a link to the full guide page, the
 * studio's one-line description and how-to steps, then every feature as a card.
 */
export function StudioGuide({ guides, studioId, video }: { guides: GuideMap | null; studioId: string; video?: React.ReactNode }) {
  const g = guides?.[studioId];
  if (!g) return null;
  return (
    <section className="pt-1" data-testid="help-studio-steps" aria-label={`How to use ${g.name}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>{g.name} guide · {g.features.length} features</h3>
        {g.slug && <a href={guideHref(g)} target="_blank" rel="noopener noreferrer" className="text-[11px] hover:underline" style={{ color: colors.primary }}>Full guide ↗</a>}
      </div>
      {g.shortDescription && <p className="pt-1 text-xs" style={{ color: semantic.textSecondary }}>{g.shortDescription}</p>}
      {video && <div className="pt-3">{video}</div>}
      <div className="flex flex-col gap-1.5 pt-3">
        {g.howToSteps.length > 0 && (
          <details className="rounded-xl border px-3 py-2" style={{ borderColor: 'rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)' }} data-testid="help-how-to-steps">
            <summary className="cursor-pointer text-xs font-semibold text-white">How to use {g.name}</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.9)' }}>
              {g.howToSteps.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </details>
        )}
        {g.features.map((f) => <FeatureCard key={f.id} guide={g} feature={f} hideOpen />)}
      </div>
      <AcademySection guide={g} />
    </section>
  );
}

/** An end-to-end "Make a video" walkthrough that chains studios (src/data/askJourneys, generated into studioJourneys.json). */
export type JourneyStep = { n: number; studio: string; action: string; buttons?: string[]; details?: string; result?: string; handoff?: string };
export type Journey = {
  id: string; title: string; goal: string; bestFor?: string; whatYouNeed?: string[]; studios: string[]; steps: JourneyStep[];
  checkpoints?: string[]; troubleshooting?: { problem: string; fix: string }[]; notConfirmed?: string[];
};
let journeysPromise: Promise<Journey[]> | null = null;
export function loadJourneys(): Promise<Journey[]> {
  if (!journeysPromise) {
    journeysPromise = import('@/data/studioJourneys.json')
      .then((m) => (m.default as unknown) as Journey[])
      .catch((e) => { journeysPromise = null; throw e; });
  }
  return journeysPromise;
}

/** One walkthrough, collapsed to its title: the goal, what you need, then each step with its buttons, result and how to carry it to the next studio. */
export function JourneyCard({ journey, guides, studioId = null }: { journey: Journey; guides: GuideMap | null; studioId?: string | null }) {
  return (
    <details className="rounded-xl border px-3 py-2" style={{ borderColor: 'rgba(34,211,238,0.3)', background: 'rgba(34,211,238,0.05)' }} data-testid="help-journey">
      <summary className="cursor-pointer text-xs font-semibold text-white">{journey.title}</summary>
      <div className="space-y-2 pt-2 text-xs" style={{ color: semantic.textSecondary }}>
        <p style={{ color: 'rgba(255,255,255,0.9)' }}>{journey.goal}</p>
        {journey.bestFor && <p><span className="font-semibold" style={{ color: colors.primary }}>Best for: </span>{journey.bestFor}</p>}
        {journey.whatYouNeed && journey.whatYouNeed.length > 0 && (
          <div>
            <p className="font-semibold" style={{ color: colors.primary }}>What you need</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">{journey.whatYouNeed.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        )}
        <ol className="space-y-2.5">
          {journey.steps.map((st) => {
            const g = guides?.[st.studio];
            return (
              <li key={st.n} className="rounded-lg border p-2" style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
                <p className="font-semibold text-white">Step {st.n} · {g?.name ?? st.studio}</p>
                <p className="pt-0.5" style={{ color: 'rgba(255,255,255,0.9)' }}>{st.action}</p>
                {st.buttons && st.buttons.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {st.buttons.map((b) => <span key={b} className="rounded-md px-1.5 py-0.5 text-[11px]" style={{ background: 'rgba(255,255,255,0.08)', color: '#fff' }}>{b}</span>)}
                  </div>
                )}
                {st.details && <p className="pt-1">{st.details}</p>}
                {st.result && <p className="pt-1"><span className="font-semibold" style={{ color: colors.primary }}>Result: </span>{st.result}</p>}
                {st.handoff && <p className="pt-1"><span className="font-semibold" style={{ color: colors.primary }}>Next: </span>{st.handoff}</p>}
                {g?.openUrl && st.studio !== studioId && <a href={g.openUrl} className="mt-1.5 inline-block rounded-full border px-2.5 py-1 text-[11px]" style={mutedLink}>Open {g.name}</a>}
              </li>
            );
          })}
        </ol>
        {journey.checkpoints && journey.checkpoints.length > 0 && (
          <div>
            <p className="font-semibold" style={{ color: colors.primary }}>Check before moving on</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">{journey.checkpoints.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </div>
        )}
        {journey.troubleshooting && journey.troubleshooting.length > 0 && (
          <div>
            <p className="font-semibold" style={{ color: colors.primary }}>If something goes wrong</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">{journey.troubleshooting.map((x, i) => <li key={i}><span className="text-white">{x.problem}</span> {x.fix}</li>)}</ul>
          </div>
        )}
        {journey.notConfirmed && journey.notConfirmed.length > 0 && <p className="italic">Not confirmed: {journey.notConfirmed.join(' ')}</p>}
      </div>
    </details>
  );
}

/** "Make a video": the walkthroughs, under the studio guide on the start screen. */
export function JourneyList({ journeys, guides, studioId = null }: { journeys: Journey[]; guides: GuideMap | null; studioId?: string | null }) {
  if (!journeys.length) return null;
  return (
    <section data-testid="help-journeys" aria-label="Make a video">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: semantic.textLabel }}>Make a video</h3>
      <div className="flex flex-col gap-1.5 pt-1.5">
        {journeys.map((j) => <JourneyCard key={j.id} journey={j} guides={guides} studioId={studioId} />)}
      </div>
    </section>
  );
}

/**
 * "Watch how to use this studio": the studio's own videos, shown at the top of the assistant only while the visitor
 * is on that studio: the full deep dive, plus the short demo when the studio has one (a switch picks between them).
 * The poster turns into the player when pressed, so nothing downloads until then.
 */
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
  const [guides, setGuides] = useState<GuideMap | null>(null);
  const [journeys, setJourneys] = useState<Journey[]>([]);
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

  // The guides load the first time the panel opens; the conversation is kept for the tab (sessionStorage), like Ask SmartVideo.
  useEffect(() => {
    if (!open) return;
    let live = true;
    loadGuides().then((g) => { if (live) setGuides(g); }).catch(() => { /* the chat still works without the guides */ });
    loadJourneys().then((j) => { if (live) setJourneys(j); }).catch(() => { /* the guides still show without the walkthroughs */ });
    return () => { live = false; };
  }, [open]);
  const restored = useRef(false);
  useEffect(() => {
    if (!open || restored.current) return;
    restored.current = true;
    const saved = loadSaved();
    if (saved.length) setMsgs((cur) => (cur.length ? cur : saved));
  }, [open]);
  useEffect(() => { if (restored.current && !busy) saveMsgs(msgs); }, [msgs, busy]);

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
        // No key: still answer from the studio guides, and offer the key for full AI answers.
        const all = await loadGuides().catch(() => null);
        const found = all ? searchGuides(all, question, { studioId, limit: 5 }) : [];
        if (all) setGuides(all);
        patch((m) => ({ ...m, pending: false, needsKey: 'missing', local: true, hits: found }));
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

  const clear = () => { abortRef.current?.abort(); setMsgs([]); setBusy(false); saveMsgs([]); };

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
          className="group fixed bottom-5 right-5 max-sm:bottom-1/2 max-sm:right-0 max-sm:rounded-r-none max-sm:p-2 z-[60] flex items-center rounded-full p-3 text-sm font-bold shadow-[0_8px_30px_rgba(0,0,0,0.6)] transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2"
          style={{ background: colors.primary, color: '#000' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
          {/* Icon only until hovered or focused: the full label covered studio buttons. */}
          <span className="max-w-0 overflow-hidden whitespace-nowrap transition-all duration-200 group-hover:ml-2 group-hover:max-w-[9rem] group-focus-visible:ml-2 group-focus-visible:max-w-[9rem]">Ask GO AI</span>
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
            <div className="flex gap-1">
              {msgs.length > 0 && <button type="button" onClick={clear} className="rounded px-2 py-1 text-xs hover:bg-white/5" style={{ color: semantic.textSecondary }}>Clear</button>}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close help assistant" className="rounded px-2 py-1 text-xs font-semibold" style={{ color: colors.primary }}>Close</button>
            </div>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {msgs.length === 0 && (
              <div>
                <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.85)' }}>Ask how to do anything in SmartVideo GO AI. Answers come from our studio guides and courses, and link to the page they came from.</p>
                <div className="mt-3 flex flex-col gap-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-lg border px-3 py-2 text-left text-xs font-semibold" style={{ borderColor: 'rgba(34,211,238,0.3)', color: colors.primary, background: 'rgba(34,211,238,0.06)' }}>{s}</button>
                  ))}
                </div>
                {studioId && guides?.[studioId]
                  ? <div className="mt-3"><StudioGuide guides={guides} studioId={studioId} video={(dive || demo || related.length > 0) ? <HowToVideo dive={dive} demo={demo} related={related} /> : undefined} /></div>
                  : (dive || demo || related.length > 0) && <div className="mt-4"><HowToVideo dive={dive} demo={demo} related={related} /></div>}
                {journeys.length > 0 && <div className="mt-4"><JourneyList journeys={journeys} guides={guides} studioId={studioId} /></div>}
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
                    {m.local && guides && (
                      <div className="mb-2" data-testid="help-local-answer">
                        <p className="text-xs" style={{ color: semantic.textSecondary }}>{m.hits && m.hits.length ? 'Matching features, Academy lessons and workflows from the studio guides:' : 'Nothing matched. Try other words, or add your OpenAI key for a full answer.'}</p>
                        <div className="flex flex-col gap-1.5 pt-1">
                          {(m.hits ?? []).map((h, n) => {
                            const g = guides[h.studioId];
                            if (h.lesson) { const l = g?.academy?.lessons.find((x) => x.url === h.lesson); return g && l ? <AcademyLessonRow key={`lesson:${h.lesson}`} lesson={l} studioName={g.name} open={n === 0} /> : null; }
                            if (h.workflow !== undefined) { const w = g?.academy?.workflows[h.workflow]; return g && w ? <AcademyWorkflow key={`wf:${h.studioId}:${h.workflow}`} workflow={{ ...w, title: `${w.title} · ${g.name}` }} open={n === 0} /> : null; }
                            const f = g?.features.find((x) => x.id === h.featureId);
                            return g && f ? <FeatureCard key={`${h.studioId}:${h.featureId}`} guide={g} feature={f} open={n === 0} showStudio hideOpen={h.studioId === studioId} /> : null;
                          })}
                        </div>
                      </div>
                    )}
                    {m.needsKey && (
                      <div className="rounded-xl border p-3" style={{ borderColor: 'rgba(34,211,238,0.3)', background: 'rgba(34,211,238,0.06)' }} data-testid="help-needs-key">
                        <p className="text-sm font-bold text-white">{m.needsKey === 'invalid' ? 'Your OpenAI key was rejected' : 'Add your OpenAI key for full AI answers'}</p>
                        <p className="mt-1 text-xs leading-relaxed" style={{ color: semantic.textSecondary }}>
                          {m.needsKey === 'invalid' ? 'OpenAI did not accept the saved key. Update it in the API keys settings, then ask again.' : 'Without it, answers come from the studio guides. Ask GO AI uses your own OpenAI key: add it in the API keys settings, then ask again.'}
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
