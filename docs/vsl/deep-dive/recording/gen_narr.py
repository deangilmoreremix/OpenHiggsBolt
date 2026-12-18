import json, sys, numpy as np, soundfile as sf, os
from kokoro_onnx import Kokoro
K='/tmp/claude-0/-home-user-OpenHiggsBolt/e8e5cea5-01c5-50c7-9d02-6ec84026276f/scratchpad/vsl/k'
out='/tmp/claude-0/-home-user-OpenHiggsBolt/e8e5cea5-01c5-50c7-9d02-6ec84026276f/scratchpad/dd/narr'; os.makedirs(out,exist_ok=True)
k=Kokoro(f'{K}/kokoro-v1.0.onnx',f'{K}/voices-v1.0.bin')
items=[]
for f in sys.argv[1:]:
    d=json.load(open(f))
    for key in d: items+=d[key]
res={}
for it in items:
    p=f"{out}/{it['id']}.wav"
    if not os.path.exists(p):
        s,sr=k.create(it['text'],voice='am_michael',speed=1.0,lang='en-us'); sf.write(p,s,sr)
    info=sf.info(p); res[it['id']]=round(info.duration,2); print(it['id'],res[it['id']],flush=True)
json.dump(res,open(out+'/durations.json','w'),indent=1)
