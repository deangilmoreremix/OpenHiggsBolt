#!/usr/bin/env python3
"""VSL v3 build (OpenMontage Hybrid pipeline, HyperFrames runtime).

Anchor footage = the v2.5 master (public/vsl/smartvideo-go-vsl.mp4). Narration is the master's own audio.
Stages:  prep -> plan -> render_a -> render_c -> anchor -> assemble -> web
  prep      master at 30 fps for HyperFrames, narration wav
  plan      writes the two HyperFrames workspaces (index.html) from broll-plan.json + word timestamps
  render_*  `npx hyperframes render` for act A (hook/problem/reveal) and act C (recap/FAQ/CTA)
  anchor    ffmpeg cut of the personalization + studio section (master 177 -> 733): dead air removed; also re-voices one sentence
            ("...with 142 templates" -> "...with over 140 templates", see fix142() and tts_fix142.mjs)
  assemble  mux narration, join A + anchor + C, write the chapter map
  web       the delivery encode (x264 crf 27, slow) that ships as public/vsl/smartvideo-go-vsl.mp4

Run from anywhere:  python3 build_v3.py <stage> [<stage> ...]
Environment: OM (OpenMontage checkout), PROJ (its project dir).
"""
import hashlib, json, shutil, os, re, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
OM = Path(os.environ.get("OM", "/home/user/deangilmoreremix/openmontage"))
PROJ = Path(os.environ.get("PROJ", OM / "projects/smartvideo-go-vsl-v3"))
MASTER = PROJ / "source/master-v2.5.mp4"
MASTER_DUR = 847.68
A_END, C_START = 177.0, 733.0
# master_narration.wav is NOT on the master video's clock: it runs 2.78 s longer (offset +0.06 s at 20 s, +0.73 s at 177 s, +2.37 s at 731 s,
# +2.65 s at 830 s). Acts A and C are timed and cut on the wav; the middle section is cut on the video's own audio. The three seams
# therefore have to be placed by hand, each inside a pause of its own clock:
WAV_END = 850.41                  # true end of the narration ("...let's get to work."); Act C used to stop at 847.68 and lost its last words
A_AUDIO_END, A_PAD = 177.5667, 17 / 30  # Act A's last word ends at wav 177.35: end its audio in the silence after it, hold the last frame
ANCHOR_END = 730.8                # middle section ends in the pause before "So let's recap" (video clock; the old cut at 733.0 repeated it)
C_HEAD_TRIM = 0.67                # Act C opens with 0.97 s of silence; keep 0.3 s
FPS = 30
# The live app now has 151 templates (146 designs + 5 layouts); the recording had 142. The narration says "over 140" so it stays true.
# Re-voiced sentences. Times are on the master's PICTURE clock (what atrim sees). Do not patch a plain decode of the master: that runs 2.8 s longer than the picture.
# Each entry: wav (Kokoro am_michael-matched, see tts_fix142.mjs / tts_fixes.mjs), splice window (both ends in silence), onset of the new speech, old sentence span.
FIXES = [
    dict(name="templates", wav=PROJ / "assets/audio/tts_142_fix.wav", splice=(281.45, 285.10), onset=281.62, old=(281.68, 284.92)),   # "142" -> "over 140" (live: 151)
    dict(name="edit tools", wav=PROJ / "assets/audio/tts_tools_fix.wav", splice=(553.45, 556.62), onset=553.86, old=(553.88, 556.25)),  # "14 purpose tools" -> "over 20" (live: 21+)
    dict(name="ai apps", wav=PROJ / "assets/audio/tts_apps_fix.wav", splice=(662.40, 665.55), onset=662.72, old=(662.75, 665.24)),     # "38 ready made apps" -> "nearly 40" (live: 39)
]
PLAN = json.loads((REPO / "docs/vsl/v3/broll-plan.json").read_text())
WORDS = json.loads((PROJ / "artifacts/transcript_words.json").read_text())
SIL = json.loads((PROJ / "artifacts/silences_1.0s.json").read_text())
FREEZE = json.loads((PROJ / "artifacts/freezes_1.5s.json").read_text())
KEEP = 0.28  # seconds of silence kept on each side of a removed gap -> every pause is about half a second
ZMIN, ZOOM = 2.5, 0.03  # picture that is static for at least ZMIN seconds gets a slow push-in of ZOOM (3%)


def sh(cmd, **kw):
    print("+", " ".join(map(str, cmd)))
    return subprocess.run(list(map(str, cmd)), check=True, **kw)


def norm(w):
    return re.sub(r"[^a-z0-9+']", "", w.lower())


# ---------------------------------------------------------------- prep
def prep():
    (PROJ / "assets/audio").mkdir(parents=True, exist_ok=True)
    for d in ("hf_a", "hf_c"):
        (PROJ / d / "assets").mkdir(parents=True, exist_ok=True)
    m30 = PROJ / "assets/video/master30.mp4"
    if not m30.exists():
        sh(["ffmpeg", "-y", "-loglevel", "error", "-i", MASTER, "-an", "-vf", f"fps={FPS},scale=1280:720,format=yuv420p",
            "-c:v", "libx264", "-crf", "16", "-preset", "fast", "-g", "15", m30])
    for d in ("hf_a", "hf_c"):
        link = PROJ / d / "assets/master30.mp4"
        if link.exists():
            link.unlink()
        os.link(m30, link)
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", MASTER, "-vn", "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le",
        PROJ / "assets/audio/master_narration.wav"])


# ---------------------------------------------------------------- fix142 (re-voice one sentence)
def fix142(raw, base):
    missing = [str(fx["wav"]) for fx in FIXES if not fx["wav"].exists()]
    if missing:
        raise SystemExit("re-voiced narration files missing (generate them with tts_fix142.mjs / tts_fixes.mjs): " + ", ".join(missing))
    for fx in FIXES:
        apply_fix(raw, base, fx)


def apply_fix(raw, base, fx):
    FIX_WAV, FIX_SPLICE, FIX_ONSET, FIX_OLD = fx["wav"], fx["splice"], fx["onset"], fx["old"]
    """Replace "There's a design library with 142 templates." in the cut narration (anchor_audio_raw.wav), in place: same loudness, and the
    new speech ends before "Browse it." so the picture (cursor through the template categories) stays in sync and the length is unchanged.
    Works on the cut narration, using the same piece list (base) that built it, so the time mapping cannot drift from the picture."""
    import numpy as np
    sr = 44100
    def load(path):
        raw_ = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
        return np.frombuffer(raw_, dtype=np.float32).copy()
    def active(x):  # 10 ms frames louder than -40 dB
        w = sr // 100
        n = len(x) // w
        return 20 * np.log10(np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(1)) + 1e-9) > -40
    def to_cut(t):  # master picture clock -> position (s) in the cut narration
        acc = 0.0
        for a_, b_ in base:
            if a_ <= t <= b_:
                return acc + (t - a_)
            acc += b_ - a_
        raise SystemExit(f"fix142: master time {t} falls inside a removed gap")
    a, t = load(raw), load(FIX_WAV)
    s0, s1 = round(to_cut(FIX_SPLICE[0]) * sr), round(to_cut(FIX_SPLICE[1]) * sr)
    assert abs((s1 - s0) - round((FIX_SPLICE[1] - FIX_SPLICE[0]) * sr)) <= 2, "splice window straddles a cut"
    o0, o1 = round(to_cut(FIX_OLD[0]) * sr), round(to_cut(FIX_OLD[1]) * sr)
    # self-check: the window must hold the old sentence, with silence on both sides of it. This is what catches a clock mix-up.
    old = a[o0:o1]
    assert active(old).mean() > 0.6, "fix142: no speech where the old sentence should be (wrong clock?)"
    assert not active(a[s0: o0 - round(0.04 * sr)]).any() and not active(a[o1 + round(0.04 * sr): s1]).any(), "fix142: splice window edges are not silent"
    act = np.where(active(t))[0]
    on, off = act[0] * (sr // 100), (act[-1] + 1) * (sr // 100)
    rms = lambda x: np.sqrt((x[np.repeat(active(x), sr // 100)[: len(x)]] ** 2).mean())
    gain = rms(old) / rms(t[on:off])
    t = t * gain  # same loudness as the line it replaces
    # raw TTS is peakier than the (already limited) master: a look-ahead limiter keeps the matched loudness without clipping
    t = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", "alimiter=limit=0.93:attack=3:release=40:level=disabled",
                                      "-f", "f32le", "-"], input=t.astype(np.float32).tobytes(), capture_output=True, check=True).stdout, dtype=np.float32).copy()
    place = round(to_cut(FIX_ONSET) * sr) - on - s0  # where sample 0 of the clip lands in the window (negative: its leading silence is clipped)
    assert place + on >= 0 and place + off < (s1 - s0) - int(0.12 * sr), "new sentence does not fit between the two silences"
    region = np.zeros(s1 - s0, dtype=np.float32)
    skip = max(0, -place)
    region[place + skip: place + skip + len(t) - skip] = t[skip: skip + len(region) - (place + skip)]
    fade = int(0.015 * sr)
    ramp = np.linspace(0, 1, fade, dtype=np.float32)
    out = a.copy()
    out[s0:s1] = region
    out[s0: s0 + fade] = a[s0: s0 + fade] * (1 - ramp) + region[:fade] * ramp
    out[s1 - fade: s1] = region[-fade:] * (1 - ramp) + a[s1 - fade: s1] * ramp
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-c:a", "pcm_f32le", str(raw)], input=out.tobytes(), check=True)
    print(f"fix[{fx['name']}]: cut-narration {s0 / sr:.2f}-{s1 / sr:.2f} s re-voiced, speech {to_cut(FIX_ONSET):.2f}-{to_cut(FIX_ONSET) + (off - on) / sr:.2f} s (old {o0 / sr:.2f}-{o1 / sr:.2f}), gain x{gain:.2f}")


# ---------------------------------------------------------------- plan (b-roll timing)
def find_seg(start):
    s = min(WORDS, key=lambda x: abs(x["start"] - start))
    if abs(s["start"] - start) > 0.6:
        raise SystemExit(f"no transcript segment near {start}")
    return s



BIZ = {"STEP0", "STEP1_URL", "STEP1_ASSETS", "RESULT"}
UI_POOL = ["IMG_TYPE", "VID", "AUD", "LIP", "THUMB", "SHELF", "RECIPES", "APPS", "MUAPI", "WF_CANVAS", "VP_GRID", "VP_PAGE", "SOCIAL",
           "OUTREACH", "WARMUP", "LAYERS", "GRADE", "DL_FORMATS", "DL_TX", "DL_QUEUE", "GOVIRAL", "TABS", "IMG_RES", "MOT", "BODY", "VFX_RES", "CAM", "CIN_RES"]
BIZ_POOL = ["STEP1_ASSETS", "STEP1_URL", "STEP0", "RESULT"]
MIN_PIECE = 0.8
# When a tool's own footage runs out, fall back to the nearest related footage before anything generic.
FALLBACK = {
    "IMG_TYPE": ["IMG_RES", "CAM", "CIN_RES", "THUMB"], "IMG_RES": ["IMG_TYPE", "CIN_RES"],
    "VID": ["CIN_RES", "CAM", "MOT", "VFX_RES"], "AUD": ["DL_TX", "DL_QUEUE"], "LIP": ["MOT", "BODY", "INFL_RES"],
    "THUMB": ["INFL_RES", "IMG_RES"], "TABS": ["DL_QUEUE", "DL_FORMATS", "DL_TX"], "SHELF": ["GRADE", "LAYERS"],
    "MUAPI": ["RECIPES", "APPS"], "APPS": ["RECIPES", "MUAPI"], "GRADE": ["LAYERS", "SHELF"], "CLIP_UI": ["LAYERS"],
    "SOCIAL": ["VP_PAGE", "VP_GRID"], "OUTREACH": ["WARMUP", "SOCIAL"], "VP_GRID": ["VP_PAGE"], "WF_CANVAS": ["WF_RUN", "RECIPES"],
    "DL_TX": ["DL_FORMATS", "DL_QUEUE"], "DL_QUEUE": ["DL_FORMATS", "DL_URL"], "DL_FORMATS": ["DL_QUEUE", "DL_URL"],
}
# The AI Clipping recording used a text-card video ("FREE. RIGHT NOW.") as its input. It cannot be re-recorded for $0, so the
# card is covered with the player's dark background: (master start, master end, x, y, w, h) in 1280x720 pixels.
BOXES = [(521.9, 525.7, 780, 330, 500, 175), (527.9, 534.7, 170, 255, 610, 110)]


def take(c, d, wins, used, seg, warns):
    """Cover d seconds of screen time with never-replayed footage. Returns pieces [{d, ms, w}]."""
    first = [x for x in c["w"].split("|")]
    near = [x for x in FALLBACK.get(first[0], []) if x not in first]
    pool = first + near + [w for w in (BIZ_POOL if first[0] in BIZ else UI_POOL) if w not in first + near]
    pieces, need, off_topic = [], d, False
    for k, w in enumerate(pool):
        if need <= 0.02:
            break
        a, b = wins[w]
        cur = a + c["off"] if (k == 0 and "off" in c) else used.get(w, a)
        cur = max(cur, used.get(w, a)) if not (k == 0 and "off" in c) else cur
        avail = b - cur
        if avail < MIN_PIECE:
            continue
        seg_d = min(need, avail)
        if need - seg_d < MIN_PIECE and need - seg_d > 0.02 and avail > need:
            seg_d = need
        pieces.append({"d": round(seg_d, 3), "ms": round(cur, 3), "w": w, "match": w in first})
        used[w] = cur + seg_d
        need -= seg_d
        if k >= len(first) and w not in first:
            off_topic = True
    if need > 0.05:
        warns.append(f"[{seg}] OUT OF FOOTAGE for '{c['label']}' ({need:.1f}s short)")
    if off_topic:
        warns.append(f"[{seg}] '{c['label']}' needed filler: " + ",".join(p["w"] for p in pieces))
    return pieces


def build_clips(lines, t_lo, t_hi):
    """Return (clips, caps) with times relative to t_lo."""
    wins = PLAN["windows"]
    used = {}
    clips, caps, warns = [], [], []
    starts = [(t_lo if i == 0 else l["seg"]) for i, l in enumerate(lines)]
    ends = starts[1:] + [t_hi]
    for line, ls, le in zip(lines, starts, ends):
        words = find_seg(line["seg"])["words"]
        cs = line["clips"]
        times = [None] * len(cs)
        times[0] = ls
        ptr = 0
        for i in range(1, len(cs)):
            aw = cs[i].get("at_word")
            if not aw:
                continue
            for j in range(ptr, len(words)):
                if norm(words[j]["w"]) == norm(aw) and words[j]["s"] > (times[i - 1] if times[i - 1] is not None else ls) + 0.05:  # next matching word after the previous cue (was +0.6, which skipped close cues)
                    times[i] = words[j]["s"]
                    ptr = j + 1
                    break
            else:
                warns.append(f"[{line['seg']}] word '{aw}' not found; spaced evenly")
        # fill unspecified by interpolation
        known = [i for i, t in enumerate(times) if t is not None] + [len(cs)]
        for a, b in zip(known, known[1:]):
            ta = times[a]
            tb = times[b] if b < len(cs) else le
            for k in range(a + 1, b):
                times[k] = ta + (tb - ta) * (k - a) / (b - a)
        for i, c in enumerate(cs):
            t0 = times[i]
            t1 = times[i + 1] if i + 1 < len(cs) else le
            run = t0
            for piece in take(c, t1 - t0, wins, used, line["seg"], warns):
                clips.append({"t": round(run - t_lo, 3), "d": piece["d"], "ms": piece["ms"], "label": c["label"], "w": piece["w"], "match": piece["match"]})
                run += piece["d"]
        caps.append({"t": round(ls - t_lo, 3), "d": round(min(le - ls, 2.8), 3), "text": line["cap"]})
    return clips, caps, warns


HTML = """<!doctype html>
<html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=1280, height=720"/>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
body{{margin:0;background:#0b0f14;font-family:Inter,system-ui,Arial,sans-serif}}
#root{{position:relative;width:1280px;height:720px;overflow:hidden;background:#0b0f14}}
video.clip{{position:absolute;left:0;top:0;width:1280px;height:720px;object-fit:cover;transform-origin:50% 0%}}
.cap{{position:absolute;left:0;right:0;bottom:0;height:170px;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(to top,rgba(5,8,12,.94) 0%,rgba(5,8,12,.9) 60%,rgba(5,8,12,0) 100%);color:#fff;font-size:46px;font-weight:800;letter-spacing:.5px;text-align:center;padding:0 60px;box-sizing:border-box}}
.lbl{{position:absolute;left:28px;top:24px;padding:8px 16px;border-radius:999px;background:rgba(8,12,18,.82);border:1px solid rgba(34,211,238,.6);color:#67e8f9;font-size:21px;font-weight:700;letter-spacing:1.2px}}
</style></head><body>
<div id="root" data-composition-id="main" data-width="1280" data-height="720" data-duration="{dur}">
{body}
</div>
<script>
window.__timelines = window.__timelines || {{}};
const tl = gsap.timeline({{paused:true}});
{tweens}
window.__timelines["main"] = tl;
</script></body></html>
"""


# Real recordings of the live app (QA account, nothing generated, nothing saved) placed over lines that no master footage shows.
# (act, start, end, file, source offset); times are the act's own clock (Act A: wav seconds; Act C: seconds after C_START).
EXTRA = [
    # Generated b-roll (MuAPI seedance-pro-t2v-fast, 720p, 5 s each, no on-screen text asked for). One line each, placed on the narration words:
    ("hf_a", 98.70, 103.88, "gen_a.mp4", 0.0),    # "they might not say it, but you become easy to replace": exhausted editor, phone buzzing with client notifications
    ("hf_a", 103.88, 109.05, "gen_b.mp4", 0.0),   # "multiply that by three clients, five clients, ten ... more clients should mean more money": notifications stacking up
    ("hf_a", 109.05, 111.30, "gen_c.mp4", 1.0),   # "more tabs": a monitor buried under dozens of overlapping browser windows (regenerated, run 39)
    ("hf_a", 111.30, 114.30, "gen_d.mp4", 1.7),   # "more late nights, more Sunday night rendering": 2 a.m. desk, progress bar, clock, face in hands
    ("hf_c", 35.5, 41.7, "muapi_price.mp4", 1.5),         # "Generation runs on your own MUAPI key": Academy lesson table (muapi /sync-lipsync at about $0.50 per clip); source offset 1.5 s skips the page top
    ("hf_c", 114.13, 117.41, "cta_button.mp4", 7.7),     # "Click the button on this page": landing page, hovering the Personalize a Business button
    # Remaining weak lines, fixed with footage already in the project ($0): the empty Image Studio canvas (master 50.2 s, slow push-in) is a literal "blank box";
    # the generated tab-chaos shot (gen_c) sits under "the dozen tools, the dozen bills and the tab chaos".
    ("hf_c", 82.40, 86.00, "blank_canvas.mp4", 0.0),     # "...that starts from a blank box, one tool at a time."
    ("hf_c", 91.10, 94.55, "gen_c.mp4", 0.8),            # "Keep the dozen tools, the dozen bills and the tab chaos."
]


def apply_extra(name, clips):
    out = list(clips)
    for act, t0, t1, fn, ms in EXTRA:
        if act != name:
            continue
        nxt = []
        for c in out:
            a, b = c["t"], c["t"] + c["d"]
            if b <= t0 + 1e-6 or a >= t1 - 1e-6:
                nxt.append(c)
                continue
            if a < t0 - 0.05:
                nxt.append({**c, "d": round(t0 - a, 3)})
            if b > t1 + 0.05:
                nxt.append({**c, "t": round(t1, 3), "d": round(b - t1, 3), "ms": round(c["ms"] + (t1 - a), 3)})
        nxt.append({"t": t0, "d": round(t1 - t0, 3), "ms": ms, "label": "", "w": "EXTRA", "match": False, "src": f"assets/{fn}"})
        out = sorted(nxt, key=lambda c: c["t"])
    return out


def write_act(name, lines, t_lo, t_hi):
    clips, caps, warns = build_clips(lines, t_lo, t_hi)
    clips = apply_extra(name, clips)
    body, tw = [], []
    for i, c in enumerate(clips):
        body.append(f'<video id="c{i}" class="clip" src="{c.get("src", "assets/master30.mp4")}" data-start="{c["t"]}" data-duration="{c["d"]}" '
                    f'data-media-start="{c["ms"]}" data-track-index="0" muted playsinline></video>')
        tw.append(f'tl.fromTo("#c{i}",{{scale:1.10}},{{scale:1.075,duration:{c["d"]},ease:"none"}},{c["t"]});')
        # Keep each tool label inside its own shot (so it never overlaps the next label) and
        # leave it out when the shot is too short to show the 0.25 s entrance plus a short hold.
        lbl_dur = min(max(0.5, c["d"] - 0.3), c["d"] - 0.15)
        if c["match"] and lbl_dur >= 0.3:
            body.append(f'<div id="lb{i}" class="clip lbl" data-start="{c["t"] + 0.15:.3f}" data-duration="{lbl_dur:.3f}" data-track-index="3">{c["label"]}</div>')
            tw.append(f'tl.from("#lb{i}",{{opacity:0,y:-8,duration:.25,ease:"power2.out"}},{c["t"] + 0.15:.3f});')
    for j, k in enumerate(caps):
        body.append(f'<div id="cap{j}" class="clip cap" data-start="{k["t"]}" data-duration="{k["d"]}" data-track-index="2"><span>{k["text"]}</span></div>')
        tw.append(f'tl.from("#cap{j}",{{opacity:0,y:18,duration:.35,ease:"power3.out"}},{k["t"] + 0.05:.3f});')
    ws = PROJ / name
    (ws / "assets").mkdir(parents=True, exist_ok=True)
    for fn in {e[3] for e in EXTRA if e[0] == name}:
        shutil.copy(REPO / "docs/vsl/v3/extra-broll" / fn, ws / "assets" / fn)
    (ws / "index.html").write_text(HTML.format(dur=round(t_hi - t_lo, 3), body="\n".join(body), tweens="\n".join(tw)))
    (ws / "hyperframes.json").write_text("{}")
    (PROJ / "artifacts" / f"{name}_clips.json").write_text(json.dumps({"clips": clips, "caps": caps}, indent=1))
    print(f"{name}: {len(clips)} clips, {len(caps)} captions, duration {t_hi - t_lo:.2f}s")
    for w in warns:
        print("  WARN", w)


def plan():
    write_act("hf_a", PLAN["act_a"], 0.0, A_END)
    write_act("hf_c", PLAN["act_c"], C_START, WAV_END)


def render(name):
    ws = PROJ / name
    sh(["npx", "--yes", "hyperframes@0.10.79", "lint"], cwd=ws)
    sh(["npx", "--yes", "hyperframes@0.10.79", "render", "--output", PROJ / f"renders/{name}.mp4", "--fps", FPS, "--quality", "standard"], cwd=ws)


# ---------------------------------------------------------------- anchor cut (master 177 -> 733)
# Black frames in the master that sit under narration: (black_start, black_end, start of same-studio footage to show instead)
# A negative replacement start means HOLD: show the frame at |start| for the whole patched stretch (used where the page sat blank for seconds).
PATCHES = [(177.10, 178.30, 178.5), (476.96, 478.28, 479.0),  # the 438.76 and 496.08 black frames now sit inside the Lip Sync / VFX hold patches below
           (618.64, 619.2, 623.0), (620.8, 621.28, 624.0),
           # Recipes: workflow page -> 0.3 s Agents flash -> 1.4 s wrong start screen -> 4.4 s blank page -> grid at 645.80. Hold the clean grid (static 645.8-649.4).
           (639.90, 645.80, -646.20),
           # Weak b-roll fixes: hold the footage the narration is describing over the wrong start-screen / flash frames.
           (390.30, 395.60, -396.80),   # "Need a voice over? Pick a speech model..." -> Minimax Speech form (was the music player)
           (416.55, 418.70, -416.30),   # "Marketing studio..." -> Marketing Studio card (was a Nano Banana start screen)
           (438.30, 442.90, -443.20),   # "Lip sync..." -> Lip Sync Studio (was a white flash + Nano Banana start screen)
           (495.10, 499.90, -501.10),   # "VFX studio..." -> AI VFX Studio (was AI Influencer result, flashes, Nano Banana start screen)
           (490.80, 492.45, -205.00),   # "...then personalize it for a business" -> the Personalize wizard with a business found (was the AI Influencer result)
           (492.70, 494.00, -703.00)]   # "...or post it to social" -> the Publish to social destinations screen
# Shorter dark flashes (page reloads in the recording): hold the stable screen from just before the flash instead.
# start of the replacement = (flash_start - 0.10) - (flash_len + 0.22) - 0.05
PATCHES += [(bs, be, round(bs - 0.15 - (be - bs + 0.22), 2)) for bs, be in
            [(187.16, 187.48), (456.28, 456.44), (628.84, 629.16)]]  # 416.56, 418.12 and 499.44 flashes sit inside the hold patches


def q(x):
    """Snap a time to the 1/30 s frame grid so audio and video parts have identical lengths."""
    return round(x * FPS) / FPS


def anchor_segments():
    """Returns (audio_pieces, segs). audio_pieces: (a, b) master ranges cut only inside silences. segs: (aud_a, aud_b, pic_a, pic_b)
    picture parts; they also split at black-frame patches and static stretches (picture only, the narration stays continuous)."""
    sil = [tuple(x) for x in SIL if x[0] >= A_END and x[1] <= ANCHOR_END]
    base, cur = [], A_END
    for s, e in sil:
        base.append((q(cur), q(s + KEEP)))
        cur = e - KEEP
    base.append((q(cur), q(ANCHOR_END)))
    segs, placed = [], set()
    for a, b in base:
        cur = a
        for bs, be, ps in sorted(PATCHES):
            bs, be = q(bs - 0.10), q(be + 0.12)
            if a <= bs and be <= b:
                if bs > cur:
                    segs.append((cur, bs, cur, bs))
                segs.append((bs, be, q(abs(ps)), q(abs(ps)) + (0 if ps < 0 else be - bs)))  # hold: zero-length source
                placed.add(bs)
                cur = be
        segs.append((cur, b, cur, b))
    missed = [pp for pp in PATCHES if q(pp[0] - 0.10) not in placed]
    if missed:
        print("WARN patches not placed (they straddle a cut):", missed)
    # split picture-only parts where the screen is static, so those pieces can get the push-in
    out = []
    for aa, ab, pa, pb in segs:
        if pa != aa:
            out.append((aa, ab, pa, pb))
            continue
        cuts = [aa]
        for fs, fe in FREEZE:
            if fe - fs >= ZMIN:
                for x in (q(max(fs, aa)), q(min(fe, ab))):
                    if aa < x < ab and min(fe, ab) - max(fs, aa) >= ZMIN:
                        cuts.append(x)
        cuts = sorted(set(cuts + [ab]))
        out += [(x, y, x, y) for x, y in zip(cuts, cuts[1:]) if y - x > 0.02]  # keep one-frame (0.033 s) intervals so the picture total equals the narration total
    return base, out


def is_static(aa, ab):
    return any(fs <= aa + 0.05 and ab - 0.05 <= fe and fe - fs >= ZMIN for fs, fe in FREEZE) and ab - aa >= ZMIN - 0.1


def anchor():
    base, segs = anchor_segments()
    tmp = PROJ / "assets/video/anchor_parts"
    tmp.mkdir(parents=True, exist_ok=True)
    # REUSE_PARTS=1 reuses a part only when its sidecar .key matches a hash of everything that shaped it (segment times, the full ffmpeg filter,
    # zoom settings, and the master's size and mtime). A part is written under a temporary name and the .key only after the encode finished, so a
    # build that stopped half way, or one made from different inputs, is re-encoded instead of being trusted.
    reuse = os.environ.get("REUSE_PARTS") == "1"
    if not reuse:
        for old in list(tmp.glob("p*.mp4")) + list(tmp.glob("p*.key")):
            old.unlink()
    # master identity: path, size, mtime and a hash of its first and last 1 MB (cheap, but catches a same-size, same-mtime replacement in practice)
    with open(MASTER, "rb") as mf:
        head = mf.read(1 << 20)
        mf.seek(max(0, os.path.getsize(MASTER) - (1 << 20)))
        tail = mf.read()
    master_id = f"{MASTER}:{os.path.getsize(MASTER)}:{int(os.path.getmtime(MASTER))}:{hashlib.sha256(head + tail).hexdigest()}"
    enc = ["-c:v", "libx264", "-crf", "17", "-preset", "fast", "-pix_fmt", "yuv420p"]  # encoder settings, part of every part's key
    toolchain = subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True).stdout.splitlines()[0]
    files, nzoom, reused = [], 0, 0
    for i, (aa, ab, pa, pb) in enumerate(segs):  # video-only parts (small ffmpeg runs keep memory low)
        f = tmp / f"p{i:03d}.mp4"
        d = ab - aa
        n = round(d * FPS)
        vf = f"fps={FPS},scale=1280:720"
        for b0, b1, bx, by, bw, bh in BOXES:  # cover the leaked text card where this part's picture overlaps it
            if pa < b1 and pb > b0:
                vf += f",drawbox=x={bx}:y={by}:w={bw}:h={bh}:color=0x06090d:t=fill:enable='between(t,{max(0, b0 - pa):.2f},{b1 - pa:.2f})'"
        hold = pb == pa  # one frame held for the whole part
        static = hold or (pa == aa and is_static(aa, ab))
        if hold:
            vf += f",trim=end_frame=1,tpad=stop_mode=clone:stop_duration={d:.4f},fps={FPS}"
        # the Personalize-wizard hold (205 s) replaced one static part and takes its place in the in/out alternation; the extra Publish-to-social hold (703 s)
        # stays out of it and always pushes in, so every other push-in keeps the direction it had before these two patches were added.
        extra_hold = hold and round(pa) == 703
        if static and not extra_hold:
            nzoom += 1
        if static:  # static screen: slow push-in (alternating in/out) so it never sits dead
            z = f"1+{ZOOM}*on/{n}" if (nzoom % 2 or extra_hold) else f"1+{ZOOM}*(1-on/{n})"
            vf += f",scale=2560:1440,zoompan=z='{z}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1280x720:fps={FPS}"
        vf += ",format=yuv420p"
        key = hashlib.sha256(json.dumps([round(aa, 4), round(ab, 4), round(pa, 4), round(pb, 4), n, vf, FPS, master_id, enc, toolchain]).encode()).hexdigest()
        keyf = f.with_suffix(".key")
        if reuse and f.exists() and keyf.exists() and keyf.read_text() == key:
            files.append(f)
            reused += 1
            continue
        keyf.unlink(missing_ok=True)
        part = f.with_name(f.stem + ".tmp.mp4")
        sh(["ffmpeg", "-y", "-loglevel", "error", "-ss", pa, "-i", MASTER, "-frames:v", n, "-an", "-vf", vf, *enc, part])
        part.replace(f)
        keyf.write_text(key)
        files.append(f)
    lst = tmp / "list.txt"
    lst.write_text("".join(f"file '{f}'\n" for f in files))
    vid = PROJ / "assets/video/anchor_video.mp4"
    sh(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", vid])
    # narration: cut only inside silences, on the master's PICTURE clock (atrim works on pts). The master's audio carries about 0.36% more samples per
    # picture second than its picture (it was squeezed to fit), so each piece comes out slightly longer than its picture. Bring every piece to
    # exactly the length of its picture with atempo (pitch-preserving, inaudible). Without this the join either overlaps audio timestamps in ~100 places
    # (what the first v3 build shipped) or pads the picture with a ~1.7 s freeze.
    import numpy as np
    sr = 44100
    pdir = PROJ / "assets/audio/anchor_pieces"
    pdir.mkdir(parents=True, exist_ok=True)
    graph = ";".join(f"[0:a]atrim=start={a}:end={b},asetpts=PTS-STARTPTS,aresample={sr}[a{i}]" for i, (a, b) in enumerate(base))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", MASTER, "-filter_complex", graph]
    for i in range(len(base)):
        cmd += ["-map", f"[a{i}]", "-c:a", "pcm_f32le", "-ac", "1", "-ar", sr, pdir / f"n{i:02d}.wav"]
    sh(cmd)
    chunks, worst = [], 0.0
    for i, (a, b) in enumerate(base):
        x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", str(pdir / f"n{i:02d}.wav"), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout, dtype=np.float32)
        want = round((b - a) * sr)
        rho = len(x) / want
        worst = max(worst, rho)
        if abs(rho - 1) > 1e-4:
            x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", f"atempo={rho:.6f}", "-f", "f32le", "-"],
                                             input=x.tobytes(), capture_output=True, check=True).stdout, dtype=np.float32)
        x = x[:want] if len(x) >= want else np.concatenate([x, np.zeros(want - len(x), dtype=np.float32)])  # exact length (the difference is a few samples of silence)
        chunks.append(x)
    raw = PROJ / "assets/audio/anchor_audio_raw.wav"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-c:a", "pcm_f32le", str(raw)], input=np.concatenate(chunks).tobytes(), check=True)
    print(f"anchor narration: {len(base)} pieces brought to picture length (tempo x1.000-x{worst:.4f})")
    fix142(raw, base)  # re-voiced sentences (see FIXES); each self-checks that its window holds the old sentence
    aud = PROJ / "assets/audio/anchor_audio.m4a"
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "aac", "-b:a", "128k", "-ac", "1", "-ar", "44100", aud])
    out = PROJ / "assets/video/anchor_cut.mp4"
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", vid, "-i", aud, "-map", "0:v", "-map", "1:a", "-c", "copy", out])
    json.dump(segs, open(PROJ / "artifacts/anchor_segments.json", "w"))
    total = sum(x[1] - x[0] for x in segs)
    print(f"anchor: {len(segs)} picture parts ({nzoom} with push-in), {len(base)} narration pieces, {total:.2f}s kept of {ANCHOR_END - A_END:.2f}s (cut {ANCHOR_END - A_END - total:.2f}s of dead air), {reused} parts reused")


# ---------------------------------------------------------------- assemble
def audio_cut(a, b, out):
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", PROJ / "assets/audio/master_narration.wav", "-ss", a, "-to", b,
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "1", out])


def mux(video, audio, out):
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", video, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "copy", "-shortest", out])


def assemble():
    seg = PROJ / "assets/video"
    audio_cut(0, A_AUDIO_END, PROJ / "assets/audio/a.m4a")
    audio_cut(C_START, WAV_END, PROJ / "assets/audio/c.m4a")
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", PROJ / "renders/hf_a.mp4", "-vf", f"tpad=stop_mode=clone:stop_duration={A_PAD:.4f},format=yuv420p",
        "-c:v", "libx264", "-crf", "16", "-preset", "fast", "-an", seg / "a_pad.mp4"])
    mux(seg / "a_pad.mp4", PROJ / "assets/audio/a.m4a", seg / "a_av.mp4")
    mux(PROJ / "renders/hf_c.mp4", PROJ / "assets/audio/c.m4a", seg / "c_full_av.mp4")
    sh(["ffmpeg", "-y", "-loglevel", "error", "-ss", C_HEAD_TRIM, "-i", seg / "c_full_av.mp4", "-c:v", "libx264", "-crf", "16", "-preset", "fast",
        "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", seg / "c_av.mp4"])
    # join with OpenMontage's own video_stitch tool (hard cuts, all parts already 1280x720 / 30 fps)
    sys.path.insert(0, str(OM))
    from tools.video.video_stitch import VideoStitch
    out = PROJ / "renders/final.mp4"
    res = VideoStitch().execute({"operation": "stitch", "clips": [str(seg / "a_av.mp4"), str(seg / "anchor_cut.mp4"), str(seg / "c_av.mp4")],
                                 "output_path": str(out), "transition": "cut", "auto_normalize": True, "target_resolution": "1280x720",
                                 "target_fps": FPS, "crf": 20, "preset": "medium"})
    print("video_stitch:", res.success, res.error, json.dumps(res.data)[:300])
    if not res.success:
        raise SystemExit("video_stitch failed")
    # chapter map: master time -> new time
    _, segs = anchor_segments()
    def new_t(t):
        if t < A_END:
            return t
        if t >= C_START:
            return A_END + A_PAD + sum(x[1] - x[0] for x in segs) + (t - C_START) - C_HEAD_TRIM
        acc = A_END + A_PAD
        for a, b, _, _ in segs:
            if t < a:
                return acc
            if t <= b:
                return acc + (t - a)
            acc += b - a
        return acc
    chapters = [("The hook", 0), ("The problem: a dozen tools, a dozen bills", 41), ("The reveal: 30+ studios in one place", 123),
                ("Free personalization, start to finish", 177), ("Studio highlights", 350.5), ("Recap and straight answers", 733.0), ("What to do next", 819.0)]
    res = [{"title": t, "startSec": int(round(new_t(s)))} for t, s in chapters]
    (PROJ / "artifacts/chapters_v3.json").write_text(json.dumps(res, indent=1))
    print(json.dumps(res, indent=1))


def web():
    sh(["ffmpeg", "-y", "-loglevel", "error", "-i", PROJ / "renders/final.mp4", "-c:v", "libx264", "-crf", "27", "-preset", "slow", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", PROJ / "renders/final_web.mp4"])


if __name__ == "__main__":
    stages = sys.argv[1:] or ["prep", "plan"]
    for s in stages:
        {"prep": prep, "plan": plan, "render_a": lambda: render("hf_a"), "render_c": lambda: render("hf_c"), "anchor": anchor, "assemble": assemble, "web": web}[s]()
