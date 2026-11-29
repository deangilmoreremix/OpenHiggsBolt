// Design tokens taken from the app itself (app/globals.css, tailwind.config.js):
// dark surface, Inter-class sans (public/fonts/personalization-sans-latin.woff2, wght 100-900),
// primary cyan #22d3ee. Every title, caption, glow and wipe in the promos reuses these.
export const T = {
  bg: '#07090c',
  bgPanel: '#0d1117',
  ink: '#f4f7fa',
  inkDim: 'rgba(244,247,250,0.62)',
  accent: '#22d3ee',
  accentSoft: 'rgba(34,211,238,0.22)',
  violet: '#a855f7',
  font: "'AppSans', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  radius: 18,
  fps: 30,
} as const;

// One motion voice: "precise, confident" (pro-tool brand). Medium energy, light overshoot only
// where something lands (card pop, crash-zoom settle).
export const EASE = {
  move: [0.35, 0, 0.2, 1] as const,
  pop: [0.2, 1.25, 0.3, 1] as const,
  settle: [0.4, 0, 0.3, 1.05] as const,
  crash: [0.55, 0, 0.7, 1] as const,
};
