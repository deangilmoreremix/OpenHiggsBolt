// SmartVideo GO — before/after personalization, from the before-after-slider-scrub card.
// Same frame twice: BEFORE is the generic viral template, AFTER is that template personalized for one
// business. The divider rests at 8%, winds up, flings to 76%, bounces to 70%, holds, then sweeps slowly
// to 40% (card timing verbatim, ~5:1 fling-to-sweep speed). Two changes for the landing page: the rest
// position is 4% (card: 8%) because this ad's headline starts ~6% in and an 8% sliver showed cut-off
// text; and after the card's 40f hold the divider glides back to rest, so the loop restarts seamlessly.
// Example pair generated with ElevenLabs for a fictional business (Harbor Bean Coffee Co.).
import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { EASE, Grain, SpeedBlur, mix, ramp, softShadow, tracking, velocity } from './lib/Polish';

export const BEFORE_AFTER_FPS = 30;

// timeline (divider position as % of frame width) — card values
const REST_POS = 4; // card: 8 — see header
const PRE = 10; // 10→14 wind-up to 3%
const T0 = 14; // fling start
const FLING = 26; // 14→26 fling to 76%
const BOUNCE = 38; // 26→38 settle to 70%
const HOLD = 56; // pause to read AFTER
const SCRUB = 104; // 56→104 slow sweep to 40%
const REST = 144; // card's ≥40f true stillness
const RETURN = 174; // loop return to the rest position
export const BEFORE_AFTER_DURATION = 180;

const posAt = (f: number): number => {
  if (f < T0) return mix(REST_POS, REST_POS - 1, ramp(f, PRE, T0 - PRE, EASE.smooth));
  if (f < FLING) return mix(REST_POS - 1, 76, ramp(f, T0, FLING - T0, EASE.out));
  if (f < BOUNCE) return mix(76, 70, ramp(f, FLING, BOUNCE - FLING, EASE.smooth));
  if (f < HOLD) return 70;
  if (f < REST) return mix(70, 40, ramp(f, HOLD, SCRUB - HOLD, EASE.smooth));
  return mix(40, REST_POS, ramp(f, REST, RETURN - REST, EASE.smooth));
};

const W = 1920;
const H = 1080;
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';
const ACCENT = '#9487d6'; // SmartVideo GO logo lavender

// corner tag — each lives in its own layer so the divider clips it with that layer (card rule)
const Tag: React.FC<{ label: string; x: number; y: number; after?: boolean }> = ({ label, x, y, after }) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      height: 64,
      padding: '0 28px 0 22px',
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      borderRadius: 32,
      background: after ? 'rgba(8,8,12,0.82)' : 'rgba(255,255,255,0.9)',
      border: after ? '1px solid rgba(148,135,214,0.45)' : '1px solid rgba(16,18,26,0.12)',
      boxShadow: `inset 0 1px 0 rgba(255,255,255,${after ? 0.1 : 0.9}), ${softShadow(after ? 12 : 6)}`,
      fontFamily: SANS,
      fontSize: 30,
      fontWeight: 650,
      letterSpacing: tracking(30, false),
      color: after ? '#ffffff' : '#2a2c33',
      whiteSpace: 'nowrap',
    }}
  >
    <span
      style={{
        width: 13,
        height: 13,
        borderRadius: 7,
        background: after ? ACCENT : '#9a9ca4',
        boxShadow: after ? '0 0 0 4px rgba(148,135,214,0.25)' : 'none',
      }}
    />
    {label}
  </div>
);

const Frame: React.FC<{ src: string }> = ({ src }) => (
  <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: W, height: H, objectFit: 'cover' }} />
);

export const BeforeAfterPersonalize: React.FC = () => {
  const frame = useCurrentFrame();
  const x = (posAt(frame) / 100) * W;

  // divider speed (px/frame) drives handle stretch and motion blur; 0 at rest
  const vx = velocity((f) => (posAt(f) / 100) * W, frame);
  const speed = Math.abs(vx);
  const squish = 1 + Math.min(speed / 110, 1) * 0.18; // peak 1.18
  const press = 1 - 0.06 * Math.sin(Math.PI * ramp(frame, PRE, FLING - PRE, EASE.linear));

  return (
    <AbsoluteFill style={{ background: '#000', overflow: 'hidden' }}>
      {/* BEFORE: the generic viral template, as saved */}
      <Frame src="before-after/before.png" />
      <Tag label="Viral concept" x={W - 360} y={H - 112} />

      {/* AFTER: the same template personalized, revealed left of the divider */}
      <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${W - x}px 0 0)` }}>
        <Frame src="before-after/after.png" />
        <Tag label="Personalized for Harbor Bean" x={96} y={H - 112} after />
      </div>

      {/* contact shade on the AFTER side of the edge */}
      <div
        style={{
          position: 'absolute',
          left: x - 28,
          top: 0,
          width: 28,
          height: H,
          background: 'linear-gradient(90deg, rgba(8,8,12,0), rgba(8,8,12,0.14))',
        }}
      />

      <SpeedBlur vx={vx} amount={0.12} max={14}>
        <div
          style={{
            position: 'absolute',
            left: x - 1.5,
            top: 0,
            width: 3,
            height: H,
            background: '#ffffff',
            boxShadow: '0 0 0 1px rgba(16,18,26,0.12), 0 0 26px rgba(16,18,26,0.3)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: x - 44,
            top: H / 2 - 44,
            width: 88,
            height: 88,
            borderRadius: 44,
            background: 'linear-gradient(180deg, #ffffff, #f4f4f2)',
            border: '1px solid rgba(16,18,26,0.14)',
            boxShadow: `inset 0 1px 0 #ffffff, ${softShadow(14 + Math.min(speed / 8, 18))}`,
            transform: `scale(${press * squish}, ${press})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'border-box',
          }}
        >
          <svg width={42} height={24} viewBox="0 0 36 20" style={{ display: 'block' }}>
            <path d="M11 3 L4 10 L11 17" fill="none" stroke="#4b4e57" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M25 3 L32 10 L25 17" fill="none" stroke="#4b4e57" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </SpeedBlur>

      <Grain opacity={0.035} />
    </AbsoluteFill>
  );
};
