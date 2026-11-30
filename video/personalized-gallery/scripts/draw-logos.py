# Draws each sample business a monogram logo (public/biz/logos/<id>.png) from its name and colours.
# Run from video/personalized-gallery: python3 scripts/draw-logos.py
# Needs Pillow and Inter ExtraBold (https://rsms.me/inter/); set LOGO_FONT to the .otf/.ttf path if it is not at the default.
import json,os
from PIL import Image, ImageDraw, ImageFont
B=json.load(open('src/businesses.json')); os.makedirs('public/biz/logos',exist_ok=True)
missing=[i for b in B for i in b['images'] if not os.path.exists(f'public/biz/{i}.jpg')]
print('missing images:',missing)
F=os.environ.get('LOGO_FONT','/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf')
if not os.path.exists(F): raise SystemExit(f'Font not found: {F}. Install Inter or set LOGO_FONT.')
def hexrgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
shapes=['circle','rounded','hex','shield']
for n,b in enumerate(B):
    S=512; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    p,a=hexrgb(b['colors'][0]),hexrgb(b['colors'][1]); sh=shapes[n%4]; m=24
    if sh=='circle': d.ellipse((m,m,S-m,S-m),fill=p); d.ellipse((m+22,m+22,S-m-22,S-m-22),outline=a,width=10)
    elif sh=='rounded': d.rounded_rectangle((m,m,S-m,S-m),radius=110,fill=p); d.rounded_rectangle((m+26,m+26,S-m-26,S-m-26),radius=86,outline=a,width=10)
    elif sh=='hex':
        import math; pts=[(S/2+(S/2-m)*math.cos(math.radians(60*k-90)),S/2+(S/2-m)*math.sin(math.radians(60*k-90))) for k in range(6)]; d.polygon(pts,fill=p)
        pts2=[(S/2+(S/2-m-34)*math.cos(math.radians(60*k-90)),S/2+(S/2-m-34)*math.sin(math.radians(60*k-90))) for k in range(6)]; d.polygon(pts2,outline=a,width=10)
    else:
        d.rounded_rectangle((m,m,S-m,S*0.62),radius=60,fill=p); d.polygon([(m,S*0.5),(S-m,S*0.5),(S/2,S-m)],fill=p); d.line([(S/2,S*0.78),(S/2,S*0.86)],fill=a,width=10)
    words=[w for w in b['name'].replace('&',' ').replace('.',' ').split() if w[0].isalpha()]
    ini=(words[0][0]+(words[1][0] if len(words)>1 else '')).upper()
    font=ImageFont.truetype(F,200 if len(ini)==2 else 240)
    tw=d.textbbox((0,0),ini,font=font); w,h=tw[2]-tw[0],tw[3]-tw[1]
    cy=S*0.46 if sh=='shield' else S/2
    text_fill=(255,255,255) if sum(p)<600 else (20,20,20)
    d.text((S/2-w/2-tw[0],cy-h/2-tw[1]),ini,font=font,fill=text_fill)
    d.ellipse((S/2+w/2+6,cy+h/2-36,S/2+w/2+40,cy+h/2-2),fill=a)
    im.save(f"public/biz/logos/{b['id']}.png")
print(len(B),'logos')
