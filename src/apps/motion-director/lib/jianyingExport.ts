import { isMusicTrack, type ClipData, type ProjectData } from '../types';
import { OUTPUT_AUDIO_OFFSET_F } from './buildFilm';
import { sceneTrackOf } from './filmAssembly';
import { makeZip, type ZipEntry } from './zip';

/**
 * The JianYing (CapCut China) draft export, ported from upstream video-shotcraft references/jianying-export.md:
 *  - a plate: the film rendered with no captions and no sound;
 *  - the timeline in frames: one plate segment per shot, the caption lines (the same line across neighbouring shots
 *    merged into one), every sound effect and the music with its volume and head trim;
 *  - the sounds placed where JianYing plays them: without the app's output-offset correction (that offset belongs to
 *    the app's encoder, not to JianYing's playback), so each cue starts OUTPUT_AUDIO_OFFSET_F later than in the film.
 * The zip carries upstream's installers (mac_draft.py, windows_draft.py, Apache-2.0) and build_draft.py, which builds
 * the draft with pyJianYingDraft on the person's own computer, where JianYing and its draft folder are.
 */

export interface JianyingTimeline {
  name: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  plate: string;
  shots: Array<[string, number, number]>;
  captions: Array<[string, number, number]>;
  captionStyle: { size: number; color: [number, number, number]; transformY: number };
  /** [file, startFrame, durationFrames, volume, trimFrames] */
  sfx: Array<[string, number, number, number, number]>;
  music: Array<[string, number, number, number, number]>;
}

const isCaption = (c: ClipData) => c.cardId === 'inkpress-caption';
const isAudio = (c: ClipData) => c.cardId === 'audio-clip';

/** The film for the plate: no captions and no sound (video clips muted); everything else draws exactly as in the film. */
export function plateProject(project: ProjectData): ProjectData {
  return {
    ...project,
    tracks: project.tracks
      .filter((t) => !isMusicTrack(t))
      .map((t) => ({ ...t, clips: t.clips.filter((c) => !isCaption(c) && !isAudio(c)).map((c) => (c.cardId === 'video-clip' || c.cardId === 'clip-card' ? { ...c, props: { ...c.props, muted: true } } : c)) })),
  };
}

const end = (c: ClipData) => c.start + c.duration;
const plainText = (s: unknown) => String(s ?? '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();

/** A file name for an audio address, unique inside the zip (same address = same file). */
function audioNames(urls: string[]): Map<string, string> {
  const names = new Map<string, string>();
  const used = new Set<string>();
  for (const url of urls) {
    if (names.has(url)) continue;
    const base = (url.split('?')[0].split('/').pop() || 'sound.mp3').replace(/[^\w.-]+/g, '-').slice(-60) || 'sound.mp3';
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = base.replace(/(\.[^.]+)?$/, `-${i}$1`);
    used.add(name.toLowerCase());
    names.set(url, `audio/${name}`);
  }
  return names;
}

export function jianyingTimeline(project: ProjectData, opts: { name?: string } = {}): { timeline: JianyingTimeline; audio: Map<string, string> } {
  const fps = project.fps || 30;
  const clips = project.tracks.flatMap((t) => t.clips);
  const totalFrames = Math.max(0, ...clips.map(end));
  const shotClips = (sceneTrackOf(project)?.clips ?? []).slice().sort((a, b) => a.start - b.start);
  // Shots back to back from 0 to the end: a gap or overlap between clips is closed at the later shot's start.
  const shots: JianyingTimeline['shots'] = shotClips.map((c, i) => [String(c.label ?? c.cardId).slice(0, 40), i === 0 ? 0 : Math.round(c.start), i === shotClips.length - 1 ? Math.round(Math.max(end(c), totalFrames)) : Math.round(shotClips[i + 1].start)]);
  const captions: JianyingTimeline['captions'] = [];
  for (const c of clips.filter(isCaption).sort((a, b) => a.start - b.start)) {
    const text = plainText(c.props.text);
    if (!text) continue;
    const prev = captions[captions.length - 1];
    // The same line carried across neighbouring shots is one caption (upstream: merge adjacent identical text).
    if (prev && prev[0] === text && Math.abs(prev[2] - c.start) <= 1) prev[2] = Math.round(end(c));
    else captions.push([text, Math.round(c.start), Math.round(end(c))]);
  }
  const musicIds = new Set(project.tracks.filter(isMusicTrack).flatMap((t) => t.clips.map((c) => c.id)));
  const audioClips = clips.filter(isAudio).filter((c) => /^(https?:|motion-studio\/)/.test(String(c.props.file ?? '')));
  const audio = audioNames(audioClips.map((c) => String(c.props.file)));
  const cue = (c: ClipData, shift: number): [string, number, number, number, number] => [
    audio.get(String(c.props.file)) as string,
    Math.max(0, Math.round(c.start + shift)),
    Math.max(1, Math.round(c.duration)),
    Math.round(Math.min(2, Math.max(0, Number(c.props.volume ?? 1))) * 100) / 100,
    Math.max(0, Math.round(Number(c.inOffset ?? 0))),
  ];
  const isMusic = (c: ClipData) => musicIds.has(c.id) || /bgmlib/.test(String(c.props.file));
  const sfx = audioClips.filter((c) => !isMusic(c)).map((c) => cue(c, OUTPUT_AUDIO_OFFSET_F));
  const music = audioClips.filter(isMusic).map((c) => cue(c, 0));
  return {
    timeline: {
      name: (opts.name ?? project.name ?? 'Motion Director film').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 60) || 'Motion Director film',
      width: project.width,
      height: project.height,
      fps,
      totalFrames: Math.round(totalFrames),
      plate: 'plate.mp4',
      shots,
      captions,
      // Upstream's calibrated caption look (Mac 11.2): white captions, centred, low in the frame.
      captionStyle: { size: 6, color: [1, 1, 1], transformY: -0.78 },
      sfx,
      music,
    },
    audio,
  };
}

/** Microsecond boundaries of consecutive segments (upstream rule: both ends rounded on their own). */
export const f2us = (f: number, fps: number): number => Math.round((f * 1_000_000) / fps);

const README = (t: JianyingTimeline) => `# ${t.name}: JianYing draft

This folder rebuilds the film as an editable JianYing (CapCut China) draft on your computer.

- \`plate.mp4\`: the film with no captions and no sound (${t.width}×${t.height}, ${t.fps} fps).
- \`audio/\`: the sound effects and music.
- \`timeline.json\`: ${t.shots.length} shots, ${t.captions.length} caption lines, ${t.sfx.length} sound effects${t.music.length ? ', the music' : ''}.
- \`build_draft.py\`: builds the draft with pyJianYingDraft; \`mac_draft.py\` / \`windows_draft.py\` install it (from video-shotcraft, Apache-2.0, see NOTICE).

In JianYing you can then change every caption (wording, size, colour), the speed, order and colour of each shot, and every sound and its volume. The motion inside each shot is baked into the plate.

## Build and install

Quit JianYing first, then in this folder:

\`\`\`
python3 -m venv .venv
.venv/bin/pip install "pyJianYingDraft==0.3.*"      # Windows: .venv\\Scripts\\pip
.venv/bin/python build_draft.py                      # builds ./staging/${t.name} (check it)
.venv/bin/python build_draft.py install              # builds and installs it into JianYing's drafts
\`\`\`

- Mac: tested by upstream with JianYing Pro 11.2. JianYing on Mac needs a plain draft of yours on this computer to copy its device fields from (see mac_draft.py); the media is bundled into the draft.
- Windows: built the supported way, not yet tested by upstream on a real machine: try a short film first. If the draft does not show up, open and close any draft, or restart JianYing.
- JianYing upgrades and encrypts a plain draft when it opens it. To change the film again, export a new draft from Motion Director.
`;

/**
 * The JianYing zip. `renderPlate` renders the plate (the app's MP4 export of `plateProject`); `fetchFile` reads a sound
 * or a script by address (relative addresses are this site's).
 */
export async function jianyingZip(
  project: ProjectData,
  deps: { renderPlate: (p: ProjectData) => Promise<Blob>; fetchFile: (url: string) => Promise<Uint8Array>; name?: string },
): Promise<{ zip: Uint8Array; filename: string; timeline: JianyingTimeline }> {
  const { timeline, audio } = jianyingTimeline(project, { name: deps.name });
  const dir = timeline.name.replace(/\s+/g, '-');
  const plate = new Uint8Array(await (await deps.renderPlate(plateProject(project))).arrayBuffer());
  const entries: ZipEntry[] = [
    { path: `${dir}/README.md`, data: README(timeline) },
    { path: `${dir}/timeline.json`, data: `${JSON.stringify(timeline, null, 2)}\n` },
  ];
  for (const script of ['build_draft.py', 'mac_draft.py', 'windows_draft.py', 'NOTICE']) {
    entries.push({ path: `${dir}/${script}`, data: await deps.fetchFile(`/motion-studio/jianying/${script}`) });
  }
  for (const [url, name] of audio) entries.push({ path: `${dir}/${name}`, data: await deps.fetchFile(/^https?:/.test(url) ? url : `/${url}`) });
  entries.push({ path: `${dir}/plate.mp4`, data: plate });
  return { zip: await makeZip(entries), filename: `${dir}-jianying.zip`, timeline };
}
