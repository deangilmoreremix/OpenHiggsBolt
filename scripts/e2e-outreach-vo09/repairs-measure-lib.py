import subprocess, json, sys, struct
import numpy as np
O='out/'
def probe(f):
    j=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',O+f+'.mp4']))
    v=[s for s in j['streams'] if s['codec_type']=='video'][0]; a=[s for s in j['streams'] if s['codec_type']=='audio']
    return float(j['format']['duration']), f"{v['codec_name']} {v['width']}x{v['height']}", a[0]['codec_name'] if a else None
def px(f,t,crop=None):
    vf=(f'crop={crop},' if crop else '')+'scale=1:1'
    r=subprocess.check_output(['ffmpeg','-v','error','-ss',str(t),'-i',O+f+'.mp4','-frames:v','1','-vf',vf,'-f','rawvideo','-pix_fmt','rgb24','-'])
    return tuple(r[:3])
def tone(f,t0,t1):
    r=subprocess.check_output(['ffmpeg','-v','error','-ss',str(t0),'-t',str(t1-t0),'-i',O+f+'.mp4','-ac','1','-ar','16000','-f','s16le','-'])
    x=np.frombuffer(r,dtype=np.int16).astype(float)
    if len(x)<100 or np.abs(x).max()<200: return None
    sp=np.abs(np.fft.rfft(x*np.hanning(len(x)))); fr=np.fft.rfftfreq(len(x),1/16000)
    return round(float(fr[sp.argmax()]))
names=sys.argv[1:] or sorted(p[:-4] for p in __import__('os').listdir(O) if p.endswith('.mp4'))
for n in names:
    d,v,a=probe(n); print(n, f'{d:.3f}s', v, a)
