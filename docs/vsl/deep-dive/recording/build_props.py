#!/usr/bin/env python3
"""Build Remotion props for one highlight segment from a recording, its marks, its cursor track and a narration wav.
usage: build_props.py out.json rec marks_name section narr_id title sub index total [maxspeed]"""
import json, sys, glob, shutil, os, subprocess
W = os.path.dirname(os.path.abspath(__file__)); PUB = '/home/user/OpenHiggsBolt/video/studio-demos/public/vsl'
out, rec, mk, sec, nid, title, sub, idx, tot = sys.argv[1:10]; maxsp = float(sys.argv[10]) if len(sys.argv) > 10 else 2.4
os.makedirs(PUB, exist_ok=True)
vid = max(glob.glob(f'{W}/vid_{rec}/*.webm'), key=os.path.getmtime)
dst = f'{rec}_{os.path.basename(vid)[-12:]}'
if not os.path.exists(f'{PUB}/{dst}'): shutil.copy(vid, f'{PUB}/{dst}')
wav = f'{nid}.wav'; shutil.copy(f'{W}/narr/{nid}.wav', f'{PUB}/{wav}')
marks = json.load(open(f'{W}/marks_{mk}.json')); total = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',vid]))
secs = [(t, l) for t, l in marks if l.split('_')[0].isdigit()]
rng = {}
for i, (t, l) in enumerate(secs): rng[int(l.split('_')[0])] = (t, secs[i+1][0] if i+1 < len(secs) else total)
s, e = rng[int(sec)]
adur = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{W}/narr/{wav}']))
target = adur + 1.0; vdur = e - s
speed = min(max(vdur / target, 1.0), maxsp) if vdur > target else 1.0
dur = max(vdur / speed, target)
tr = json.load(open(f'{W}/track_{mk}.json')) if os.path.exists(f'{W}/track_{mk}.json') else []
ev = [x for x in tr if x['k'] != 'move' and s <= x['t'] <= e]
json.dump(dict(src=f'vsl/{dst}', srcStart=round(s, 2), srcDur=round(vdur, 2), speed=round(speed, 3), durationSec=round(dur, 2), audio=f'vsl/{wav}', audioDelay=0.5,
               events=[dict(k=x['k'], t=x['t'], x=x['x'], y=x['y'], w=x['w'], h=x['h']) for x in ev],
               title=title, sub=sub, index=int(idx), total=int(tot)), open(out, 'w'))
print(out, f'v={vdur:.1f}s speed={speed:.2f} out={dur:.1f}s events={len(ev)}')
