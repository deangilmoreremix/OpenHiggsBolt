#!/usr/bin/env python3
"""usage: render_studio.py <studio> [maxspeed] [--only 2,5]  -> dd/lively/<studio>.mp4
Each narration section becomes a Remotion 'vsl-segment' (zoom/highlight/lower-third), then all are concatenated."""
import json, os, subprocess, sys, glob, shutil
W = os.path.dirname(os.path.abspath(__file__)); REPO = '/home/user/OpenHiggsBolt'; RM = f'{REPO}/video/studio-demos'; PUB = f'{RM}/public/vsl'
ORDER = ['image','video','audio','clipping','vibe-motion','motion-control','lipsync','cinema','marketing','recast','vfx-studio','ai-influencer','layers','edit','storyboard','zackd','thumbnail-studio','photo-studio','brand-studio','design-agent','workflows','agents','skills','motion-director','go-ai-viral','muapi-studio','apps','videopages','social','caption','outreach','media','smartwarmupai']
OLD = {  # studio -> [(rec, section, narr id, label)]
 'image': [('image',1,'image_1_open','IMAGE STUDIO'),('image',2,'image_2_generate','IMAGE STUDIO · PROMPT AND GENERATE'),('image',3,'image_3_gallery','IMAGE STUDIO · GALLERY TOOLS'),('image',4,'image_4_models','IMAGE STUDIO · MODEL PICKER'),('image',5,'image_5_flux','IMAGE STUDIO · MODEL SETTINGS'),('image',6,'image_6_aspect','IMAGE STUDIO · ASPECT RATIO'),('image',7,'image_7_resolution','IMAGE STUDIO · RESOLUTION'),('image',8,'image_8_batch','IMAGE STUDIO · BATCH'),('image',9,'image_9_i2i','IMAGE STUDIO · IMAGE TO IMAGE'),('image',10,'image_10_library','IMAGE STUDIO · LIBRARY'),('image_b',11,'image_11_effects','IMAGE STUDIO · EFFECTS'),('image_b',12,'image_12_faceswap','IMAGE STUDIO · FACE SWAP'),('image',13,'image_13_draw','IMAGE STUDIO · DRAW TO EDIT')],
 'video': [('video',1,'video_1_open','VIDEO STUDIO'),('video',2,'video_2_generate','VIDEO STUDIO · PROMPT AND GENERATE'),('video',3,'video_3_models','VIDEO STUDIO · MODEL PICKER'),('video',4,'video_4_modes','VIDEO STUDIO · VIDEO MODES'),('video',5,'video_5_animate','VIDEO STUDIO · ANIMATE IMAGE'),('video',6,'video_6_keyframes','VIDEO STUDIO · START AND END FRAMES'),('video',7,'video_7_references','VIDEO STUDIO · REFERENCES'),('video',8,'video_8_menus','VIDEO STUDIO · LENGTH AND RESOLUTION'),('video',9,'video_9_tools','VIDEO STUDIO · VIDEO TOOLS'),('video',10,'video_10_wan','VIDEO STUDIO · EDIT AND EXTEND VIDEO'),('video',11,'video_11_kling','VIDEO STUDIO · TRANSFER MOTION'),('video',12,'video_12_gallery','VIDEO STUDIO · GALLERY')],
 'audio': [('audio',1,'audio_1_open','AUDIO STUDIO'),('audio',2,'audio_2_fields','AUDIO STUDIO · SUNO CREATE MUSIC'),('audio',3,'audio_3_player','AUDIO STUDIO · GENERATE AND PLAYER'),('audio',4,'audio_4_models','AUDIO STUDIO · MODEL LIST'),('audio',5,'audio_5_remix','AUDIO STUDIO · REMIX'),('audio',6,'audio_6_extend','AUDIO STUDIO · EXTEND'),('audio',7,'audio_7_mashup','AUDIO STUDIO · MASHUP'),('audio',8,'audio_8_sounds','AUDIO STUDIO · SOUND EFFECTS'),('audio',9,'audio_9_speech','AUDIO STUDIO · VOICE AND SPEECH'),('audio',10,'audio_10_other','AUDIO STUDIO · MORE MODELS')],
}
studio = sys.argv[1]; maxsp = float(sys.argv[2]) if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else 3.0
only = set(map(int, sys.argv[sys.argv.index('--only') + 1].split(','))) if '--only' in sys.argv else None
if studio in OLD: plan = OLD[studio]
else:
    d = json.load(open(f"{REPO}/docs/vsl/deep-dive/narration-{studio}.json"))
    plan = [(s.get('rec', studio), s['n'], s['id'], s['label']) for s in d['sections']]
# The five studios added on 2026-12-29 were recorded in standalone harnesses, so their videos hide the "STUDIO n / 33" counter pill (index 0).
NEW_STUDIOS = ['microdrama','smartchat','smartreports','personalization','smartsales']
idx = 0 if studio in NEW_STUDIOS else ORDER.index(studio) + 1
os.makedirs(PUB, exist_ok=True); os.makedirs(f'{W}/lively/{studio}', exist_ok=True)
probe = lambda f: float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]).decode())
def newest(rec): return max(glob.glob(f'{W}/vid_{rec}/*.webm'), key=os.path.getmtime)
def title_case(s): return s.title().replace("Ai ", "AI ").replace("Id", "ID")
files = []
for i, (rec, sec, nid, label) in enumerate(plan):
    out = f'{W}/lively/{studio}/{i:02d}.mp4'; files.append(out)
    if only and sec not in only and os.path.exists(out): continue
    vid = newest(rec); dst = f'{rec}_{os.path.basename(vid)[-12:]}'
    if not os.path.exists(f'{PUB}/{dst}'): shutil.copy(vid, f'{PUB}/{dst}')
    wav = f'{nid}.wav'; shutil.copy(f'{W}/narr/{wav}', f'{PUB}/{wav}')
    marks = json.load(open(f'{W}/marks_{rec}.json')); total = probe(vid)
    secs = [(t, l) for t, l in marks if l.split('_')[0].isdigit()]
    ends = [t for t, l in marks if l.endswith('_end')]
    rng = {}
    for k, (t, l) in enumerate(secs):
        rng[int(l.split('_')[0])] = (t, secs[k+1][0] if k+1 < len(secs) else (ends[-1] if ends and ends[-1] > t else total))
    if sec not in rng: print('MISSING section', rec, sec); sys.exit(1)
    s, e = rng[sec]; vdur = max(e - s, 1.0); adur = probe(f'{W}/narr/{wav}'); target = adur + 1.0
    speed = min(vdur / target, maxsp) if vdur > target else 1.0
    dur = max(vdur / speed, target)
    trp = f'{W}/track_{rec}.json'; tr = json.load(open(trp)) if os.path.exists(trp) else []
    ev = [x for x in tr if x['k'] != 'move' and s <= x['t'] <= e]
    parts = label.split(' · '); title = title_case(parts[0]) if parts[0] != parts[0].lower() else parts[0]
    props = dict(src=f'vsl/{dst}', srcStart=round(s, 2), srcDur=round(vdur, 2), speed=round(speed, 3), durationSec=round(dur, 2), audio=f'vsl/{wav}', audioDelay=0.5,
                 events=[dict(k=x['k'], t=x['t'], x=x['x'], y=x['y'], w=x['w'], h=x['h']) for x in ev], title=parts[0], sub=title_case(parts[1]) if len(parts) > 1 else '', index=idx, total=33)
    pj = f'{W}/lively/{studio}/{i:02d}.json'; json.dump(props, open(pj, 'w'))
    print(f'[{studio}] {i} sec{sec} v={vdur:.1f} a={adur:.1f} speed={speed:.2f} out={dur:.1f} ev={len(ev)}', flush=True)
    r = subprocess.run(['npx','remotion','render','src/vsl/index.tsx','vsl-segment',out,f'--props={pj}','--log=error'], cwd=RM)
    if r.returncode: print('RENDER FAIL', studio, sec); sys.exit(2)
lst = f'{W}/lively/{studio}/list.txt'; open(lst, 'w').write(''.join(f"file '{f}'\n" for f in files))
final = f'{W}/lively/{studio}.mp4'
subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',lst,'-c','copy',final], check=True)
print('DONE', final, round(probe(final), 1), 's')
