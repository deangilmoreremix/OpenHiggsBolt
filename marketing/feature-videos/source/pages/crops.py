import subprocess
def c(name,clip,i,x,y,w,h,s=3):
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'public/pages-{clip}_{i}.png','-vf',f'crop={w}:{h}:{x}:{y},scale=iw*{s}:ih*{s}:flags=lanczos','-frames:v','1',f'public/{name}.png'],check=True)
# gallery thumbnails
n=0
for i,ys,hh in [(3,[81,275,469],110),(0,[373],108),(1,[373],108)]:
    for y in ys:
        for x in [37,221,405,589,773]:
            c(f'th{n}','design-gallery',i,x,y,149,hh,2); n+=1
c('sec_page','sections',3,302,168,406,447)
c('sec_list','sections',0,83,148,190,465)
for n,a in {'w0':(0,178,200,278,84),'w1':(0,182,340,106,74),'w2':(0,305,340,106,74),'w3':(2,182,180,290,44),'w4':(2,182,418,290,44),'w5':(0,176,58,200,38),'w6':(0,178,172,250,28),'w7':(0,262,582,186,30)}.items():
    c(n,'website-review',*a)
c('iv0','interactive-video',0,60,0,830,641,2); c('iv1','interactive-video',2,50,200,780,603,2)
c('iv2','interactive-video',2,60,60,830,641,2); c('iv3','interactive-video',3,55,30,840,649,2)
for n,a in {'v_left':(0,0,0,240,330),'v_player':(282,0,446,348),'v_form':(768,0,192,320),'v_prompt':(190,388,580,128),'v_logos':(250,538,710,82),'v_head':(50,636,860,88),'v_cards':(0,728,960,172)}.items():
    if n=='v_left': c(n,'video-reply',0,0,0,240,330)
    else: c(n,'video-reply',0,*a)
c('l_head','leads-inbox',2,25,258,915,20); c('l_r0','leads-inbox',2,25,276,915,42); c('l_r1','leads-inbox',2,25,315,915,37); c('l_r2','leads-inbox',2,25,352,915,37)
c('l_stats','leads-inbox',2,19,126,922,66); c('l_csv','leads-inbox',2,500,214,440,32)
c('p_draft','publish-link',0,0,45,960,45); c('p_pub','publish-link',3,380,45,570,45)
c('p_link','schedule-privacy',0,30,138,432,15)
c('yt_page','youtube',0,332,100,332,200)
c('pl_banner','personal-links',3,20,151,540,32); c('pl_rows','personal-links',3,20,552,540,74)
c('q_qr','qr-embed',0,44,198,120,120,4); c('q_social','qr-embed',0,45,427,287,152,4)
c('q_embed','schedule-privacy',3,31,478,896,72,2)
c('sp_who','schedule-privacy',1,31,184,330,48); c('sp_live','schedule-privacy',3,31,182,200,48)
for i,(x,y) in enumerate([(19,130),(252,130),(485,130),(718,130),(19,204),(252,204),(485,204),(718,204),(19,278),(252,278),(485,278),(718,278)]):
    c(f'an{i}','analytics',1,x,y,224,66)
c('ab0','ab-test',2,44,246,360,50); c('ab1','ab-test',2,44,320,290,100); c('ab2','ab-test',2,338,188,286,45); c('ab3','ab-test',2,630,188,286,45)
c('ab_orig','youtube',0,30,100,285,95)
for k in range(6):
    y=243+round(k*58.4)
    c(f'vh{k}a','version-history',2,36,y+4,200,44); c(f'vh{k}b','version-history',2,762,y+4,162,44)
c('vh_yes','version-history',3,748,250,176,34)
