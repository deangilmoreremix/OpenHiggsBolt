exec(open('repairs-measure-lib.py').read().split("names=")[0])
import json
m=json.load(open('models.json'))
box=[l for l in m['W-fixed']['model']['layers'] if l.get('camera')=='second'][0]['box']
cx=lambda b:f"{int(1280*b['width']/100*0.5)}:{int(720*b['height']/100*0.5)}:{int(1280*(b['left']+b['width']*0.25)/100)}:{int(720*(b['top']+b['height']*0.25)/100)}"
C=cx(box); print('bubble centre crop',C)
def row(n,ts,crop=None): print(' ',n,{t:px(n,t,crop) for t in ts})
print('X: Ann(clip) / Bob(AI greeting + held still + card) / no-name; full-frame RGB at t (clip=red-ish, recording=blue-ish, still=blue)')
for n in ['X-c1','X-c2','X-c3']: row(n,[1.0,2.0,5.0]); print('   audio dominant Hz 0.2-1.4s:',tone(n,0.2,1.4),' 3.5-5s:',tone(n,3.5,5))
# name card region (bottom-left) brightness difference during/after window
def card(n,t): return px(n,t,'400:100:40:470')
print('name card region (bottom-left strap) RGB, t=0.8 (card window) vs 6.0:')
for n in ['X-c1','X-c2','X-c3']: print(' ',n,card(n,0.8),card(n,6.0))
print('W: bubble centre RGB (presenter=blue 20,80,160 ; cover plate=dark) at t=0.8 (cover window) and t=5')
for n in ['W-fixed','W-prefix','W-card','W-nopic']: print(' ',n,'bubble@0.8',px(n,0.8,C),'bubble@5',px(n,5.0,C),' fullframe@0.8',px(n,0.8),' name card region@0.8',px(n,0.8,'400:100:40:470'))
print('S (3 s recording): Jane clip 3.0 s does NOT fit; Omar 2.0 s fits; Lena none')
for n in ['S-j1','S-o1','S-l1']: row(n,[0.5,1.5,2.7]); print('   audio Hz 0.1-1.4s:',tone(n,0.1,1.4),' 2.2-2.9s:',tone(n,2.2,2.9))
print('R (10 s): Ann published (clip red, 440 Hz) / after removal / after replacement (green, 660 Hz)')
for n in ['R-published','R-removed','R-replaced']: row(n,[1.0,5.0]); print('   audio Hz 0.2-2.2s:',tone(n,0.2,2.2),' 4-5.5s:',tone(n,4,5.5))
