from PIL import Image
import shutil,subprocess,os
M='/home/user/OpenHiggsBolt/marketing/december-chapters/media'
def up(im,k): return im.resize((im.width*k,im.height*k),Image.LANCZOS)
r=Image.open('look/restyle.png').convert('RGB'); n=0
for y,h in ((306,46),(405,46),(504,41)):
  for x in (498,606,715,824):
    up(r.crop((x,y,x+86,y+h)),4).save(f'public/look{n}.png'); n+=1
for s,d in (('r0','before'),('r1','after')):
  up(Image.open(f'look/{s}.png').convert('RGB').crop((30,95,462,337)),3).save(f'public/{d}.png')
up(Image.open('look/t.png').convert('RGB').crop((30,94,462,337)),3).save('public/tframe.png')
up(Image.open('look/f.png').convert('RGB'),2).save('public/formats.png')
up(Image.open('look/b.png').convert('RGB').crop((322,22,940,508)),2).save('public/bizvid.png')
c=Image.open('look/c0.png').convert('RGB'); up(c,2).save('public/cutbefore.png')
p=Image.open('look/c1.png').convert('RGBA').crop((225,85,404,321)); p=up(p,4)
px=p.load()
for y in range(p.height):
  for x in range(p.width):
    R,G,B,A=px[x,y]
    navy = abs(R-15)<16 and abs(G-24)<16 and abs(B-43)<18
    cyan = G>110 and B>130 and R<G-45
    if navy or cyan: px[x,y]=(0,0,0,0)
p.save('public/person.png')
for n in ('dana','marco','priya'): shutil.copy(f'{M}/thumb-{n}.webp',f'public/{n}.webp')
l=Image.open(f'{M}/thumb-layouts.webp').convert('RGB'); w,h=l.size
l.crop((w//2+4,0,w,h//2-3)).save('public/lay1.png'); l.crop((0,h//2+3,w//2-4,h)).save('public/lay2.png'); l.crop((w//2+4,h//2+3,w,h)).save('public/lay3.png')
pages='design-gallery text-and-colours sections website-review youtube interactive-video lead-form video-reply leads-inbox publish-link personal-links qr-embed schedule-privacy analytics ab-test version-history'.split()
for i,n in enumerate(pages):
  subprocess.run(['ffmpeg','-v','error','-y','-ss','4','-i',f'{M}/pages-{n}.mp4','-frames:v','1','-vf','scale=960:-1',f'public/page{i}.jpg'],check=True)
shutil.copy('/home/user/OpenHiggsBolt/public/icon-512.png','public/logo.png')
S='/root/.claude/plugins/synced/4524cafa-7aa3-4f61-9feb-d5669726d085_83d3a5f1-5e71-4053-994b-0fac22621c2b/74655670-1540-4e3d-8509-c2f446898c2c/assets/audio/sfx/'
for f in 'transition/whoosh-big transition/whoosh-fast transition/transition-snap light/sparkle ui/switch-click-quick ui/pop ui/ui-select-click text/keyboard text/marker-pen-line text/typewriter-hit-single impact/bass-hit-short'.split():
  shutil.copy(S+f+'.mp3','public/'+f.split('/')[1]+'.mp3')
