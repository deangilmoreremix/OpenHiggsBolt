#!/usr/bin/env python3
"""Add a quiet background-music bed to the narrated deep-dive videos.

Idempotent: every run extracts the ORIGINAL mp4 from git (`git show <ref>:public/deep-dives/<id>.mp4`,
default ref HEAD) and writes the mixed file over public/deep-dives/<id>.mp4, so a file is never mixed twice.
NOTE: once the mixed files are committed, HEAD already holds the mixed version. Pass --ref <commit before the
music commit> (e.g. origin/main) to rebuild from the untouched originals.

Only the audio changes: video is stream-copied, container/faststart kept, audio AAC mono 80k.
Track = sorted(mp4 names)[index] mod 4 over bgmlib/*.mp3 (sorted).
Mix: music level = narration mean - 24 dB, sidechain-ducked by the narration (threshold 0.03, ratio 8,
attack 20, release 400), 1.5 s fade in, 3 s fade out, loops joined with a 2 s acrossfade, amix (normalize=0),
alimiter at -1.9 dBFS.

Usage: python3 scripts/add-deep-dive-music.py [--ref origin/main] [--only id,id] [--verify-only]
"""
import argparse, json, os, re, subprocess, sys, tempfile, math

ROOT = subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip()
VID_DIR = "public/deep-dives"
BGM_DIR = os.path.join(ROOT, "public/motion-studio/bgmlib")
TRACKS = sorted(f for f in os.listdir(BGM_DIR) if f.endswith(".mp3"))
REL_DB, XFADE = -24.0, 2.0


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, check=kw.pop("check", True), **kw)


def probe(path):
    j = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path]).stdout)
    v = [s for s in j["streams"] if s["codec_type"] == "video"]
    a = [s for s in j["streams"] if s["codec_type"] == "audio"]
    return j, v, a


def vol(path, ss=None, t=None):
    cmd = ["ffmpeg", "-hide_banner", "-nostats"]
    if ss is not None:
        cmd += ["-ss", f"{ss}", "-t", f"{t}"]
    cmd += ["-i", path, "-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"]
    err = run(cmd).stderr
    m = float(re.search(r"mean_volume: (-?[\d.]+|-inf)", err).group(1))
    x = float(re.search(r"max_volume: (-?[\d.]+|-inf)", err).group(1))
    return m, x


def vmd5(path):
    out = run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:v", "-c", "copy", "-f", "md5", "-"]).stdout
    return out.strip()


def silences(path, db=-35, d=1.0):
    err = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-map", "0:a:0", "-af",
               f"silencedetect=n={db}dB:d={d}", "-f", "null", "-"]).stderr
    st = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", err)]
    en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
    return list(zip(st, en))


_track_mean = {}
def track_mean(tr):
    if tr not in _track_mean:
        _track_mean[tr] = vol(os.path.join(BGM_DIR, tr))[0]
    return _track_mean[tr]


def mix(orig, out, track, dur, rate=48000, limit=0.8):
    nar_mean, _ = vol(orig)
    tpath = os.path.join(BGM_DIR, track)
    tlen = float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", tpath]).stdout)
    gain = nar_mean + REL_DB - track_mean(track)
    n = max(1, math.ceil((dur - XFADE) / (tlen - XFADE)))
    inputs = ["-i", orig] + sum([["-i", tpath] for _ in range(n)], [])
    fc = []
    for i in range(n):
        fc.append(f"[{i+1}:a]aformat=sample_rates={rate}:channel_layouts=mono[m{i}]")
    cur = "m0"
    for i in range(1, n):
        fc.append(f"[{cur}][m{i}]acrossfade=d={XFADE}[x{i}]")
        cur = f"x{i}"
    fc.append(f"[{cur}]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume={gain:.2f}dB,"
              f"afade=t=in:st=0:d=1.5,afade=t=out:st={dur-3:.3f}:d=3[bed]")
    fc.append("[0:a]asplit=2[nar][key]")
    fc.append("[bed][key]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400:makeup=1[duck]")
    fc.append("[nar][duck]amix=inputs=2:duration=first:normalize=0:dropout_transition=0,"
              f"alimiter=limit={limit}:level=0[mixed]")
    run(["ffmpeg", "-y", "-hide_banner", "-v", "error", *inputs, "-filter_complex", ";".join(fc),
         "-map", "0:v:0", "-map", "[mixed]", "-c:v", "copy", "-c:a", "aac", "-b:a", "80k", "-ar", str(rate),
         "-ac", "1", "-movflags", "+faststart", out])
    return gain


def verify(orig, new, track):
    res, ok = {}, True
    jo, vo, ao = probe(orig)
    jn, vn, an = probe(new)
    res["streams"] = (len(vn) == 1 and len(an) == 1 and vn[0]["codec_name"] == "h264" and an[0]["codec_name"] == "aac"
                      and an[0]["channels"] == 1 and int(an[0]["sample_rate"]) == int(ao[0]["sample_rate"]))
    res["vmd5"] = vmd5(orig) == vmd5(new)
    vdur = float(vn[0]["duration"])
    res["ddur"] = abs(float(an[0]["duration"]) - vdur)
    res["ddur_ok"] = res["ddur"] < 0.1
    mo, xo = vol(orig); mn, xn = vol(new)
    res["mean_o"], res["mean_n"], res["max_n"] = mo, mn, xn
    res["mean_ok"] = abs(mn - mo) <= 1.5 and xn < -1.0
    # 10 s window with narration present: first 10 s span fully outside silences (-35 dB / 0.5 s)
    sil = silences(orig, -35, 0.5)
    t, win = 5.0, None
    while t + 10 <= vdur - 4:
        if all(e <= t or s >= t + 10 for s, e in sil):
            win = t; break
        t += 1.0
    if win is None:
        win = max(0.0, vdur / 2 - 5)
    wo, _ = vol(orig, win, 10); wn, _ = vol(new, win, 10)
    res["win"], res["win_d"], res["win_ok"] = win, wn - wo, abs(wn - wo) <= 1.5
    # silent stretch (longest silence, trimmed 0.2 s each side)
    sil1 = [(s, e) for s, e in silences(orig, -35, 0.5) if e - s >= 0.5 and s > 0.5 and e < vdur - 0.5]
    if sil1:
        s, e = max(sil1, key=lambda p: p[1] - p[0])
        sm, _ = vol(new, s + 0.15, max(0.2, e - s - 0.3))
        res["sil"] = sm
        res["sil_ok"] = -80 < sm < -40
    else:
        res["sil"], res["sil_ok"] = None, True  # no silence >=1 s in original: nothing to check
    res["ok"] = all(res[k] for k in ("streams", "vmd5", "ddur_ok", "mean_ok", "win_ok", "sil_ok"))
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", default="HEAD")
    ap.add_argument("--only")
    ap.add_argument("--verify-only", action="store_true")
    a = ap.parse_args()
    os.chdir(ROOT)
    names = sorted(f for f in os.listdir(VID_DIR) if f.endswith(".mp4"))
    only = set(a.only.split(",")) if a.only else None
    tmp = tempfile.mkdtemp(prefix="ddmusic-")
    rows, fails = [], 0
    for idx, f in enumerate(names):
        id_ = f[:-4]
        if only and id_ not in only:
            continue
        track = TRACKS[idx % len(TRACKS)]
        orig = os.path.join(tmp, f"{id_}.orig.mp4")
        with open(orig, "wb") as fh:
            fh.write(subprocess.check_output(["git", "show", f"{a.ref}:{VID_DIR}/{f}"]))
        dest = os.path.join(VID_DIR, f)
        if not a.verify_only:
            _, v, ao = probe(orig)
            tmpout = os.path.join(tmp, f"{id_}.mixed.mp4")
            for limit in (0.8, 0.7, 0.6):  # AAC re-encode can overshoot the limiter; tighten until max < -1 dB
                mix(orig, tmpout, track, float(v[0]["duration"]), int(ao[0]["sample_rate"]), limit)
                if vol(tmpout)[1] < -1.0:
                    break
            os.replace(tmpout, dest)
        r = verify(orig, dest, track)
        fails += not r["ok"]
        rows.append((id_, track, os.path.getsize(orig), os.path.getsize(dest), r))
        os.remove(orig)
        print(f"{id_:18s} {track:20s} ok={r['ok']}", flush=True)
    print(f"\n{'id':18s} {'track':20s} {'KB bef':>7s} {'KB aft':>7s} {'mean bef':>8s} {'mean aft':>8s} {'max aft':>7s} "
          f"{'dDur':>6s} {'win dB':>6s} {'sil mean':>8s} v-md5 ok")
    for id_, tr, sb, sa, r in rows:
        sil = "n/a" if r["sil"] is None else f"{r['sil']:.1f}"
        print(f"{id_:18s} {tr:20s} {sb//1024:7d} {sa//1024:7d} {r['mean_o']:8.1f} {r['mean_n']:8.1f} {r['max_n']:7.1f} "
              f"{r['ddur']:6.3f} {r['win_d']:+6.2f} {sil:>8s} {'Y' if r['vmd5'] else 'N'}   {'OK' if r['ok'] else 'FAIL'}")
    print(f"\ntotal before {sum(r[2] for r in rows)/1e6:.1f} MB, after {sum(r[3] for r in rows)/1e6:.1f} MB; failures: {fails}")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
