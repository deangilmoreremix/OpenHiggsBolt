#!/usr/bin/env python3
"""Tight-cut hype VSL assembly (ffmpeg only).  usage: assemble_tight_cut.py <A1|A2|A3|A5|A6|A7|A4|final|all> ...
Cards, studio clips (A5), personalization cut (A4) -> DD/tight/act_<id>.mp4, then concat + loudnorm -> DD/VSL_tight_cut.mp4."""
import json, glob, os, re, subprocess, sys, shutil
REPO = '/home/user/OpenHiggsBolt'
SP = '/tmp/claude-0/-home-user-OpenHiggsBolt/e8e5cea5-01c5-50c7-9d02-6ec84026276f/scratchpad'
DD = SP + '/dd'; T = DD + '/tight'; REC = SP + '/rec'; WK = T + '/work'
SFX = REPO + '/video/studio-demos/public/sfx'; FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
LOGO = REPO + '/public/brand/logo-header.png'
CY, VI, BG = '22d3ee', 'a855f7', '07090c'
os.makedirs(WK, exist_ok=True)
PLAN = json.load(open(REPO + '/docs/vsl/tight-cut.json')); DUR = json.load(open(T + '/durations.json'))
src = open(REPO + '/docs/vsl/deep-dive/recording/render_studio.py').read()
OLD = eval(re.search(r"^OLD = (\{.*?^\})", src, re.S | re.M).group(1))
# ---- cues from script.md
CUE = {}
for ln in open(REPO + '/docs/vsl/script.md'):
    if re.match(r'^\| (A|F|S)\d', ln):
        f = [x.strip() for x in ln.strip().strip('|').split('|')]
        c = ' | '.join(f[3:]); c = re.sub(r'\s*\([^)]*\)\s*$', '', c).strip()
        CUE[f[0]] = c.replace('->', '→')
def run(cmd):
    r = subprocess.run(['nice', '-n', '10'] + cmd, capture_output=True, text=True)
    if r.returncode: print(r.stderr[-1500:]); sys.exit(1)
def ff(*a): run(['ffmpeg', '-y', '-v', 'error', '-threads', '2'] + list(a))
def probe(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).decode())
ENC = ['-c:v', 'libx264', '-crf', '22', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2']
def wrap(s, n=20):
    out = []
    for part in s.split(' / '):
        cur = ''
        for w in part.split():
            if cur and len(cur) + 1 + len(w) > n: out.append(cur); cur = w
            else: cur = (cur + ' ' + w).strip()
        if cur: out.append(cur)
    return out
def tf(name, text):
    p = f'{WK}/{name}.txt'; open(p, 'w').write(text); return p
def title_case(s): return s.title().replace('Ai ', 'AI ').replace('Id', 'ID')
SFXMAP = {'whoosh': 'whoosh-big.mp3', 'tick': 'switch-tap.mp3'}
def card(lid, out, text, sfx='tick', logo=False, label=None):
    v = DUR[lid]; dur = v + 0.4
    lines = wrap(text); mx = max(len(l) for l in lines); size = int(min(150, 1750 / (mx * 0.66), 760 / (len(lines) * 1.25)))
    tfile = tf(lid, '\n'.join(lines)); cy = 'h*0.46' if not logo else 'h*0.56'
    dt = (f"drawtext=fontfile={FONT}:textfile={tfile}:fontcolor=white:fontsize='{size}*(0.90+0.10*min(t/0.6\\,1))':line_spacing=14:"
          f"x=(w-text_w)/2:y={cy}-text_h/2+(1-min(t/0.45\\,1))*30:alpha='min(t/0.35\\,1)'")
    bar = (f"drawbox=x=(iw-360)/2:y=ih*0.86:w=180*min(t/0.6\\,1):h=8:color=0x{CY}:t=fill,"
           f"drawbox=x=iw/2:y=ih*0.86:w=180*min(t/0.6\\,1):h=8:color=0x{VI}:t=fill")
    vf = f"{bar},{dt}"
    ins = ['-f', 'lavfi', '-t', f'{dur:.3f}', '-i', f'color=c=0x{BG}:s=1920x1080:r=30', '-i', f'{T}/{lid}.wav', '-i', f'{SFX}/{SFXMAP[sfx]}']
    fc = f"[0:v]{vf}[v0]"; last = 'v0'
    if logo:
        ins += ['-loop', '1', '-t', f'{dur:.3f}', '-i', LOGO]
        fc += f";[3:v]scale=960:-1:flags=lanczos,format=rgba,fade=t=in:st=0:d=0.4:alpha=1[lg];[v0][lg]overlay=(W-w)/2:H*0.14[v1]"; last = 'v1'
    fc += f";[1:a]adelay=150|150,apad[a1];[2:a]volume={0.5 if sfx=='whoosh' else 0.3}[a2];[a1][a2]amix=inputs=2:normalize=0,atrim=0:{dur:.3f},aresample=44100,aformat=channel_layouts=stereo[a]"
    ff(*ins, '-filter_complex', fc, '-map', f'[{last}]', '-map', '[a]', *ENC, '-t', f'{dur:.3f}', out)
def concat(files, out):
    lst = out + '.txt'; open(lst, 'w').write(''.join(f"file '{f}'\n" for f in files))
    ff('-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out)
def act_lines(aid): return [l['id'] for a in PLAN['acts'] if a['id'] == aid for l in a['lines']]
def do_cards(aid):
    files = []
    for i, lid in enumerate(act_lines(aid)):
        o = f'{WK}/{lid}.mp4'; logo = lid in ('A3_01', 'A7_06')
        card(lid, o, CUE[lid], 'whoosh' if i == 0 else 'tick', logo=logo); files.append(o)
    concat(files, f'{T}/act_{aid}.mp4'); print(aid, probe(f'{T}/act_{aid}.mp4'))
# ---- A5
def newest(rec):
    # newest by mtime; skip a stub re-record that is shorter than the last mark (storyboard)
    fs = sorted(glob.glob(f'{DD}/vid_{rec}/*.webm'), key=os.path.getmtime, reverse=True)
    last = max(t for t, l in json.load(open(f'{DD}/marks_{rec}.json')))
    for f in fs:
        try:
            if probe(f) >= last - 3: return f
        except Exception: pass
    return fs[0]
def recof(st, sec):
    if st in OLD:
        for r, s, *_ in OLD[st]:
            if s == sec: return r
        return None
    for s in json.load(open(f'{REPO}/docs/vsl/deep-dive/narration-{st}.json'))['sections']:
        if s['n'] == sec: return s.get('rec', st)
def sect_range(rec, sec):
    marks = json.load(open(f'{DD}/marks_{rec}.json')); vid = newest(rec); total = probe(vid)
    secs = [(t, l) for t, l in marks if l.split('_')[0].isdigit()]; ends = [t for t, l in marks if l.endswith('_end')]
    r = {}
    for k, (t, l) in enumerate(secs): r[int(l.split('_')[0])] = (t, secs[k + 1][0] if k + 1 < len(secs) else (ends[-1] if ends and ends[-1] > t else total))
    return vid, r.get(sec)
SWAP = json.load(open(WK + '/swaps.json')) if os.path.exists(WK + '/swaps.json') else {}
def studio_clip(st, line, out):
    lid = line['id']; sec = SWAP.get(lid, line['clip']['section']); rec = recof(st['studio'], sec)
    vid, (s, e) = sect_range(rec, sec); vdur = max(e - s, 1.0); v = DUR[lid]; target = v + 1.0
    speed = min(vdur / target, 3.0) if vdur > target else 1.0
    if vdur > target: vdur = min(vdur, target * speed)  # trim when the 3x cap is hit
    dur = target; hold = max(0, dur - vdur / speed)
    cue = CUE[lid].split(' / '); name = title_case(cue[0]) if cue[0] == cue[0].upper() else cue[0]
    sub = st['family'] + (' · ' + cue[1] if len(cue) > 1 else '')
    n1 = tf(lid + '_n', name); n2 = tf(lid + '_f', sub); n3 = tf(lid + '_p', f"STUDIO {st['index']:02d} / 33")
    al = "alpha='min(t/0.4\\,1)'"
    vf = (f"setpts=PTS/{speed:.4f},fps=30,scale=1920:1080:flags=lanczos,tpad=stop_mode=clone:stop_duration={hold + 0.5:.2f},"
          f"drawtext=fontfile={FONT}:textfile={n3}:fontcolor=white:fontsize=30:x=w-text_w-60:y=52:box=1:boxcolor=0x{VI}@0.9:boxborderw=16,"
          f"drawtext=fontfile={FONT}:textfile={n2}:fontcolor=0x{CY}:fontsize=30:x=70:y=h-210:box=1:boxcolor=0x000000@0.62:boxborderw=14:{al},"
          f"drawtext=fontfile={FONT}:textfile={n1}:fontcolor=white:fontsize=68:x=70:y=h-150:box=1:boxcolor=0x000000@0.62:boxborderw=20:{al}")
    ff('-ss', f'{s:.2f}', '-t', f'{vdur:.2f}', '-i', vid, '-i', f'{T}/{lid}.wav', '-filter_complex',
       f"[0:v]{vf}[v];[1:a]adelay=150|150,apad,aresample=44100,aformat=channel_layouts=stereo[a]", '-map', '[v]', '-map', '[a]', *ENC, '-t', f'{dur:.3f}', out)
    return rec, sec, speed
def do_A5():
    files = []; fam = {f['line']['id']: f for f in PLAN['families']}; cur = None
    famorder = [f['name'] for f in PLAN['families']]
    for fi, f in enumerate(PLAN['families']):
        lid = f['line']['id']; o = f'{WK}/{lid}.mp4'
        if not os.path.exists(o): card(lid, o, CUE[lid], 'whoosh')
        files.append(o)
        for st in [s for s in PLAN['studios'] if s['family'] == f['name']]:
            for ln in st['lines']:
                o = f'{WK}/{ln["id"]}.mp4'
                if not os.path.exists(o) or '--force' in sys.argv:
                    r = studio_clip(st, ln, o); print(ln['id'], r, flush=True)
                files.append(o)
    concat(files, f'{T}/act_A5.mp4'); print('A5', probe(f'{T}/act_A5.mp4'))
# ---- A4 (offsets table from reviewing contact sheets)
def do_A4():
    cfg = json.load(open(WK + '/a4.json'))  # {"segments":[[src,start,end,speed],...], "voice":{id:offset}, "tail": [..]}
    files = []
    for i, (srcf, s, e, sp) in enumerate(cfg['segments']):
        o = f'{WK}/a4_seg{i:02d}.mp4'
        ff('-ss', f'{s}', '-t', f'{e - s}', '-i', f'{REC}/{srcf}' if not srcf.startswith('/') else srcf, '-vf',
           f'setpts=PTS/{sp},fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-an', *ENC[:10], o)
        files.append(o)
    concat(files, f'{WK}/a4_video.mp4'); total = probe(f'{WK}/a4_video.mp4')
    ins = ['-i', f'{WK}/a4_video.mp4']; fc = ''; labs = ''; k = 1
    for lid, off in cfg['voice'].items():
        ins += ['-i', f'{T}/{lid}.wav']; fc += f'[{k}:a]adelay={int(off*1000)}|{int(off*1000)}[a{k}];'; labs += f'[a{k}]'; k += 1
    # cue text on lower left, fades per voice line
    vf = ''
    for lid, off in cfg['voice'].items():
        t = tf('c_' + lid, CUE[lid]); end = off + DUR[lid] + 0.2
        vf += (f"drawtext=fontfile={FONT}:textfile={t}:fontcolor=white:fontsize=40:x=60:y=h-110:box=1:boxcolor=0x{BG}@0.72:boxborderw=16:"
               f"enable='between(t,{off:.2f},{end:.2f})':alpha='min((t-{off:.2f})/0.3\\,1)',")
    fc += f"{labs}amix=inputs={k-1}:normalize=0,apad,atrim=0:{total:.2f},aresample=44100,aformat=channel_layouts=stereo[a];[0:v]{vf.rstrip(',')}[v]"
    ff(*ins, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', *ENC, '-t', f'{total:.2f}', f'{T}/act_A4.mp4'); print('A4', probe(f'{T}/act_A4.mp4'))
def do_final():
    acts = [f'{T}/act_{a}.mp4' for a in ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']]
    concat(acts, f'{WK}/joined.mp4')
    r = subprocess.run(['nice', '-n', '10', 'ffmpeg', '-hide_banner', '-i', f'{WK}/joined.mp4', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-vn', '-f', 'null', '-'], capture_output=True, text=True)
    m = json.loads(re.search(r'\{[^{}]*"input_i"[^{}]*\}', r.stderr, re.S).group(0))
    af = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=44100")
    ff('-i', f'{WK}/joined.mp4', '-c:v', 'copy', '-af', af, '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', f'{DD}/VSL_tight_cut.mp4')
    print('FINAL', probe(f'{DD}/VSL_tight_cut.mp4'))
if __name__ == '__main__':
    for a in sys.argv[1:]:
        if a in ('A1', 'A2', 'A3', 'A6', 'A7'): do_cards(a)
        elif a == 'A5': do_A5()
        elif a == 'A4': do_A4()
        elif a == 'final': do_final()
