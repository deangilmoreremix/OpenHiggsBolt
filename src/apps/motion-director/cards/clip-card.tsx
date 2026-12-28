import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import type { CardDef } from "./types";

// ClipCard — upstream video-shotcraft `assets/lib/ClipCard.tsx`: real footage (an mp4) wrapped in a
// rounded square "card hero", so the camera moves tuned for card subjects can drive it. Motion Director
// uses it for stock B-roll and attached videos, inside two of those moves:
//  - "spotlight" (spotlight-hero-card): a dark stage, a soft light shaft, the card rises in and the
//    camera pushes in slowly;
//  - "orbit" (neon-frame-orbit-drop): the card drops in tilted, settles flat inside a neon frame and
//    the camera orbits a few degrees.
// Crossfade loop (upstream): a clip shorter than its shot would freeze on its last frame, so with
// `loopDurationInFrames` each next pass dissolves in over the previous tail. Opacity and audio share
// one envelope, and adjacent layers' envelopes add up to 1.

const mediaSrc = (file: string): string => (/^(?:blob:|data:|https?:\/\/)/i.test(file) ? file : staticFile(file));

export type LoopLayerPlan = { from: number; fadeIn: number; fadeOut: number; step: number };

/**
 * The loop layers for a clip (upstream rules): the step is `loopDuration − startFrom − crossfade`; a trim that
 * reaches the playable length, or a step shorter than the crossfade, plays once without looping. The layer
 * count follows the enclosing shot's length, never the whole film's.
 */
export const loopLayers = (shotFrames: number, loopDuration: number | undefined, startFrom = 0, crossfade = 8): LoopLayerPlan[] | null => {
  if (!loopDuration || !(loopDuration > crossfade)) return null;
  const step = loopDuration - startFrom - crossfade;
  if (!(step >= crossfade)) return null;
  const n = Math.max(1, Math.ceil(Math.max(1, shotFrames) / step));
  return Array.from({ length: n }, (_, i) => ({ from: i * step, fadeIn: i === 0 ? 0 : crossfade, fadeOut: crossfade, step }));
};

/** A layer's envelope at its local frame: fades in over `fadeIn`, holds to `step`, fades out over `fadeOut`. */
export const loopEnvelope = (frame: number, l: Pick<LoopLayerPlan, "fadeIn" | "fadeOut" | "step">): number => {
  if (frame < 0) return 0;
  let e: number;
  if (frame <= l.fadeIn) e = l.fadeIn === 0 ? 1 : frame / l.fadeIn;
  else if (frame <= l.step) e = 1;
  else e = 1 - (frame - l.step) / Math.max(1, l.fadeOut);
  return Math.max(0, Math.min(1, e));
};

const LoopLayer: React.FC<{ src: string; muted: boolean; volume: number; startFrom: number; plan: LoopLayerPlan }> = ({ src, muted, volume, startFrom, plan }) => {
  const e = loopEnvelope(useCurrentFrame(), plan);
  return (
    <Video src={src} muted={muted} volume={muted ? 0 : volume * e} trimBefore={Math.round(startFrom)} objectFit="cover"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: e }} />
  );
};

/** Caption size on screen: upstream rule Q11 keeps it at least 32 px, small or far cards included. */
export const clipCaptionPx = (requested: number | undefined): number => Math.max(32, Math.round(requested ?? 34));

/**
 * The card itself (upstream `ClipCard` API): the footage cropped to a rounded square, with an optional caption
 * strip, looping with a crossfade when `loopDurationInFrames` is shorter than the shot (`durationInFrames`).
 * `src` is a public/ path or an absolute URL.
 */
export const ClipCard: React.FC<{
  src: string;
  caption?: string;
  captionSize?: number;
  size?: number;
  radius?: number;
  muted?: boolean;
  volume?: number;
  startFrom?: number;
  speed?: number;
  loopDurationInFrames?: number;
  loopCrossfadeInFrames?: number;
  durationInFrames?: number;
  accent?: string;
  ink?: string;
  frame?: "plain" | "neon";
  style?: React.CSSProperties;
}> = ({ src, caption = "", captionSize, size = 560, radius = 20, muted = true, volume = 1, startFrom = 0, speed = 1,
  loopDurationInFrames, loopCrossfadeInFrames = 8, durationInFrames, accent = "#4da3ff", ink = "#ffffff", frame = "plain", style }) => {
  const { durationInFrames: compFrames } = useVideoConfig();
  const url = mediaSrc(src);
  const capPx = clipCaptionPx(captionSize);
  const capH = caption ? Math.round(capPx * 2.2) : 0;
  const plan = speed === 1 ? loopLayers(durationInFrames ?? compFrames, loopDurationInFrames, startFrom, loopCrossfadeInFrames) : null;
  const neon = frame === "neon";
  return (
    <div style={{ position: "relative", width: size, height: size + capH, borderRadius: radius, overflow: "hidden",
      background: "#111116", border: neon ? `2px solid ${accent}` : "1px solid rgba(255,255,255,0.10)",
      boxShadow: neon ? `0 0 40px ${accent}88, 0 0 120px ${accent}44` : "0 24px 80px rgba(0,0,0,0.55)", ...style }}>
      <div style={{ position: "relative", width: size, height: size, overflow: "hidden" }}>
        {plan ? (
          plan.map((l, i) => (
            <Sequence key={i} from={l.from} durationInFrames={l.step + l.fadeOut} layout="none">
              <LoopLayer src={url} muted={muted} volume={volume} startFrom={startFrom} plan={l} />
            </Sequence>
          ))
        ) : (
          <Video src={url} muted={muted} volume={volume} trimBefore={Math.round(startFrom)} playbackRate={speed} objectFit="cover"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        )}
      </div>
      {caption ? (
        <div style={{ height: capH, display: "flex", alignItems: "center", padding: "0 22px", fontFamily: "ui-monospace, Menlo, monospace",
          fontSize: capPx, color: ink, opacity: 0.85, letterSpacing: 0.5, borderTop: "1px solid rgba(255,255,255,0.10)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          <span style={{ color: accent, marginRight: 12 }}>▸</span>{caption}
        </div>
      ) : null}
    </div>
  );
};

const ClipCardShot: React.FC<{
  file?: string;
  caption?: string;
  captionSize?: number;
  camera?: string;
  muted?: boolean;
  volume?: number;
  inOffset?: number;
  speed?: number;
  loopDurationInFrames?: number;
  loopCrossfadeInFrames?: number;
  accent?: string;
  ink?: string;
}> = ({ file = "", caption = "", captionSize, camera = "spotlight", muted = true, volume = 1, inOffset = 0, speed = 1,
  loopDurationInFrames, loopCrossfadeInFrames = 8, accent = "#4da3ff", ink = "#ffffff" }) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  if (!file) return null;
  const size = Math.round(Math.min(width, height) * 0.58);
  const capPx = clipCaptionPx(captionSize);
  const ease = Easing.bezier(0.16, 1, 0.3, 1);
  const enter = interpolate(frame, [0, 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.quad) });
  const orbit = camera === "orbit";
  const transform = orbit
    ? `perspective(1600px) translateY(${(1 - enter) * -height * 0.6}px) rotateX(${(1 - enter) * 28}deg) rotateY(${-7 + drift * 14}deg) scale(${1 + drift * 0.06})`
    : `translateY(${(1 - enter) * 60}px) scale(${(0.9 + enter * 0.1) * (1 + drift * 0.18)})`;

  return (
    <AbsoluteFill style={{ background: orbit ? "#07070c" : "radial-gradient(ellipse at 50% 70%, #1a1b22 0%, #0b0b10 60%, #050507 100%)", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {orbit ? null : (
        <div style={{ position: "absolute", top: "-20%", right: "8%", width: "46%", height: "140%", transform: "rotate(18deg)",
          background: "linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0))", filter: "blur(28px)", opacity: 0.5 + enter * 0.5 }} />
      )}
      <div style={{ opacity: enter, transform }}>
        <ClipCard src={file} caption={caption} captionSize={capPx} size={size} muted={muted} volume={volume} startFrom={inOffset} speed={speed}
          loopDurationInFrames={loopDurationInFrames} loopCrossfadeInFrames={loopCrossfadeInFrames} durationInFrames={durationInFrames}
          accent={accent} ink={ink} frame={orbit ? "neon" : "plain"} />
      </div>
    </AbsoluteFill>
  );
};

export const clipCardCard: CardDef = {
  id: "clip-card",
  name: "视频卡片",
  nameEn: "Clip card",
  category: "素材",
  categoryEn: "Media",
  kind: "video",
  timing: "realtime",
  durationInFrames: 90,
  accent: "#4da3ff",
  component: ClipCardShot as React.ComponentType<Record<string, unknown>>,
  schema: [
    { type: "text", key: "file", label: "文件（public/ 下）", default: "" },
    {
      type: "select", key: "camera", label: "运镜", default: "spotlight",
      options: [
        { value: "spotlight", label: "聚光推近" },
        { value: "orbit", label: "霓虹框环绕" },
      ],
    },
    { type: "text", key: "caption", label: "字幕", default: "" },
    { type: "boolean", key: "muted", label: "静音", default: true },
    { type: "slider", key: "volume", label: "音量", default: 1, min: 0, max: 1, step: 0.01 },
  ],
};
