"""Build a JianYing (CapCut China) draft from a Motion Director film, and optionally install it.

Motion Director's port of video-shotcraft's JianYing export (references/jianying-export.md). This folder came from
"Download JianYing draft": `plate.mp4` (the film with no captions and no sound, rendered by the app), `audio/` (the
sound effects and music), and `timeline.json` (the shots, caption lines and sound cues, in frames).

What stays editable in JianYing: each shot (one plate segment per shot: speed, order, colour), every caption (native
text: wording, size, colour), every sound effect and the music (audio tracks with their volume). The motion inside a
shot is baked into the plate.

    python3 -m venv .venv && .venv/bin/pip install "pyJianYingDraft==0.3.*"
    .venv/bin/python build_draft.py            # builds the draft in ./staging (check it first)
    .venv/bin/python build_draft.py install    # builds it and installs it into JianYing's draft folder

Mac: JianYing Pro 11.2 was tested by upstream (mac_draft.py); quit JianYing first. Windows: built the supported way
but not tested on a real machine by upstream (windows_draft.py); the first time, check a short draft opens.
JianYing upgrades and encrypts a plain draft when it opens it: re-export from Motion Director to change it again.
"""

import json
import os
import platform
import sys

import pyJianYingDraft as draft

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "timeline.json"), encoding="utf-8") as f:
    T = json.load(f)
FPS = int(T["fps"])
NAME = T["name"]
STAGING = os.path.join(HERE, "staging")


def f2us(f):
    """Frames -> microseconds. A segment is Timerange(f2us(f0), f2us(f1) - f2us(f0)): both ends rounded on their own,
    so neighbouring segments never open a 1 us gap or overlap (pyJianYingDraft refuses an overlap)."""
    return round(f * 1_000_000 / FPS)


def rng(f0, f1):
    return draft.Timerange(f2us(f0), f2us(f1) - f2us(f0))


def lanes_for(cues):
    """Overlapping sounds mix in the app, but a JianYing track cannot hold two at once: greedy lanes."""
    lanes, placed = [], []
    for cue in sorted(cues, key=lambda c: c[0]):
        start, dur = cue[0], cue[1]
        lane = next((i for i, end in enumerate(lanes) if end <= start), len(lanes))
        if lane == len(lanes):
            lanes.append(0)
        lanes[lane] = start + dur
        placed.append((lane, *cue))
    return len(lanes), placed


def build():
    os.makedirs(STAGING, exist_ok=True)
    plate_path = os.path.join(HERE, T["plate"])
    assert os.path.exists(plate_path), f"Missing plate: {plate_path}"
    folder = draft.DraftFolder(STAGING)
    script = folder.create_draft(NAME, int(T["width"]), int(T["height"]), fps=FPS, allow_replace=True)
    script.append_track(draft.TrackSpec(draft.TrackType.video, name="Plate"))
    plate = draft.VideoMaterial(plate_path)
    total_us = min(plate.duration, f2us(T["totalFrames"]))
    for _label, f0, f1 in T["shots"]:
        r = rng(f0, f1)
        if r.start >= total_us:
            continue
        r = draft.Timerange(r.start, min(r.duration, total_us - r.start))
        script.add_segment(draft.VideoSegment(plate, r, source_timerange=r), "Plate")

    if T["captions"]:
        cap = T["captionStyle"]
        style = draft.TextStyle(size=float(cap["size"]), color=tuple(cap["color"]), align=1)
        clip = draft.ClipSettings(transform_y=float(cap["transformY"]))
        script.append_track(draft.TrackSpec(draft.TrackType.text, name="Captions"))
        for text, f0, f1 in T["captions"]:
            script.add_segment(draft.TextSegment(text, rng(f0, f1), style=style, clip_settings=clip), "Captions")

    for kind, label in (("music", "Music"), ("sfx", "SFX")):
        cues = []
        for file, start_f, dur_f, volume, trim_f in T[kind]:
            mat = draft.AudioMaterial(os.path.join(HERE, file))
            start = f2us(start_f)
            trim = f2us(trim_f)
            dur = min(f2us(start_f + dur_f) - start, mat.duration - trim, total_us - start)
            if dur <= 0:
                continue
            cues.append((start, dur, mat, float(volume), trim))
        n, placed = lanes_for(cues)
        for i in range(n):
            script.append_track(draft.TrackSpec(draft.TrackType.audio, name=f"{label}{i + 1}"))
        for lane, start, dur, mat, volume, trim in placed:
            script.add_segment(
                draft.AudioSegment(mat, draft.Timerange(start, dur), source_timerange=draft.Timerange(trim, dur), volume=volume),
                f"{label}{lane + 1}")

    script.save()
    print(f"Draft built: {os.path.join(STAGING, NAME)}")
    return os.path.join(STAGING, NAME)


if __name__ == "__main__":
    draft_dir = build()
    if "install" in sys.argv[1:]:
        sys.path.insert(0, HERE)
        if platform.system() == "Darwin":
            import mac_draft
            info = mac_draft.macify(draft_dir, NAME)
            backup = mac_draft.install(draft_dir, NAME, info)
            print(f"Installed in JianYing's draft library: {NAME} (registry backup: {backup})")
        elif platform.system() == "Windows":
            import windows_draft
            print(f"Installed: {windows_draft.install(draft_dir, NAME)}")
        else:
            print("JianYing runs on Mac and Windows; copy the staging folder to one of those.")
