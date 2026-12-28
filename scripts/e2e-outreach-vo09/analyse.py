import re,sys
def load(f):
    t=None;out=[]
    for l in open(f):
        m=re.search(r'pts_time:([\d.]+)',l)
        if m: t=float(m.group(1))
        m=re.search(r'YAVG=([\d.]+)',l)
        if m: out.append((t,float(m.group(1))))
    return out
def win(d,lo,hi):
    v=[y for t,y in d if lo<=t<hi]; return (sum(v)/len(v),max(v),len(v))
for f in ['ann-plain','ann-freeze','ann-cutaway','bo-noname-freeze']:
    d=load(f+'.tbl.txt')
    print(f,'frame-to-frame diff (YAVG mean,max,n): 0.2-2.3s',['%.3f'%x if isinstance(x,float) else x for x in win(d,0.2,2.3)],' 2.6-7.9s',['%.3f'%x if isinstance(x,float) else x for x in win(d,2.6,7.9)])
