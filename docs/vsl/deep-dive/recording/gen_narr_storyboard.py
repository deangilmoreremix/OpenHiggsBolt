"""Kokoro am_michael voiceover for narration-storyboard.json (DD_WORK = work dir, KOKORO_DIR = folder with kokoro-v1.0.onnx and voices-v1.0.bin)."""
import json, os, soundfile as sf
from kokoro_onnx import Kokoro
W=os.environ.get('DD_WORK','.'); K=os.environ.get('KOKORO_DIR','.'); out=W+'/narr'; os.makedirs(out,exist_ok=True)
k=Kokoro(f'{K}/kokoro-v1.0.onnx',f'{K}/voices-v1.0.bin')
d=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','narration-storyboard.json')))
res={}
for it in d['sections']:
    p=f"{out}/{it['id']}.wav"
    s,sr=k.create(it['text'],voice='am_michael',speed=1.0,lang='en-us'); sf.write(p,s,sr)
    res[it['id']]=round(sf.info(p).duration,2); print(it['id'],res[it['id']],flush=True)
json.dump(res,open(out+'/durations.json','w'),indent=1); print('total',round(sum(res.values()),1))
