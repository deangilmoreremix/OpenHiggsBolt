// One gallery reel: a logo-free demo clip from the template video library, then the same clip personalized by the app's own renderer.
// Part A (before-after-slider-scrub card, retimed so the personalized side dominates): the divider rests at 4%, winds up,
// flings to 84%, settles at 80%, holds, eases back only to 66% — the personalized render underneath is offset past its opening
// scene, so both sides show the same footage frame for frame. Then the divider glides fully across.
// Part B: the complete personalized video plays from the start — opening scene, video, end card or closing scene.
import React from 'react';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Easing, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition';
import { sceneLengths, totalDurationInFrames } from '@/shared/personalization/preview/presets';
import type { PreviewInputProps } from '@/shared/personalization/preview/types';
import { silent } from './buildInput';
import { useInjectedMasks } from './useInjectedMasks';
import { EASE, SpeedBlur, mix, ramp, softShadow, velocity } from './lib/Polish';

const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

// part A timeline — card values up to SCRUB, then the reveal completes
const REST_POS = 4;
const PRE = 10;
const T0 = 14;
const FLING = 26;
const BOUNCE = 38;
const HOLD = 74;
const SCRUB = 112;
const FULL = 136; // divider reaches 100%, then ~1 s fully personalized before part B
// Source clips are >= 204 frames and part A starts <= 30 frames in, so keep this <= 170.
export const SLIDER_FRAMES = 170; // then part B starts
const XFADE = 10;

const posAt = (f: number): number => {
  if (f < T0) return mix(REST_POS, REST_POS - 1, ramp(f, PRE, T0 - PRE, EASE.smooth));
  if (f < FLING) return mix(REST_POS - 1, 84, ramp(f, T0, FLING - T0, EASE.out));
  if (f < BOUNCE) return mix(84, 80, ramp(f, FLING, BOUNCE - FLING, EASE.smooth));
  if (f < HOLD) return 80;
  if (f < SCRUB) return mix(80, 66, ramp(f, HOLD, SCRUB - HOLD, EASE.smooth));
  return mix(66, 101, ramp(f, SCRUB, FULL - SCRUB, EASE.smooth));
};

// Part B starts XFADE frames before part A ends, so the reel ends exactly when the personalized video does.
export const reelDuration = (p: PreviewInputProps) => SLIDER_FRAMES - XFADE + Math.max(1, totalDurationInFrames(p.settings));

const Tag: React.FC<{ label: string; x: number; top: number; after?: boolean; align?: 'left' | 'right' }> = ({ label, x, top, after, align = 'left' }) => (
  <div
    style={{
      position: 'absolute',
      [align]: x,
      top,
      height: 60,
      padding: '0 26px 0 20px',
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      borderRadius: 30,
      background: after ? 'rgba(8,8,12,0.84)' : 'rgba(255,255,255,0.92)',
      border: after ? '1px solid rgba(148,135,214,0.5)' : '1px solid rgba(16,18,26,0.12)',
      boxShadow: softShadow(after ? 12 : 6),
      fontFamily: SANS,
      fontSize: 28,
      fontWeight: 650,
      color: after ? '#ffffff' : '#2a2c33',
      whiteSpace: 'nowrap',
    }}
  >
    <span style={{ width: 12, height: 12, borderRadius: 6, background: after ? '#9487d6' : '#9a9ca4' }} />
    {label}
  </div>
);

const Personalized: React.FC<{ p: PreviewInputProps; sound?: boolean }> = ({ p, sound = true }) => (
  <PersonalizationComposition {...(sound ? p : silent(p))} />
);

// Music level under the voiceover, and its fades. One bed plays for the whole reel (slider, opening scene, video, closing scene).
const MUSIC_VOLUME = 0.3;
const MUSIC_FADE_IN = 18;
const MUSIC_FADE_OUT = 36;

export const BeforeAfterReel: React.FC<{ input: PreviewInputProps; video: string; businessName: string; music: string; masks?: string | null; compareFrom?: number }> = ({ input, video, businessName, music, masks = null, compareFrom = 0 }) => {
  const frame = useCurrentFrame();
  useInjectedMasks(input.settings.cutout?.enabled ? input.videoUrl : null, masks);
  const { durationInFrames, width: W, height: H } = useVideoConfig();
  const narrow = W < 1500; // 9:16, 1:1 and 4:5: the two tags stack instead of sitting side by side
  const musicVolume = (f: number) =>
    MUSIC_VOLUME * Math.min(1, f / MUSIC_FADE_IN) * Math.min(1, Math.max(0, (durationInFrames - f) / MUSIC_FADE_OUT));
  // Part A compares the same moment of the footage on both sides, starting just after the brand transition.
  const intro = sceneLengths(input.settings).intro + compareFrom;
  const x = (Math.min(100, posAt(frame)) / 100) * W;
  const vx = velocity((f) => (Math.min(100, posAt(f)) / 100) * W, frame);
  const speed = Math.abs(vx);
  const squish = 1 + Math.min(speed / 110, 1) * 0.18;
  const press = 1 - 0.06 * Math.sin(Math.PI * ramp(frame, PRE, FLING - PRE, EASE.linear));
  const handleOut = ramp(frame, FULL - 6, 8, EASE.smooth);
  const partA = 1 - interpolate(frame, [SLIDER_FRAMES - XFADE, SLIDER_FRAMES], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.ease) });

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <Audio src={staticFile(`music/${music}.mp3`)} volume={musicVolume} />
      {/* part B: the full personalized video from its first frame */}
      <Sequence from={SLIDER_FRAMES - XFADE}>
        <Personalized p={input} />
      </Sequence>

      {/* part A: original vs personalized, same footage */}
      {frame < SLIDER_FRAMES && (
        <AbsoluteFill style={{ opacity: partA }}>
          <OffthreadVideo src={staticFile(`sources/${video}.mp4`)} startFrom={compareFrom} muted style={{ width: W, height: H, objectFit: 'cover' }} />
          <Tag label={narrow ? 'Original' : 'Original demo'} x={narrow ? 24 : 40} align="right" top={narrow ? 116 : 40} />
          <AbsoluteFill style={{ clipPath: `inset(0 ${Math.max(0, W - x)}px 0 0)` }}>
            <Sequence from={-intro}>
              <Personalized p={input} sound={false} />
            </Sequence>
            <Tag label={`Personalized for ${businessName}`} x={narrow ? 40 : 290} after top={40} />
          </AbsoluteFill>
          <div style={{ position: 'absolute', left: x - 28, top: 0, width: 28, height: H, background: 'linear-gradient(90deg, rgba(8,8,12,0), rgba(8,8,12,0.16))' }} />
          <AbsoluteFill style={{ opacity: 1 - handleOut }}>
            <SpeedBlur vx={vx} amount={0.12} max={14}>
              <div style={{ position: 'absolute', left: x - 1.5, top: 0, width: 3, height: H, background: '#fff', boxShadow: '0 0 0 1px rgba(16,18,26,0.12), 0 0 26px rgba(16,18,26,0.3)' }} />
              <div
                style={{
                  position: 'absolute', left: x - 44, top: H / 2 - 44, width: 88, height: 88, borderRadius: 44,
                  background: 'linear-gradient(180deg, #ffffff, #f4f4f2)', border: '1px solid rgba(16,18,26,0.14)',
                  boxShadow: `inset 0 1px 0 #ffffff, ${softShadow(14 + Math.min(speed / 8, 18))}`,
                  transform: `scale(${press * squish}, ${press})`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
                }}
              >
                <svg width={42} height={24} viewBox="0 0 36 20">
                  <path d="M11 3 L4 10 L11 17" fill="none" stroke="#4b4e57" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M25 3 L32 10 L25 17" fill="none" stroke="#4b4e57" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </SpeedBlur>
          </AbsoluteFill>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
