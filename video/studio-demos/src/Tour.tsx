// Tour — every studio in one video. Intro lockup → four category chapters, each followed by a
// highlight (click → result) of every studio in it, with a lower-third naming the studio → outro.
// Reuses the promos' tokens and motion voice (same easing, same cyan/violet accents).
// Deterministic: all motion is a function of the frame.
import React from 'react';
import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { EASE, T } from './tokens';

export type TourItem =
  | { kind: 'intro'; from: number; dur: number }
  | { kind: 'chapter'; from: number; dur: number; index: number; title: string; names: string[] }
  | { kind: 'clip'; from: number; dur: number; id: string; name: string; tagline: string; category: string; number: number; of: number }
  | { kind: 'outro'; from: number; dur: number };
export type TourData = { fps: number; total: number; studios: number; items: TourItem[]; chapters: { title: string; count: number; startSec: number }[] };

const bz = (p: readonly [number, number, number, number]) => Easing.bezier(p[0], p[1], p[2], p[3]);
const ramp = (f: number, a: number, b: number, easing?: (t: number) => number) =>
  interpolate(f, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing });

const Wordmark: React.FC<{ size: number }> = ({ size }) => (
  <div style={{ fontFamily: T.font, fontSize: size, fontWeight: 760, letterSpacing: '-0.03em', color: T.ink }}>SmartVideo GO</div>
);

const Intro: React.FC<{ studios: number; dur: number }> = ({ studios, dur }) => {
  const f = useCurrentFrame();
  const a = ramp(f, 0, 18, bz(EASE.move));
  const settle = interpolate(f, [0, 26], [1.1, 1], { extrapolateRight: 'clamp', easing: bz(EASE.settle) });
  const rule = ramp(f, 14, 44, bz(EASE.move));
  const sub = ramp(f, 30, 50, bz(EASE.move));
  const out = 1 - ramp(f, dur - 10, dur);
  return (
    <AbsoluteFill style={{ background: T.bg, alignItems: 'center', justifyContent: 'center', fontFamily: T.font, opacity: out }}>
      <div style={{ opacity: a, transform: `scale(${settle})`, textAlign: 'center' }}>
        <Wordmark size={132} />
        <div style={{ margin: '26px auto 0', height: 6, width: 520 * rule, borderRadius: 3, background: `linear-gradient(90deg, ${T.accent}, ${T.violet})` }} />
        <div style={{ marginTop: 30, fontSize: 54, fontWeight: 560, color: T.inkDim, opacity: sub, transform: `translateY(${(1 - sub) * 12}px)` }}>
          {studios} studios. One platform.
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Chapter: React.FC<{ item: Extract<TourItem, { kind: 'chapter' }> }> = ({ item }) => {
  const f = useCurrentFrame();
  const a = ramp(f, 0, 14, bz(EASE.move));
  const out = 1 - ramp(f, item.dur - 8, item.dur);
  const rule = ramp(f, 8, 34, bz(EASE.move));
  return (
    <AbsoluteFill style={{ background: T.bg, justifyContent: 'center', padding: '0 200px', fontFamily: T.font, opacity: out }}>
      <div style={{ opacity: a, transform: `translateY(${(1 - a) * 18}px)` }}>
        <div style={{ fontSize: 30, fontWeight: 650, letterSpacing: '0.3em', textTransform: 'uppercase', color: T.accent }}>
          Chapter {item.index}
        </div>
        <div style={{ marginTop: 18, fontSize: 124, fontWeight: 760, letterSpacing: '-0.03em', color: T.ink, lineHeight: 1.02 }}>{item.title}</div>
        <div style={{ marginTop: 26, height: 6, width: 420 * rule, borderRadius: 3, background: `linear-gradient(90deg, ${T.accent}, ${T.violet})` }} />
        <div style={{ marginTop: 30, fontSize: 34, fontWeight: 500, color: T.inkDim, lineHeight: 1.45, maxWidth: 1500 }}>{item.names.join('  ·  ')}</div>
      </div>
    </AbsoluteFill>
  );
};

const SCALE = 0.84;
const CLIP_W = 1920 * SCALE;
const CLIP_H = 1080 * SCALE;

const Clip: React.FC<{ item: Extract<TourItem, { kind: 'clip' }> }> = ({ item }) => {
  const f = useCurrentFrame();
  const fade = ramp(f, 0, 6) * (1 - ramp(f, item.dur - 6, item.dur));
  const lt = ramp(f, 6, 20, bz(EASE.move));
  const left = (1920 - CLIP_W) / 2;
  return (
    <AbsoluteFill style={{ background: T.bg, opacity: fade }}>
      <div
        style={{
          position: 'absolute', left, top: 30, width: CLIP_W, height: CLIP_H, borderRadius: T.radius, overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.10)', boxShadow: `0 30px 90px rgba(0,0,0,0.55), 0 0 60px ${T.accentSoft}`,
        }}
      >
        <OffthreadVideo src={staticFile(`tour/${item.id}.mp4`)} muted style={{ width: 1920, height: 1080, transformOrigin: '0 0', transform: `scale(${SCALE})` }} />
      </div>
      <div
        style={{
          position: 'absolute', left, width: CLIP_W, top: 30 + CLIP_H + 18, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
          fontFamily: T.font, opacity: lt, transform: `translateY(${(1 - lt) * 14}px)`,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 22 }}>
          <span style={{ fontSize: 30, fontWeight: 650, color: T.accent, fontVariantNumeric: 'tabular-nums' }}>
            {String(item.number).padStart(2, '0')}
            <span style={{ color: T.inkDim, fontWeight: 500 }}> / {item.of}</span>
          </span>
          <span style={{ fontSize: 58, fontWeight: 720, letterSpacing: '-0.02em', color: T.ink }}>{item.name}</span>
        </span>
        <span style={{ fontSize: 32, fontWeight: 500, color: T.inkDim }}>{item.tagline}</span>
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const a = ramp(f, 0, 16, bz(EASE.move));
  const settle = interpolate(f, [0, 22], [1.1, 1], { extrapolateRight: 'clamp', easing: bz(EASE.settle) });
  const rule = ramp(f, 14, 40, bz(EASE.move));
  const sub = ramp(f, 26, 46, bz(EASE.move));
  return (
    <AbsoluteFill style={{ background: T.bg, alignItems: 'center', justifyContent: 'center', fontFamily: T.font }}>
      <div style={{ opacity: a, transform: `scale(${settle})`, textAlign: 'center' }}>
        <Wordmark size={132} />
        <div style={{ margin: '26px auto 0', height: 6, width: 520 * rule, borderRadius: 3, background: `linear-gradient(90deg, ${T.accent}, ${T.violet})` }} />
        <div style={{ marginTop: 30, fontSize: 52, fontWeight: 560, color: T.inkDim, opacity: sub, transform: `translateY(${(1 - sub) * 12}px)` }}>
          Every studio. One platform.
        </div>
      </div>
      <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: ramp(f, dur - 10, dur) }} />
    </AbsoluteFill>
  );
};

const sfx = (file: string, from: number, volume: number) => (
  <Sequence key={`${file}-${from}`} from={Math.max(0, from)} durationInFrames={90}>
    <Audio src={staticFile(`sfx/${file}`)} volume={volume} />
  </Sequence>
);

// Narration cues: one line per intro / chapter card / outro (files under public/vo).
const VO_CHAPTER: Record<string, string> = {
  Create: 'tour-create',
  'Edit & transform': 'tour-edit',
  Automate: 'tour-automate',
  'Grow & publish': 'tour-grow',
};
const voiceFor = (it: TourItem): { file: string; at: number } | null => {
  if (it.kind === 'intro') return { file: 'tour-intro', at: it.from + 8 };
  if (it.kind === 'chapter') return VO_CHAPTER[it.title] ? { file: VO_CHAPTER[it.title], at: it.from + 6 } : null;
  if (it.kind === 'outro') return { file: 'tour-outro', at: it.from + 10 };
  return null;
};

export const Tour: React.FC<{ tour: TourData }> = ({ tour }) => (
  <AbsoluteFill style={{ background: T.bg }}>
    <style>{`@font-face{font-family:'AppSans';src:url(${staticFile('fonts/personalization-sans-latin.woff2')}) format('woff2');font-weight:100 900;}`}</style>
    {tour.items.map((it) => (
      <Sequence key={`${it.kind}-${it.from}`} from={it.from} durationInFrames={it.dur}>
        {it.kind === 'intro' ? <Intro studios={tour.studios} dur={it.dur} /> : null}
        {it.kind === 'chapter' ? <Chapter item={it} /> : null}
        {it.kind === 'clip' ? <Clip item={it} /> : null}
        {it.kind === 'outro' ? <Outro dur={it.dur} /> : null}
      </Sequence>
    ))}
    {/* sound: a soft snap on every cut, a whoosh into each chapter, sparkle as the title lands */}
    {tour.items.map((it) =>
      it.kind === 'clip' ? sfx('transition-snap.mp3', it.from + 2, 0.3)
        : it.kind === 'chapter' ? sfx('whoosh-big.mp3', it.from, 0.45)
          : it.kind === 'intro' ? sfx('sparkle.mp3', it.from + 14, 0.4)
            : sfx('transition-snap.mp3', it.from + 2, 0.45),
    )}
    {tour.items.map((it) => {
      const v = voiceFor(it);
      return v ? (
        <Sequence key={`vo-${v.file}`} from={v.at} durationInFrames={300}>
          <Audio src={staticFile(`vo/${v.file}.mp3`)} volume={1} />
        </Sequence>
      ) : null;
    })}
  </AbsoluteFill>
);
