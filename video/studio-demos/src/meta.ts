export type StepKind = 'type' | 'click' | 'upload' | 'wait';

/** One recorded user action, timed on the Playwright video clock (seconds). */
export type Step = {
  t: number;
  /** End of the action on the video clock (typing takes seconds). Defaults to t. */
  tEnd?: number;
  kind: StepKind;
  /** Target box in recording pixels (1920x1080). */
  bbox?: { x: number; y: number; w: number; h: number };
  caption?: string;
  label?: string;
};

/** Written by the capture run (e2e/marketing-demos/studios/run.ts) to public/studios/<id>/meta.json. */
export type StudioMeta = {
  id: string;
  name: string;
  tagline: string;
  video: string; // staticFile path of the recording
  videoSec: number;
  /** Seconds into the recording when the studio became ready (skips the blank page load). */
  startAt?: number;
  open: string; // still: studio opened
  result: string; // still: final result
  resultBox?: { x: number; y: number; w: number; h: number };
  steps: Step[];
  /** 'steps' = a short caption per user action (generative studios); 'intro' = one caption up front. */
  captionMode?: 'steps' | 'intro';
  intro?: string;
  /** Caption over the result shot. */
  resultCaption?: string;
  /** Time on the video clock when the result became visible. */
  resultAt?: number;
};
