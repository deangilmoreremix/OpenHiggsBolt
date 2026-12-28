// src/components/outreach/MouthCheckSection.js (VO-09 gap C)
//
// "Greeting vs mouth": a section inside the Checks-tab eye-contact card. On request only, it reads the opening of the recording (the
// window the greeting would play over) a few seconds at about 10 frames a second with the app's one face model, and compares the
// presenter's mouth movement with the greeting audio. It shows an ESTIMATED verdict and a small timeline, and lists safe options as
// text. It never lip-syncs, never changes the video, never switches the paid lip-sync on, and uploads nothing.
//
//   createMouthSection({ el, button, getUrl, getGreeting, getVideoSeconds, scan, loadGreeting, ask, rerender, storage?, options? })
//     getGreeting()  → { url, seconds } | null     the greeting that would replace the start of the take
//     scan(url, o)   → { frames }                  lib/recorder/mouthScan.js scanMouthWindow
//     loadGreeting(url) → { env, hopSec }          lib/recorder/mouthScan.js greetingEnvelope
//     options        → { [adviceId]: () => void }  optional: buttons for options that exist (the integrator wires these)
import { hasFaceConsent, rememberFaceConsent } from '../../lib/recorder/gazeLive.js';
import { analyzeMouth, greetingWindow, mouthAdvice, ADVICE_TEXT, VERDICT_TEXT } from '../../lib/outreach/mouthCheck.js';

const TONE = { ok: 'text-emerald-300', risky: 'text-amber-300', unknown: 'text-white/70' };
const HEAD = { ok: 'Looks fine', risky: 'May look out of sync', unknown: 'Not sure' };

export function createMouthSection({ el, button, getUrl, getGreeting, getVideoSeconds, scan, loadGreeting, ask, rerender, storage = globalThis.localStorage, options = {} }) {
  let st = null; // { state:'working'|'done'|'error', url, key, result?, message?, progress?, seconds? }
  const keyOf = (url, g) => `${url}|${g?.url || ''}|${g?.seconds || 0}`;

  async function run() {
    const url = getUrl(); const g = getGreeting?.();
    if (!url || !g?.url || !(g.seconds > 0)) return;
    const key = keyOf(url, g);
    st = { state: 'working', url, key, progress: 'Looking at the opening…' }; rerender();
    try {
      if (!hasFaceConsent(storage)) {
        const ok = ask ? await ask({ title: 'Download the face model?', message: 'This check runs on this computer, so your video is not uploaded. The first time, your browser downloads the face model (about 4 MB) once and then keeps it.' }) : false;
        if (!ok) throw Object.assign(new Error('Model download declined'), { name: 'AbortError' });
        rememberFaceConsent(storage);
      }
      const seconds = greetingWindow(g.seconds, getVideoSeconds?.());
      const audio = await loadGreeting(g.url);
      const res = await scan(url, { seconds, onProgress: (p) => { if (st?.state === 'working') { st.progress = p.message; const n = document.querySelector?.('[data-mouth-progress]'); if (n) n.textContent = p.message; } } });
      if (!st || st.key !== key || getUrl() !== url) return; // the recording or greeting changed while this ran
      st = { state: 'done', url, key, seconds, result: analyzeMouth({ frames: res.frames, env: audio.env, hopSec: audio.hopSec }) };
    } catch (err) {
      if (!st || st.key !== key) return;
      st = { state: 'error', url, key, message: err?.name === 'AbortError' ? 'Not checked: the face model was not downloaded.' : (err?.message || 'The greeting could not be compared with your mouth.') };
    }
    rerender();
  }

  function timeline(r, seconds) {
    const wrap = el('div', 'flex flex-col gap-0.5'); wrap.setAttribute('data-mouth-timeline', '');
    wrap.setAttribute('role', 'img'); wrap.setAttribute('aria-label', `Mouth movement and greeting loudness over the first ${seconds.toFixed(1)} seconds, both estimated`);
    const row = (label, vals, color, attr) => {
      const line = el('div', 'flex items-center gap-2'); line.appendChild(el('span', 'w-20 shrink-0 text-white/55', label));
      const bars = el('div', 'flex h-6 flex-1 items-end gap-px rounded bg-white/5'); bars.setAttribute(attr, '');
      vals.forEach((v) => { const b = el('div', `${v == null ? 'bg-white/10' : color} min-w-px flex-1`); b.style.height = v == null ? '8%' : `${Math.max(4, Math.round(v * 100))}%`; bars.appendChild(b); });
      line.appendChild(bars); return line;
    };
    wrap.append(row('Your mouth', r.series.mouth, 'bg-orange-300/80', 'data-mouth-row'), row('Greeting', r.series.speech, 'bg-emerald-400/80', 'data-greeting-row'));
    wrap.appendChild(el('p', 'text-white/40', `First ${seconds.toFixed(1)} s. Grey = no clear face in that frame.`));
    return wrap;
  }

  function renderResult(status) {
    const r = st.result;
    status.appendChild(el('p', `text-sm font-bold ${TONE[r.verdict]}`, `${HEAD[r.verdict]} (estimated)`));
    status.appendChild(el('p', 'text-white/75', VERDICT_TEXT[r.verdict]?.[r.reason] || ''));
    if (r.metrics) {
      status.appendChild(el('p', 'text-white/50', `Your face was clear in ${Math.round(r.coverage * 100)}% of the opening. Mouth moving: ${r.talking ? 'yes' : 'not visibly'}. Match with the greeting: ${r.agreement == null ? 'n/a' : `${Math.round(r.agreement * 100)}%`}.`));
      status.appendChild(timeline(r, st.seconds));
    } else status.appendChild(el('p', 'text-white/50', `Your face was clear in ${Math.round(r.coverage * 100)}% of the opening.`));
    const ids = mouthAdvice(r);
    if (ids.length) {
      const box = el('div', 'flex flex-col gap-1'); box.setAttribute('data-mouth-advice', '');
      box.appendChild(el('p', 'mt-1 font-semibold text-white/80', 'Safe options'));
      ids.forEach((id) => {
        const line = el('div', 'flex flex-wrap items-center gap-2'); line.setAttribute('data-mouth-option', id);
        line.appendChild(el('span', 'text-white/70', ADVICE_TEXT[id]));
        if (typeof options[id] === 'function' && id !== 'paid-lipsync') { const b = button('Open', { small: true }); b.addEventListener('click', () => options[id]()); line.appendChild(b); }
        box.appendChild(line);
      });
      status.appendChild(box);
    }
    status.appendChild(el('p', 'text-white/45', 'This checks whether the greeting would play over a moving mouth. It does not lip-sync or change the video. It is an estimate from about 10 frames a second and the face model\u2019s mouth scores, which a beard, glasses, a turned head or a hand near the mouth can fool.'));
  }

  function render() {
    const box = el('div', 'mt-1 flex flex-col gap-1 border-t border-white/10 pt-2'); box.setAttribute('data-outreach-mouth-check', '');
    box.appendChild(el('div', 'text-sm font-bold', 'Greeting vs mouth'));
    const status = el('div', 'flex flex-col gap-1 text-xs'); status.setAttribute('role', 'status');
    const url = getUrl(); const g = getGreeting?.();
    st = st && st.url === url && st.key === keyOf(url, g) ? st : null; // a result belongs to the recording and greeting it was measured on
    const ready = !!url && !!g?.url && g.seconds > 0;
    const run_ = button(st?.state === 'working' ? 'Checking…' : st?.state === 'done' ? 'Check again' : 'Check greeting vs mouth', { small: true });
    run_.setAttribute('data-mouth-check-run', ''); run_.disabled = !ready || st?.state === 'working';
    run_.addEventListener('click', () => run());
    if (!url) status.appendChild(el('p', 'text-white/50', 'Record or add a video first.'));
    else if (!ready) status.appendChild(el('p', 'text-white/50', 'Make the greeting first (Voice step), then check whether it would play over a moving mouth.'));
    else if (!st) status.appendChild(el('p', 'text-white/50', 'Checks whether the greeting would play over a moving mouth. Reads only the first few seconds of your recording in this browser, and compares your mouth with the greeting\u2019s loudness. It does not lip-sync or change your video. Nothing is uploaded.'));
    if (st?.state === 'working') { const p = el('p', 'text-white/70', st.progress); p.setAttribute('data-mouth-progress', ''); status.appendChild(p); }
    if (st?.state === 'error') status.appendChild(el('p', 'text-amber-300', st.message));
    if (st?.state === 'done') renderResult(status);
    box.append(run_, status);
    return box;
  }

  return { render, run, state: () => st };
}
