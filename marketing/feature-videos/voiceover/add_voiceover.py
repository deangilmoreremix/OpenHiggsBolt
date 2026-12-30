"""Adds the free Kokoro am_michael voice (the VSL voice) to feature videos.
Usage: python add_voiceover.py <dir with kokoro-v1.0.onnx and voices-v1.0.bin> <silent videos dir> <out dir> [name ...]
Always run on videos that have no voice yet. Longer narration holds the last frame."""
import json, pathlib, subprocess, sys, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro
models, src, out = map(pathlib.Path, sys.argv[1:4])
lines = json.load(open(pathlib.Path(__file__).with_name('narration.json')))
tts = Kokoro(str(models / 'kokoro-v1.0.onnx'), str(models / 'voices-v1.0.bin'))
def dur(p):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)]))
for name in sys.argv[4:] or lines:
    video = src / f'{name}.mp4'
    with tempfile.TemporaryDirectory() as t:
        wav = f'{t}/v.wav'
        samples, rate = tts.create(lines[name], voice='am_michael', speed=1.05, lang='en-us')
        sf.write(wav, samples, rate)
        base = dur(video)
        total = max(base, dur(wav) + 1.0)
        graph = (f'[0:v]tpad=stop_mode=clone:stop_duration={total - base:.3f}[v];'
                 '[1:a]loudnorm=I=-16:TP=-1.5,aresample=48000,adelay=400:all=1,apad,asplit[vo][key];'
                 '[0:a]aresample=48000,volume=0.6,apad[fx];'
                 '[fx][key]sidechaincompress=threshold=0.02:ratio=6:release=300[duck];'
                 f'[duck][vo]amix=inputs=2:normalize=0,alimiter=limit=0.95,atrim=0:{total:.3f}[a]')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-i', wav, '-filter_complex', graph,
                        '-map', '[v]', '-map', '[a]', '-t', f'{total:.3f}', '-c:v', 'libx264', '-preset', 'medium',
                        '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ac', '2',
                        '-movflags', '+faststart', str(out / f'{name}.mp4')], check=True)
    print(name, round(base, 1), '->', round(total, 1), flush=True)
