// src/lib/recorder/gaze.js
//
// Gaze measure for the recorder and its coaching: is the presenter looking toward the camera?
// A guide from the irises inside the eyes plus how far the head is turned, read from MediaPipe Face Landmarker
// landmarks (478 points with irises). Pure maths: no model, canvas or camera, so it is unit tested.
//
// FAITHFUL PORT of `gazeVector`, `gazeOf` and `eyeContactSummary` from remix-new-editor `src/lib/outreach/faceFrame.js`
// (same names, signatures, landmark indices and thresholds: looking = |gaze|<=0.14, |turn|<=0.12, |down|<=0.22).
// Keep the two copies identical so reports and coaching read the same in both apps.

const round = (v, n = 1000) => Math.round(v * n) / n;

/** The face must be found in at least this many frames, and this share of them, to give an answer (as in remix-new-editor). */
export const MIN_FACES = 3;
export const MIN_FACE_SHARE = 0.4;

// ---- Face landmarks (MediaPipe Face Mesh with irises: 478 points) ----
const IRIS = { right: 468, left: 473 };
const EYE = {
  right: { a: 33, b: 133, up: 159, down: 145 },
  left: { a: 263, b: 362, up: 386, down: 374 },
};
const NOSE = 1;
const CHEEK = { a: 234, b: 454 };


/**
 * Is this face looking toward the camera? A guide from the irises inside the eyes plus how far the head is turned.
 * Returns null when the landmarks have no irises (an older model) so it is never a guess.
 * @param {{x:number,y:number}[]} p  478 normalised landmarks of one face
 * @returns {{ looking:boolean, gaze:number, turn:number } | null}
 */
export function gazeOf(p) {
  const v = gazeVector(p);
  if (!v) return null;
  const looking = Math.abs(v.gaze) <= 0.14 && Math.abs(v.turn) <= 0.12 && Math.abs(v.down) <= 0.22;
  return { looking, gaze: round(v.gaze), turn: round(v.turn) };
}

/**
 * Where the eyes and the head point, in the picture (not mirrored). All three are 0 for "straight at the camera":
 *  - `gaze`  irises inside the eyes: positive = toward the right of the picture
 *  - `turn`  the head: positive = the nose is toward the right of the picture
 *  - `down`  irises inside the eyes: positive = lower
 * @param {{x:number,y:number}[]} p  478 normalised landmarks of one face
 * @returns {{ gaze:number, turn:number, down:number } | null}  null without irises, so it is never a guess
 */
export function gazeVector(p) {
  if (!Array.isArray(p) || p.length < 478) return null;
  const ratio = (eye, iris) => {
    const a = p[eye.a]; const b = p[eye.b]; const c = p[iris]; const up = p[eye.up]; const down = p[eye.down];
    if (!a || !b || !c || !up || !down) return null;
    const w = Math.abs(b.x - a.x); const h = Math.abs(down.y - up.y);
    if (w < 1e-6 || h < 1e-6) return null;
    return { h: (c.x - Math.min(a.x, b.x)) / w, v: (c.y - up.y) / (down.y - up.y) };
  };
  const r = ratio(EYE.right, IRIS.right); const l = ratio(EYE.left, IRIS.left);
  if (!r || !l) return null;
  const n = p[NOSE]; const ca = p[CHEEK.a]; const cb = p[CHEEK.b];
  if (!n || !ca || !cb || Math.abs(cb.x - ca.x) < 1e-6) return null;
  return {
    turn: (n.x - ca.x) / (cb.x - ca.x) - 0.5, // 0 = facing the camera
    gaze: ((r.h + l.h) / 2) - 0.5, // 0 = irises centred in the eyes
    down: ((r.v + l.v) / 2) - 0.5,
  };
}

/**
 * Turn the per-frame answers into a short summary the presenter can use.
 * @param {{ t:number, face:{x:number,y:number}[]|null }[]} frames  time (seconds) and the main face found there
 * @returns {{ state:'unsure'|'good'|'ok'|'low', seen:number, total:number, looking:number, percent:number|null, away:{start:number,end:number}[], notes:string[] }}
 */
export function eyeContactSummary(frames = []) {
  const total = frames.length;
  const rated = frames.map((f) => ({ t: f.t, g: f.face ? gazeOf(f.face) : null })).filter((f) => f.g);
  const seen = rated.length;
  const base = { seen, total, looking: 0, percent: null, away: [] };
  if (seen < MIN_FACES || seen / Math.max(1, total) < MIN_FACE_SHARE) {
    return { ...base, state: 'unsure', notes: ['Not sure: your face and eyes were not clear in enough of the video. Face the light, keep your head up and your eyes visible, and try again.'] };
  }
  const looking = rated.filter((f) => f.g.looking).length;
  const percent = Math.round((looking / seen) * 100);
  // Stretches where the presenter looked away in a row (time of the first to the last such frame).
  const away = [];
  let run = null;
  for (const f of rated) {
    if (f.g.looking) { if (run) { away.push(run); run = null; } continue; }
    run = run ? { ...run, end: round(f.t, 10) } : { start: round(f.t, 10), end: round(f.t, 10) };
  }
  if (run) away.push(run);
  const state = percent >= 70 ? 'good' : percent >= 40 ? 'ok' : 'low';
  const notes = [
    state === 'good' ? `You looked toward the camera in about ${percent}% of the frames we checked. That reads as natural eye contact.`
      : state === 'ok' ? `You looked toward the camera in about ${percent}% of the frames we checked. Try looking at the camera lens, not at the screen, while you speak.`
        : `You looked away in most of the frames we checked (toward the camera about ${percent}%). Look at the camera lens, and put your notes just below it.`,
  ];
  if (away.length && state !== 'good') notes.push(`Looked away around ${away.slice(0, 3).map((a) => `${fmt(a.start)}${a.end > a.start ? `–${fmt(a.end)}` : ''}`).join(', ')}.`);
  notes.push(`An estimate from ${seen} frames. Reading a script naturally looks away briefly, which is fine.`);
  return { state, seen, total, looking, percent, away, notes };
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
