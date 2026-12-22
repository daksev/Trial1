import numpy as np,json
import subprocess
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
rs=json.loads(subprocess.check_output(['node','-e', '''process.stdout.write(JSON.stringify(require('./calibrate').recordings(true).filter(x=>x.tracks&&x.key!='break').slice(0,224)))''']))
def paths(rows):
 for r in rows:
  q=next(i for i,b in enumerate(r['input']) if b[2]=='cue')
  d=r['shot'];xy=np.array(r['input'][q][:2])
  track=r['tracks']['rows'][q]
  if track['uncertain']:continue
  p=np.array(track['path'],float)
  p[:,1:]-=xy
  if 'marker' not in d:continue
  aim=np.array(d['marker'])-xy
  l=np.linalg.norm(aim)
  t=p[:,0]
  s=p[:,1:]@aim/l
  err=p[:,1:]@np.array([-aim[1],aim[0]])/l
  idx=np.flatnonzero(s>5)
  if not len(idx):continue
  k=idx[0]
  j=k
  while j<len(t) and s[j]<l-4 and abs(err[j])<7 and (j==k or s[j]>s[j-1]):j+=1
  if j-k>=5:
   yield d['pull'],t[k:j]-t[k],s[k:j],err[k:j],l

def tails(rows):
 for r in rows:
  for b in r['tracks']['rows']:
   if b['uncertain'] or not b['end']:continue
   p=np.array(b['path'],float)
   xy=p[:,1:]-b['end']
   d=np.linalg.norm(xy,axis=1)
   idx=np.flatnonzero(d>5)
   if not len(idx):continue
   last=idx[-1]
   if last<8:continue
   j=last
   while j>0 and p[j,0]-p[j-1,0]<130 and d[j-1]>d[j]-.8 and np.max(np.abs(xy[j:last+1]@np.array([-xy[j-1,1],xy[j-1,0]])/max(d[j-1],1)))<3:j-=1
   if last-j<8:continue
   for k in range(j,last-6,3):
    a=p[k:k+7,0]; t=a-a.mean()
    yield np.mean(d[k:k+7]),-np.polyfit(t,d[k:k+7],1)[0]

def dataset(rows):
 a=np.array(list(tails(rows)))
 a=a[(a[:,1]>.015)&(a[:,1]<.65)]
 p,t,s,e,_=zip(*paths(rows))
 i=np.concatenate([np.full(len(b),n) for n,b in enumerate(t)])
 return np.array(p),np.concatenate(t),np.concatenate(s),i,a
def loss(data,params,detail=False):
 p,t,s,i,a=data
 A,B,stop,offset,gain,curve=params
 d,v=a.T
 residual=A*(v-stop)+.5*B*(v*v-stop*stop)-d
 launch=offset+gain*(p/260)**curve
 speed=launch[i]
 w=np.sqrt(np.maximum(.001,(A+B*speed)**2-2*B*s))
 u=np.maximum(.02,speed-2*s/(A+B*speed+w))
 times=A*np.log(speed/u)+B*(speed-u)-t
 centered=times-(np.bincount(i,weights=times)/np.bincount(i))[i]
 err=np.bincount(i,weights=abs(centered)*u)/np.bincount(i)
 if detail:print('flight MAE',np.percentile(err,[25,50,75,90]),'tail median',np.median(abs(residual)),'length',len(p),len(a))
 return np.mean(np.minimum(abs(residual),20))*.45+np.mean(np.minimum(err,25))
if __name__=='__main__':
 data=dataset(rs[:168])
 best=np.array([950.,590,.009,.14,.95,1])
 scale=[40,75,.002,.025,.025,.06]
 rnd=np.random.default_rng(45)
 score=loss(data,best)
 for n in range(5000):
  c=best+rnd.normal(size=6)*scale*max(.015,1-n/5000)
  if c[1]<=0 or c[2]<0 or c[5]<.5:continue
  cost=loss(data,c)
  if cost<score:score=cost;best=c
 print(best,score)
 loss(data,best,True)
 json.dump(best.tolist(),open('roll-law.json','w'))
