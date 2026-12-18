#!/usr/bin/env python3
"""Cut each recorded section, time it to its narration, add a label, and mix the voice."""
import json, os, subprocess, sys, glob
W = os.environ.get('DD_WORK', '/tmp/claude-0/-home-user-OpenHiggsBolt/e8e5cea5-01c5-50c7-9d02-6ec84026276f/scratchpad/dd')
LABEL_Y = os.environ.get('DD_LABEL_Y', '86')
OUT_W, OUT_H = (int(x) for x in os.environ.get('DD_SIZE', '1920x1080').split('x'))
FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
DUR = json.load(open(f'{W}/narr/durations.json'))
PAD = 0.5   # seconds of lead before the voice, and tail after
MAXSPEED = 2.4

def rec_path(name):
    return sorted(glob.glob(f'{W}/vid_{name}/*.webm'))[0]

def section_ranges(name, end_label=None):
    marks = json.load(open(f'{W}/marks_{name}.json'))
    total = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', rec_path(name)]).decode())
    secs = [(t, l) for t, l in marks if l.split('_')[0].isdigit()]
    out = {}
    for i, (t, l) in enumerate(secs):
        k = int(l.split('_')[0])
        end = secs[i + 1][0] if i + 1 < len(secs) else total
        if end_label:
            e = [t2 for t2, l2 in marks if l2 == end_label]
            if e and i + 1 == len(secs): end = e[0]
        out[k] = (t, end)
    return out

def esc(s): return s.replace("'", '’').replace(':', '\\:')

def build(out_path, plan, end_labels):
    """plan: list of (rec_name, section_no, narr_id, label)"""
    ranges = {n: section_ranges(n, end_labels.get(n)) for n in {p[0] for p in plan}}
    segdir = f'{W}/seg_{os.path.basename(out_path)}'; os.makedirs(segdir, exist_ok=True)
    files = []
    for idx, (rec, sec, nid, label) in enumerate(plan):
        s, e = ranges[rec][sec]; vdur = e - s; adur = DUR[nid]
        target = adur + 2 * PAD
        if vdur > target:
            speed = min(vdur / target, MAXSPEED); outdur = max(vdur / speed, target)
        else:
            speed = 1.0; outdur = target
        vf = (f"setpts=(PTS-STARTPTS)/{speed:.4f},tpad=stop_mode=clone:stop_duration={max(0, outdur):.2f},"
              f"scale={OUT_W}:{OUT_H}:flags=lanczos,fps=30,"
              f"drawtext=fontfile={FONT}:text='{esc(label)}':fontsize=26:fontcolor=white:x=48:y={LABEL_Y}:box=1:boxcolor=0x07090c@0.82:boxborderw=12,format=yuv420p")
        out = f'{segdir}/{idx:02d}.mp4'
        cmd = ['ffmpeg', '-y', '-v', 'error', '-ss', f'{s:.2f}', '-t', f'{vdur:.2f}', '-i', rec_path(rec), '-i', f'{W}/narr/{nid}.wav',
               '-filter_complex', f"[0:v]{vf}[v];[1:a]aresample=44100,adelay={int(PAD*1000)}|{int(PAD*1000)},apad=whole_dur={outdur:.2f}[a]",
               '-map', '[v]', '-map', '[a]', '-t', f'{outdur:.2f}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '160k', out]
        subprocess.run(cmd, check=True); files.append(out)
        print(idx, rec, sec, nid, f'v={vdur:.1f}s a={adur:.1f}s speed={speed:.2f} out={outdur:.1f}s', flush=True)
    lst = f'{segdir}/list.txt'
    open(lst, 'w').write(''.join(f"file '{f}'\n" for f in files))
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out_path], check=True)
    d = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out_path]).decode())
    print('DONE', out_path, round(d, 1), 's')

if __name__ == '__main__':
    which = sys.argv[1]
    if which == 'image':
        plan = [('image', 1, 'image_1_open', 'IMAGE STUDIO'), ('image', 2, 'image_2_generate', 'IMAGE STUDIO · PROMPT AND GENERATE'),
                ('image', 3, 'image_3_gallery', 'IMAGE STUDIO · GALLERY TOOLS'), ('image', 4, 'image_4_models', 'IMAGE STUDIO · MODEL PICKER'),
                ('image', 5, 'image_5_flux', 'IMAGE STUDIO · MODEL SETTINGS'), ('image', 6, 'image_6_aspect', 'IMAGE STUDIO · ASPECT RATIO'),
                ('image', 7, 'image_7_resolution', 'IMAGE STUDIO · RESOLUTION'), ('image', 8, 'image_8_batch', 'IMAGE STUDIO · BATCH'),
                ('image', 9, 'image_9_i2i', 'IMAGE STUDIO · IMAGE TO IMAGE'), ('image', 10, 'image_10_library', 'IMAGE STUDIO · LIBRARY'),
                ('image_b', 11, 'image_11_effects', 'IMAGE STUDIO · EFFECTS'), ('image_b', 12, 'image_12_faceswap', 'IMAGE STUDIO · FACE SWAP'),
                ('image', 13, 'image_13_draw', 'IMAGE STUDIO · DRAW TO EDIT')]
        build(f'{W}/deepdive_image.mp4', plan, {'image': 'image_end'})
    elif which == 'storyboard':
        labels = [('storyboard_1_open', 'STORYBOARD STUDIO'), ('storyboard_2_brief', 'STORYBOARD · THE BRIEF'), ('storyboard_3_plan', 'STORYBOARD · GENERATE STORYBOARD'),
                  ('storyboard_4_cards', 'STORYBOARD · EDIT EVERY FRAME'), ('storyboard_5_images', 'STORYBOARD · DRAW THE FRAMES'), ('storyboard_6_toolbar', 'STORYBOARD · MODEL, RATIO, LAYOUT'),
                  ('storyboard_7_timeline', 'STORYBOARD · TIMING'), ('storyboard_8_export', 'STORYBOARD · TOOLS AND EXPORT'), ('storyboard_9_save', 'STORYBOARD · SAVE AND LOAD'),
                  ('storyboard_10_handoff', 'STORYBOARD · HAND OFF')]
        plan = [('storyboard', i + 1, nid, label) for i, (nid, label) in enumerate(labels)]
        build(f'{W}/deepdive_storyboard.mp4', plan, {'storyboard': 'end'})
    elif which == 'video':
        plan = [('video', 1, 'video_1_open', 'VIDEO STUDIO'), ('video', 2, 'video_2_generate', 'VIDEO STUDIO · PROMPT AND GENERATE'),
                ('video', 3, 'video_3_models', 'VIDEO STUDIO · MODEL PICKER'), ('video', 4, 'video_4_modes', 'VIDEO STUDIO · VIDEO MODES'),
                ('video', 5, 'video_5_animate', 'VIDEO STUDIO · ANIMATE IMAGE'), ('video', 6, 'video_6_keyframes', 'VIDEO STUDIO · START AND END FRAMES'),
                ('video', 7, 'video_7_references', 'VIDEO STUDIO · REFERENCES'), ('video', 8, 'video_8_menus', 'VIDEO STUDIO · LENGTH AND RESOLUTION'),
                ('video', 9, 'video_9_tools', 'VIDEO STUDIO · VIDEO TOOLS'), ('video', 10, 'video_10_wan', 'VIDEO STUDIO · EDIT AND EXTEND VIDEO'),
                ('video', 11, 'video_11_kling', 'VIDEO STUDIO · TRANSFER MOTION'), ('video', 12, 'video_12_gallery', 'VIDEO STUDIO · GALLERY')]
        build(f'{W}/deepdive_video.mp4', plan, {'video': 'video_end'})
    elif which == 'audio':
        plan = [('audio', 1, 'audio_1_open', 'AUDIO STUDIO'), ('audio', 2, 'audio_2_fields', 'AUDIO STUDIO · SUNO CREATE MUSIC'),
                ('audio', 3, 'audio_3_player', 'AUDIO STUDIO · GENERATE AND PLAYER'), ('audio', 4, 'audio_4_models', 'AUDIO STUDIO · MODEL LIST'),
                ('audio', 5, 'audio_5_remix', 'AUDIO STUDIO · REMIX'), ('audio', 6, 'audio_6_extend', 'AUDIO STUDIO · EXTEND'),
                ('audio', 7, 'audio_7_mashup', 'AUDIO STUDIO · MASHUP'), ('audio', 8, 'audio_8_sounds', 'AUDIO STUDIO · SOUND EFFECTS'),
                ('audio', 9, 'audio_9_speech', 'AUDIO STUDIO · VOICE AND SPEECH'), ('audio', 10, 'audio_10_other', 'AUDIO STUDIO · MORE MODELS')]
        build(f'{W}/deepdive_audio.mp4', plan, {'audio': 'audio_end'})
