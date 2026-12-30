# Assets for the sharp rebuild. Sources: 2x/3x screenshots and native files captured into cap2/ (not committed).
# Nothing here is resized upward; every picture is shown at or below its own pixel size.
from PIL import Image
import shutil,subprocess
T='/tmp/claude-0/s/875258060125/scratchpad/qa/t-free/'
def frame(src,t,out): subprocess.run(['ffmpeg','-v','error','-y','-ss',str(t),'-i',src,'-frames:v','1',out],check=True)
frame(T+'speech.mp4',0.5,'public/before.png'); frame(T+'captioned.mp4',0.5,'public/after.png')
frame(T+'speech.mp4',1.5,'public/tframe.png'); frame(T+'biz.mp4',1.5,'public/bizvid.png')
def crop(src,box,out): Image.open('cap2/'+src+'.png').convert('RGB').crop(box).save('public/'+out)
for i in range(32): shutil.copy(f'cap2/look{i}.png',f'public/look{i}.png')
crop('modal',(0,0,2880,1800),'modal.png')
crop('formats',(100,840,2020,1736),'formats.png')
crop('cutbefore',(590,180,2300,1180),'cutbefore.png'); crop('cutafter',(590,180,2300,1180),'cutafter.png')
shutil.copy('cap2/canvas0.png','public/person.png')
PAGES=[('yt1',(240,995,1640,1462)),('set5',(880,800,2390,1303)),('set5',(200,560,1760,1080)),('web',(520,350,1580,703)),
 ('yt1',(215,215,1015,482)),('quest',(0,0,720,240)),('t-Leads',(200,850,1310,1220)),('reply',(0,0,720,240)),
 ('t-Leads',(200,380,1400,780)),('t-Analytics',(1380,165,2700,605)),('t-Personal',(200,1390,1400,1790)),('set3',(230,690,1310,1050)),
 ('set2',(240,380,1740,880)),('t-Analytics',(200,400,1400,800)),('ab',(200,170,1400,570)),('vh',(240,400,1440,800))]
for i,(s,b) in enumerate(PAGES): crop(s,b,f'page{i}.png')
