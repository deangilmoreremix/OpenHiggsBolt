'use client';

import { audioReport, beatLine, measureRenderedFilm } from '../lib/renderedAudio';
import { RemotionProjectButton } from './RemotionProjectButton';
import { OUTPUT_AUDIO_OFFSET_F } from '../lib/buildFilm';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { semantic } from '@/shared/styles/designTokens';
import { ActivityList, ChatBubble, PlanCard } from '@/apps/design-agent/ui';
import { sceneDetail } from '../lib/coCreate';
import { motionTemplateTitle, resolveMotionTemplate, type MotionTemplate } from '@/data/motionRecipeCatalog';
import { BRAND_SCENES, isBrandScene } from '../lib/directorPlan';
import { isBroll, type BrollClip } from '../lib/broll';
import { MainComposition } from '../preview/Composition';
import { explainExportProblem } from '../lib/exportErrors';
import { isMusicTrack, projectDuration, projectEndFrame, type ProjectData } from '../types';
import { specMarkdown } from '../lib/designSpec';
import { createDownloadUrl, exportMp4, formatEta, guardTabWhileRendering, isChromiumBrowser, registerParityHook, supportsHtmlInCanvas } from '../webRenderer';
import { t } from '../i18n';
import { estimateExportSec } from '../lib/exportCost';
import { drawsSampleScreen, isProductTextureShot } from '../lib/productShots';
import { RecipePreview } from './RecipePreview';
import type { SiteCapture } from '../lib/directorClient';
import { buildCatalogue, peoplePictureUrls } from '../lib/pictureCatalogue';
import { assignPictures } from '../lib/assignPictures';
import type { FilmChatMessage, FilmDirector } from './useFilmDirector';
import { SocialPublishContext } from '@/components/SocialPublishProvider';
import { storeFile } from '../lib/mediaUpload';
import type { FilmStep, FilmStepState } from '../lib/filmSteps';
import { personalisesWithSite } from '../lib/captureQuality';

/**
 * The film conversation as it appears in chat: messages, the Ink Press
 * question, the storyboard card (approve / revise), progress, and the finished
 * film — a player, Render MP4, and Open in Motion Workbench.
 */

const clock = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const FilmMessage: React.FC<{ message: Pick<FilmChatMessage, 'role' | 'content' | 'ts'> }> = ({ message }) => (
  <ChatBubble
    role={message.role}
    preWrap
    below={<div className={`text-[10px] ${message.role === 'user' ? 'text-right' : ''}`} style={{ color: semantic.textMuted }}>{clock(message.ts)}</div>}
  >
    {message.content}
  </ChatBubble>
);

const choiceStyle = (primary: boolean): React.CSSProperties =>
  primary
    ? { background: 'var(--color-primary)', color: 'white' }
    : { background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: semantic.textSecondary };

/** Downloads the film's design spec as Markdown. */
const SpecLink: React.FC<{ spec: NonNullable<ProjectData['spec']> }> = ({ spec }) => {
  const url = useMemo(() => URL.createObjectURL(new Blob([specMarkdown(spec)], { type: 'text/markdown' })), [spec]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <a href={url} download={`${spec.product.replace(/[^\w-]+/g, '-').slice(0, 40) || 'film'}-design-spec.md`} className="px-3 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="film-spec">
      Design spec
    </a>
  );
};

/** Player + MP4 render + hand-off to the workbench for a built film. */
/** Where the film's sound effects come from: the bundled library or Freesound (one sound per action, each with Swap). */
const FilmSoundsPanel: React.FC<{ director: FilmDirector }> = ({ director }) => {
  const project = director.film?.project;
  const sourced = new Map<string, { action: string; title: string; author: string; license: string | null; pageUrl: string }>();
  for (const c of project?.tracks.flatMap((t) => t.clips) ?? []) {
    const src = c.props?.sfxSource as { title?: string; author?: string; license?: string | null; pageUrl?: string } | undefined;
    const action = (c.props?.intent as { action?: string } | undefined)?.action;
    if (src && action && !sourced.has(action)) sourced.set(action, { action, title: String(src.title ?? ''), author: String(src.author ?? ''), license: src.license ?? null, pageUrl: String(src.pageUrl ?? '') });
  }
  const mode = project ? (sourced.size ? 'freesound' : 'library') : (director.soundsMode ?? 'freesound');
  return (
    <div className="flex flex-col gap-2 rounded-xl p-2" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-color)' }} data-testid="film-sounds">
      <span className="text-[11px]" style={{ color: semantic.textMuted }}>
        {mode === 'freesound'
          ? project ? 'Sound effects: from Freesound for this film (CC0), one sound per action, each pinned to its frame. Swap any of them below.' : 'Sound effects: found on Freesound for this film when it is built (CC0, credited), one sound per action. The bundled library fills any gap.'
          : project ? 'Sound effects: from the bundled sound library (Freesound had nothing usable, or you chose it). Freesound can supply this film its own sounds instead (CC0, credited).' : 'Sound effects: from the bundled sound library. Freesound can supply this film its own sounds instead (CC0, credited).'}
      </span>
      <div className="flex gap-2">
        {(['library', 'freesound'] as const).map((m) => (
          <button key={m} type="button" disabled={director.soundsBusy} onClick={() => void director.setSounds(m)} className="px-3 py-1.5 rounded-lg text-xs" style={choiceStyle(mode === m)} data-testid={`film-sounds-${m}`}>
            {m === 'library' ? 'Bundled sounds' : 'Freesound sounds'}
          </button>
        ))}
        {director.soundsBusy && <span className="text-[11px] self-center" style={{ color: semantic.textMuted }} role="status">Finding sounds…</span>}
      </div>
      {[...sourced.values()].map((s) => (
        <div key={s.action} className="flex items-center gap-2 text-[11px]" data-testid="film-sound-row">
          <span style={{ color: semantic.textMuted, minWidth: 56 }}>{s.action}</span>
          <a href={s.pageUrl} target="_blank" rel="noreferrer" className="truncate" style={{ color: 'inherit' }}>
            "{s.title}" · {s.author} · {s.license === 'CC0-1.0' ? 'CC0' : s.license ?? 'licence?'}
          </a>
          <button type="button" disabled={director.soundsBusy} onClick={() => void director.swapSound(s.action as never)} className="ml-auto px-2 py-1 rounded-md text-[11px]" style={choiceStyle(false)} data-testid="film-sound-swap">
            Swap
          </button>
        </div>
      ))}
    </div>
  );
};

export const FilmResultCard: React.FC<{ project: ProjectData; onOpenWorkbench?: () => void; openLabel?: string; onRendered?: () => void }> = ({ project, onOpenWorkbench, openLabel = 'Open in Motion Workbench', onRendered }) => {
  const [render, setRender] = useState<{ status: 'idle' | 'running' | 'done' | 'error'; progress: number; etaMs?: number | null; url?: string; error?: string; draft?: boolean; noMusic?: boolean }>({ status: 'idle', progress: 0 });
  const [fasterExportHint] = useState(() => isChromiumBrowser() && !supportsHtmlInCanvas());
  const abort = useRef<AbortController | null>(null);
  const playerRef = useRef<PlayerRef>(null);
  const inputProps = useMemo(() => ({ project }), [project]);
  // Dev / e2e only: lets the preview-vs-export parity spec seek this player and render the same frame as the export does.
  useEffect(() => registerParityHook(project, (frame) => playerRef.current?.seekTo(frame)), [project]);
  useEffect(() => () => {
    abort.current?.abort();
  }, []);
  useEffect(() => () => {
    if (render.url) URL.revokeObjectURL(render.url);
  }, [render.url]);

  const [audioNote, setAudioNote] = useState<string[]>([]);
  // "Post to social": the app's own social posting (MuAPI, SocialPublishProvider), the same as the workbench's export.
  // Outside the app shell (no provider) the button is not shown.
  const social = React.useContext(SocialPublishContext);
  const [posting, setPosting] = useState(false);
  const postToSocial = async (blobUrl: string) => {
    if (posting) return;
    setPosting(true);
    try {
      const blob = await (await fetch(blobUrl)).blob();
      const url = await storeFile(new File([blob], `${(project.name || 'Motion Director film').replace(/[^\w-]+/g, '-').slice(0, 50)}.mp4`, { type: 'video/mp4' }));
      if (!url) { window.alert('Could not upload the film for publishing. Download it and post it from your device.'); return; }
      social?.openPublish({ mediaUrl: url, mediaType: 'video', title: String(project.name || 'Motion Director film').slice(0, 50) });
    } finally {
      setPosting(false);
    }
  };
  /** `draft`: render at 2/3 size (1080p → 720p), about twice as fast — for long films and quick checks. */
  /** Every version rendered this session (with music / without), so "both versions" leaves two downloads. */
  const [versions, setVersions] = useState<{ url: string; noMusic: boolean; draft: boolean }[]>([]);
  const start = async (draft = false, withoutMusic = false): Promise<boolean> => {
    abort.current = new AbortController();
    setRender({ status: 'running', progress: 0, draft });
    setAudioNote([]);
    // Same path as the toolbar export: browser check, then the Remotion web renderer in this tab.
    const releaseGuard = guardTabWhileRendering();
    try {
      const result = await exportMp4({
        // Without music: the film keeps its sound effects (a second version for the person's own music).
        project: withoutMusic ? { ...project, tracks: project.tracks.filter((track) => !isMusicTrack(track)) } : project,
        scale: draft ? 2 / 3 : 1,
        signal: abort.current.signal,
        onProgress: (progress, info) => setRender((r) => (r.status === 'running' ? { ...r, progress, etaMs: info?.etaMs ?? null } : r)),
      });
      const url = createDownloadUrl(result.blob);
      setRender({ status: 'done', progress: 1, url, draft, noMusic: withoutMusic });
      setVersions((v) => [...v.filter((x) => x.noMusic !== withoutMusic), { url, noMusic: withoutMusic, draft }]);
      onRendered?.();
      // Measure the sound of the file that was just made (the preview cannot show clipping).
      // With music, the cuts are also checked against the beat the file really carries (final-review A9).
      const cuts = withoutMusic || !hasMusic ? [] : (project.tracks.find((tr) => tr.name === t('track.shots'))?.clips ?? []).slice(1).map((c) => c.start / project.fps);
      void measureRenderedFilm(result.blob, { cutSec: cuts, fps: project.fps, offsetFrames: OUTPUT_AUDIO_OFFSET_F }).then((m) => {
        if (!m) return;
        setAudioNote([...audioReport(m.stats), ...(m.beat ? [beatLine(m.beat)] : [])]);
      });
      return true;
    } catch (error) {
      const cancelled = abort.current?.signal.aborted;
      setRender({ status: cancelled ? 'idle' : 'error', progress: 0, error: cancelled ? undefined : explainExportProblem(error) });
      return false;
    } finally {
      releaseGuard();
    }
  };
  /** Upstream always delivers two versions of a film with music: with the music bed, and without it (sound effects kept) for the person's own music. */
  const startBoth = async () => {
    if (await start(false, false)) await start(false, true);
  };

  const fileName = `${(project.name || 'motion-studio-film').replace(/[^\w-]+/g, '-').slice(0, 60)}${render.draft ? '-draft-720p' : ''}${render.noMusic ? '-nobgm' : ''}.mp4`;
  const hasMusic = project.tracks.some((track) => isMusicTrack(track) && track.clips.length > 0);
  const filmSec = projectEndFrame(project) / project.fps;
  const draftSize = `${Math.round((project.width * 2) / 3)}×${Math.round((project.height * 2) / 3)}`;

  return (
    <div className="rounded-2xl p-3 space-y-3" style={{ background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.28)' }} data-testid="film-result">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold" style={{ color: '#86efac' }}>FINAL FILM</div>
          <div className="text-sm font-semibold">{project.name}</div>
        </div>
        <div className="text-[11px]" style={{ color: semantic.textSecondary }}>
          {project.width}×{project.height} · {project.fps} fps · h264
        </div>
      </div>
      <div className="overflow-hidden rounded-xl" style={{ aspectRatio: `${project.width} / ${project.height}`, maxHeight: 420, background: '#000' }}>
        <Player
          ref={playerRef}
          component={MainComposition}
          inputProps={inputProps}
          durationInFrames={projectDuration(project)}
          compositionWidth={project.width}
          compositionHeight={project.height}
          fps={project.fps}
          controls
          numberOfSharedAudioTags={32}
          style={{ width: '100%', height: '100%' }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {render.status === 'running' ? (
          <>
            <button type="button" disabled className="px-4 py-2 rounded-lg text-xs font-semibold opacity-70" style={choiceStyle(true)}>
              Rendering… {Math.round(render.progress * 100)}%
            </button>
            <button type="button" onClick={() => abort.current?.abort()} className="px-3 py-2 rounded-lg text-xs" style={choiceStyle(false)}>Cancel</button>
          </>
        ) : render.status === 'done' && render.url ? (
          <>
            <a href={render.url} download={fileName} className="px-4 py-2 rounded-lg text-xs font-semibold" style={choiceStyle(true)} data-testid="film-download">
              Download MP4{render.draft ? ` (draft ${draftSize})` : ''}
            </a>
            {versions.filter((v) => v.url !== render.url).map((v) => (
              <a key={v.url} href={v.url} download={`${(project.name || 'motion-studio-film').replace(/[^\w-]+/g, '-').slice(0, 60)}${v.draft ? '-draft-720p' : ''}${v.noMusic ? '-nobgm' : ''}.mp4`} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="film-download-other">
                Download {v.noMusic ? 'version without music' : 'version with music'}
              </a>
            ))}
            {social && <button type="button" onClick={() => void postToSocial(render.url as string)} disabled={posting} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="film-post-to-social">
              {posting ? 'Uploading…' : 'Post to social'}
            </button>}
            {project.spec && <SpecLink spec={project.spec} />}
            {audioNote.length > 0 && <div className="w-full text-[11px]" style={{ color: semantic.textSecondary }} data-testid="film-audio-check">{audioNote.join(' ')}</div>}
            {render.draft && (
              <button type="button" onClick={() => void start(false)} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)}>
                Render full {project.width}×{project.height}
              </button>
            )}
          </>
        ) : (
          <>
            <button type="button" onClick={() => void start(false)} className="px-4 py-2 rounded-lg text-xs font-semibold" style={choiceStyle(true)} data-testid="film-render">
              {render.status === 'error' ? 'Render failed — retry' : 'Render MP4'}
            </button>
            <button
              type="button"
              onClick={() => void start(true)}
              className="px-4 py-2 rounded-lg text-xs"
              style={choiceStyle(false)}
              data-testid="film-render-draft"
              title={`Same frames at ${draftSize} — about twice as fast${filmSec > 20 ? ', handy for a long film' : ''}`}
            >
              Fast draft · {draftSize}
            </button>
            {hasMusic && (
              <button type="button" onClick={() => void startBoth()} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="film-render-both" title="Renders the film twice: with the music bed, then without it (sound effects kept)">
                Render both versions
              </button>
            )}
            {hasMusic && (
              <button type="button" onClick={() => void start(false, true)} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="film-render-nomusic" title="Same film without the music bed, sound effects kept: for your own music">
                Render without music
              </button>
            )}
            {fasterExportHint && (
              <span className="text-[11px]" style={{ color: semantic.textMuted }} data-testid="film-faster-hint" title="Chrome's experimental HTML-in-canvas lets the renderer draw the page natively; it is off by default.">
                Faster export: in Chrome, search “canvas draw element” in chrome://flags, enable it and restart.
              </span>
            )}
            <span className="text-[11px]" style={{ color: semantic.textMuted }} data-testid="film-estimate" title="Rough export time on a slow computer; most machines are faster.">
              ~{Math.max(1, Math.round(estimateExportSec(project) / 60))} min to render
            </span>
          </>
        )}
        {onOpenWorkbench && (
          <button
            type="button"
            // Leaving this view unmounts the card and stops a running render: the caller (editInWorkbench) asks before cancelling it, once.
            onClick={() => onOpenWorkbench()}
            className="px-4 py-2 rounded-lg text-xs font-semibold"
            style={choiceStyle(false)}
            data-testid="film-open-workbench"
          >
            {openLabel}
          </button>
        )}
        <RemotionProjectButton project={project} style={choiceStyle(false)} />
        {render.status === 'running' && (
          <span className="text-[11px]" style={{ color: semantic.textSecondary }} data-testid="film-render-status">
            Rendering in this tab with the Remotion web renderer — keep it open.{render.etaMs ? ` ${formatEta(render.etaMs)}.` : ''}
          </span>
        )}
        {render.status === 'error' && <span className="text-[11px]" style={{ color: '#fca5a5' }}>{render.error}</span>}
      </div>
    </div>
  );
};

const STEP_COLORS: Record<FilmStepState, { border: string; num: string; label: string }> = {
  todo: { border: 'var(--border-color)', num: semantic.textMuted, label: 'Waiting' },
  active: { border: 'rgba(232,176,92,0.7)', num: '#e8b05c', label: 'Working…' },
  done: { border: 'rgba(34,197,94,0.45)', num: '#86efac', label: 'Done' },
  warning: { border: 'rgba(232,176,92,0.7)', num: '#e8b05c', label: 'Partly done' },
  skipped: { border: 'var(--border-color)', num: semantic.textMuted, label: 'Skipped' },
  error: { border: 'rgba(248,113,113,0.6)', num: '#fca5a5', label: 'Problem' },
};

/** The seven workflow steps — Product → Capture → Storyboard → Animate → Beat sync → Frame QA → Deliver — with live state. */
export const FilmSteps: React.FC<{ steps: FilmStep[] }> = ({ steps }) => (
  <ol className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2" data-testid="film-steps" aria-label="Film workflow">
    {steps.map((step, i) => {
      const c = STEP_COLORS[step.state];
      return (
        <li
          key={step.id}
          data-step={step.id}
          data-state={step.state}
          className="rounded-xl p-2.5 min-w-0"
          style={{ background: 'var(--bg-card)', border: `1px solid ${c.border}`, opacity: step.state === 'todo' || step.state === 'skipped' ? 0.65 : 1 }}
          title={step.detail ?? c.label}
        >
          <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: c.num }}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <span>{step.state === 'active' ? '●' : step.state === 'done' ? '✓' : step.state === 'error' ? '!' : ''}</span>
          </div>
          <div className="mt-1 text-xs font-semibold truncate">{step.title}</div>
          <div className="text-[10px] truncate" style={{ color: semantic.textMuted }}>{step.sub}</div>
          <div className="mt-1 text-[10px] leading-snug line-clamp-2" style={{ color: semantic.textSecondary }}>{step.detail ?? c.label}</div>
        </li>
      );
    })}
  </ol>
);

export interface FilmDirectorChatProps {
  director: FilmDirector;
  /** Messages to show before the director's own (e.g. the session history). */
  history?: Array<Pick<FilmChatMessage, 'role' | 'content' | 'ts'>>;
  /** Hide the director's own messages (when they are already mirrored into `history`). */
  hideOwnMessages?: boolean;
  onOpenWorkbench?: () => void;
  openLabel?: string;
  /** Opens the Templates picker so shots can be chosen by hand. */
  onPickShots?: () => void;
  /** Called after "New film" clears the conversation (the parent clears its own unsent picks). */
  onNewFilm?: () => void;
  /** Show the finished-film card (off in the workbench, where the film is already loaded). */
  showFilm?: boolean;
}

export const FilmDirectorChat: React.FC<FilmDirectorChatProps> = ({ director, history = [], hideOwnMessages, onOpenWorkbench, openLabel, onPickShots, onNewFilm, showFilm = true }) => {
  const { messages, stage, activity, steps, storyboard, film } = director;
  const shown = hideOwnMessages ? history : [...history, ...messages];
  const plan = storyboard?.plan;
  // The pictures each scene will show (the same assignment the build uses), for the storyboard thumbnails.
  const scenePictures = useMemo(() => (plan && storyboard?.capture ? assignPictures(plan, buildCatalogue(storyboard.capture), { people: storyboard.people ?? 'hide' }) : []), [plan, storyboard?.capture, storyboard?.people]);
  const videos = storyboard?.videos ?? [];
  /** Attached videos sit just before the closing scene, where the build places them. */
  const withVideos = <T,>(steps: T[]): Array<T | { key: string; label: string; detail: string }> => {
    const out: Array<T | { key: string; label: string; detail: string }> = steps.slice();
    out.splice(steps.length > 1 ? steps.length - 1 : steps.length, 0, ...videos.map((v, i) => ({ key: `video-${i}`, label: 'Your video', detail: `${v.sec}s · ${v.name}` })));
    return out;
  };
  return (
    <div className="flex flex-col gap-3" data-testid="film-chat">
      {steps.some((s) => s.state !== 'todo') && (
        // Pinned while the conversation scrolls, so the seven steps stay in view.
        <div className="sticky -top-3 sm:-top-4 z-10 -mx-1 -mt-3 sm:-mt-4 px-1 pt-3 sm:pt-4 pb-1" style={{ background: 'var(--bg-app, #0b0b0d)' }}>
          <FilmSteps steps={steps} />
        </div>
      )}
      {shown.map((m, i) => <FilmMessage key={`${m.ts}-${i}`} message={m} />)}
      {director.resumeOffer && (
        <div className="rounded-xl px-3 py-3 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-default, rgba(255,255,255,0.12))' }} data-testid="resume-offer">
          {(() => {
            const o = director.resumeOffer.action;
            const run = director.resumeOffer.cp.run;
            const title = `A film was interrupted: “${run.request.slice(0, 80)}”`;
            if (o.kind === 'resume') return <>
              <p className="mb-2 font-semibold">{title}</p>
              <p className="mb-2 opacity-80">It stopped at the {o.from} stage. {o.kept} shot{o.kept === 1 ? ' is' : 's are'} already adapted and kept; {o.scenes || 'the remaining'} scene{o.scenes === 1 ? '' : 's'} still to build.</p>
              <div className="flex gap-2"><button type="button" onClick={director.resumeRun} className="px-4 py-2 rounded-lg text-xs font-semibold" style={choiceStyle(true)} data-testid="resume-run">Resume</button><button type="button" onClick={director.discardRun} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="discard-run">Start over</button></div>
            </>;
            if (o.kind === 'needs-input') return <>
              <p className="mb-2 font-semibold">{title}</p>
              <p className="mb-2 opacity-80">It cannot be resumed as it is: {o.needs.join('; ')}.</p>
              <button type="button" onClick={director.discardRun} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="discard-run">Start over</button>
            </>;
            return <>
              <p className="mb-2 font-semibold">{title}</p>
              <p className="mb-2 opacity-80">Nothing to continue from: {o.kind === 'restart' ? o.why : o.why}. Send the request again.</p>
              <button type="button" onClick={director.discardRun} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="discard-run">Dismiss</button>
            </>;
          })()}
        </div>
      )}
      {stage === 'offer' && (
        <div className="flex flex-wrap gap-2" data-testid="inkpress-offer">
          <button type="button" onClick={() => director.chooseTemplate('inkpress')} className="px-4 py-2 rounded-lg text-xs font-semibold" style={choiceStyle(true)}>Use Ink Press</button>
          <button type="button" onClick={() => director.chooseTemplate('local')} className="px-4 py-2 rounded-lg text-xs font-semibold" style={choiceStyle(false)} data-testid="create-without-ai" title="No OpenAI key needed: the film is assembled from your site's real content and the ShotCraft recipes that can show it">Create without AI</button>
          <button type="button" onClick={() => director.chooseTemplate('director')} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} title="Create with AI: the director plans the film and adapts recipe source through your OpenAI key">Let the director pick shots (with AI)</button>
          <button type="button" onClick={director.coCreate} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="cocreate-start" title="The director proposes a product check, a look and a shot plan; you confirm each step">Work it out together</button>
          {onPickShots && <button type="button" onClick={onPickShots} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)}>Choose shot cards…</button>}
        </div>
      )}
      {(stage === 'brief' || stage === 'direction' || stage === 'mapping') && (
        <div className="flex flex-wrap gap-2" data-testid="guided-choices" data-step={stage}>
          {stage === 'direction'
            ? ['A', 'B', 'C'].slice(0, 3).map((letter) => (
                <button key={letter} type="button" onClick={() => director.send(letter)} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)}>Use {letter}</button>
              ))
            : null}
          <button type="button" onClick={() => director.send('looks right')} className="px-4 py-2 rounded-lg text-xs font-semibold" style={choiceStyle(true)} data-testid="guided-accept">
            {stage === 'brief' ? 'Looks right — next' : stage === 'direction' ? 'Use my recommendation' : 'Looks right — write the storyboard'}
          </button>
          <button type="button" onClick={() => director.send('you decide')} className="px-4 py-2 rounded-lg text-xs" style={choiceStyle(false)} data-testid="guided-decide">You decide</button>
        </div>
      )}
      {(stage === 'storyboarding' || stage === 'building') && (
        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: semantic.textSecondary }} role="status">
            {stage === 'storyboarding' ? 'Storyboarding…' : 'Building the film…'}
          </span>
          <button type="button" onClick={director.stop} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.5)', color: '#fca5a5' }} data-testid="film-stop">
            ■ Stop
          </button>
        </div>
      )}
      {(stage === 'offer' || stage === 'brief' || stage === 'direction' || stage === 'mapping' || stage === 'plan' || stage === 'film') && (
        <div>
          <button type="button" onClick={() => { director.reset(); onNewFilm?.(); }} className="px-3 py-1.5 rounded-lg text-xs" style={choiceStyle(false)} data-testid="film-new" title="Clear this conversation and start a different film">
            ↺ New film
          </button>
        </div>
      )}
      {stage === 'plan' && director.storyboard?.capture && peoplePictureUrls(director.storyboard.capture).size > 0 && (
        <div className="flex flex-col gap-2 rounded-xl p-2" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-color)' }} data-testid="film-people">
          <span className="text-[11px]" style={{ color: semantic.textMuted }}>
            This site shows people or what customers said about it. Show them in the film? (Left out unless you say so.)
          </span>
          <div className="flex gap-2">
            {(['hide', 'show'] as const).map((v) => (
              <button key={v} type="button" onClick={() => director.setPeople(v)} className="px-3 py-1.5 rounded-lg text-xs" style={choiceStyle((director.storyboard?.people ?? 'hide') === v)} data-testid={`film-people-${v}`}>
                {v === 'hide' ? 'Leave them out' : 'Show people and testimonials'}
              </button>
            ))}
          </div>
        </div>
      )}
      {stage === 'plan' && director.storyboard && (
        <div className="flex flex-col gap-2 rounded-xl p-2" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-color)' }} data-testid="film-broll">
          <span className="text-[11px]" style={{ color: semantic.textMuted }}>
            {director.storyboard.plan.scenes.some(isBroll)
              ? `Stock B-roll: ${director.storyboard.plan.scenes.filter(isBroll).length} short cutaway${director.storyboard.plan.scenes.filter(isBroll).length === 1 ? '' : 's'} from Pexels between your site's shots. Swap or remove each one below.`
              : 'Stock B-roll: none in this film. Short stock cutaways from Pexels can go between your site\'s shots (one per 15 seconds at most).'}
          </span>
          <div className="flex gap-2">
            {([true, false] as const).map((on) => (
              <button
                key={String(on)}
                type="button"
                disabled={director.brollBusy}
                onClick={() => void director.setBroll(on)}
                className="px-3 py-1.5 rounded-lg text-xs"
                style={choiceStyle(director.storyboard!.plan.scenes.some(isBroll) === on)}
                data-testid={`film-broll-${on ? 'on' : 'off'}`}
              >
                {on ? 'B-roll on' : 'B-roll off'}
              </button>
            ))}
            {director.brollBusy && <span className="text-[11px] self-center" style={{ color: semantic.textMuted }} role="status">Finding clips…</span>}
          </div>
        </div>
      )}
      {(stage === 'plan' || (stage === 'film' && director.film)) && (
        <FilmSoundsPanel director={director} />
      )}
      {(stage === 'direction' || stage === 'plan') && director.styleframes.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl p-2" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-color)' }} data-testid="film-styleframes">
          <span className="text-[11px]" style={{ color: semantic.textMuted }}>
            {stage === 'plan' ? (director.styleframes[0]?.kind === 'storyboard' ? "Styleframes of your storyboard's first shots, with your site's pictures, before any video is made:" : 'Styleframes of the chosen direction (the opening, your site, the close), before any video is made:') : "The options as frames (a real page and the closing logo in each direction's colours):"}
          </span>
          <div className="flex flex-wrap gap-3">
            {director.styleframes.map((sf, i) => (
              <div key={sf.direction + i} className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold" style={{ color: semantic.textSecondary }}>{stage === 'plan' ? sf.direction : `${String.fromCharCode(65 + i)} · ${sf.direction}`}</span>
                <div className="flex gap-1">
                  {sf.frames.map((src, k) => (
                    <img key={src} src={src} alt={`${sf.direction}, frame ${k + 1}`} className="h-20 rounded object-cover" style={{ border: '1px solid var(--border-color)' }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {activity.length > 0 && <ActivityList items={activity} />}
      {storyboard?.capture && (storyboard.capture.logo || storyboard.capture.images?.length) ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl p-2" style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid var(--border-color)' }} data-testid="site-assets">
          <span className="text-[11px] mr-1" style={{ color: semantic.textMuted }}>From {storyboard.capture.title || 'your site'}:</span>
          {storyboard.capture.logo && (
            <img src={storyboard.capture.logo} alt="Site logo" title="Logo — goes on the title cards" className="h-10 max-w-[140px] rounded object-contain p-1" style={{ background: '#fff' }} />
          )}
          {(storyboard.capture.images ?? []).map((src, i) => (
            <img key={src} src={src} alt={`Site image ${i + 1}`} title="Site image — used in the product shots" className="h-10 w-16 rounded object-cover" />
          ))}
        </div>
      ) : null}
      {plan && (stage === 'plan' || stage === 'building') && (
        <PlanCard
          testId="director-plan"
          eyebrow={storyboard?.source === 'director' ? 'MOTION DIRECTOR STORYBOARD' : 'INK PRESS STORYBOARD'}
          title={plan.title}
          meta={`${plan.scenes.length + videos.length} scenes · ${Math.round(plan.scenes.reduce((sum, sc) => sum + sc.durationSec, 0) + videos.reduce((sum, v) => sum + v.sec, 0))}s${personalisesWithSite(storyboard?.capture) ? ' · uses your site' : storyboard?.capture ? ' · uses your site\'s words only' : ''}`}
          steps={withVideos(plan.scenes.map((scene, i) => {
            const startSec = plan.scenes.slice(0, i).reduce((sum, sc) => sum + sc.durationSec, 0);
            const template = scene.kind === 'shot' ? resolveMotionTemplate(scene.recipeId) : undefined;
            const brandScene = scene.kind === 'shot' && isBrandScene(scene.recipeId) ? BRAND_SCENES[scene.recipeId] : undefined;
            const onSite = Boolean(template && storyboard?.capture && isProductTextureShot(template.componentName));
            return {
              key: `${i}-${scene.recipeId || 'title'}`,
              label: template ? motionTemplateTitle(template) : brandScene ? brandScene.title : 'Title card',
              detail: [sceneDetail(scene, startSec), !scene.asset && onSite && 'shows your site', template && storyboard?.capture && drawsSampleScreen(template) && 'sample screen + your page beside it'].filter(Boolean).join(' · '),
              media: template ? (
                <StoryboardShot recipe={template} site={scenePictures[i]?.crops[0] ?? scenePictures[i]?.screens[0] ?? sitePicture(storyboard?.capture, i)} />
              ) : isBroll(scene) && scene.broll?.url ? (
                <BrollTile
                  clip={scene.broll}
                  busy={director.brollBusy || stage !== 'plan'}
                  onSwap={() => void director.swapBrollAt(i)}
                  onRemove={() => void director.removeBrollAt(i)}
                />
              ) : (
                // A title card shows its words on the film's colours, so it is not an empty tile beside a shot preview.
                <div
                  style={{ aspectRatio: '16 / 9', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, textAlign: 'center', borderRadius: 8, background: plan.palette.background, color: plan.palette.text, fontWeight: 700, fontSize: 18 }}
                >
                  {scene.headline.replace(/\*/g, '') || brandScene?.title || 'Title card'}
                </div>
              ),
            };
          }))}
          onApprove={() => void director.approve()}
          onReject={director.revise}
          busy={stage === 'building'}
          approveLabel={stage === 'building' ? 'Building…' : 'Approve & build film'}
          rejectLabel="Revise"
        />
      )}
      {showFilm && film && stage === 'film' && <FilmResultCard project={film.project} onOpenWorkbench={onOpenWorkbench} openLabel={openLabel} onRendered={director.markDelivered} />}
    </div>
  );
};

/** The site picture a storyboard row will show (the same rotation the build uses). */
const sitePicture = (capture: SiteCapture | null | undefined, i: number): string | null => {
  if (!capture) return null;
  const pool = [...(capture.assets ?? []).map((a) => a.url), ...(capture.crops ?? []), ...(capture.page?.url ? [capture.page.url] : [])].filter(Boolean);
  return pool.length ? pool[i % pool.length] : null;
};

/** A stock B-roll row: the clip's poster (plays on hover), its search words and credit, and Swap / Remove. */
const BrollTile: React.FC<{ clip: BrollClip; busy: boolean; onSwap: () => void; onRemove: () => void }> = ({ clip, busy, onSwap, onRemove }) => {
  const [hover, setHover] = React.useState(false);
  return (
    <div className="flex flex-col gap-1" data-testid="broll-tile">
      <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} style={{ aspectRatio: '16 / 9', borderRadius: 8, overflow: 'hidden', background: '#000' }}>
        {hover ? (
          <video src={clip.url} muted autoPlay loop playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <img src={clip.poster || undefined} alt={`Stock clip: ${clip.query}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        )}
      </div>
      <span className="text-[10px]" style={{ color: semantic.textMuted }}>
        "{clip.query}" · {clip.credit.author || 'Pexels'} on Pexels
      </span>
      <div className="flex gap-1">
        <button type="button" disabled={busy} onClick={onSwap} className="px-2 py-1 rounded-md text-[11px]" style={choiceStyle(false)} data-testid="broll-swap">Swap</button>
        <button type="button" disabled={busy} onClick={onRemove} className="px-2 py-1 rounded-md text-[11px]" style={choiceStyle(false)} data-testid="broll-remove">Remove</button>
      </div>
    </div>
  );
};

/** A storyboard row: the recipe's motion preview (plays on hover) with the site picture it will carry. */
const StoryboardShot: React.FC<{ recipe: MotionTemplate; site: string | null }> = ({ recipe, site }) => {
  const [hover, setHover] = React.useState(false);
  return (
    <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <RecipePreview recipe={recipe} playing={hover} site={site} />
    </div>
  );
};

export default FilmDirectorChat;
