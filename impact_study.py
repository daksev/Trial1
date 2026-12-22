import numpy as np, math,json
from fit_drag import rs
from pathlib import Path
norm=np.linalg.norm
def unit(d):return d/norm(d)
def rot(d):return np.array([-d[1],d[0]])
def angle(d):return math.degrees(math.atan2(d[1],d[0]))
def seg(p,o,skip=0):
 p=p[p[:,0]>skip] if skip else p
 d=norm(p[:,1:]-o,axis=1)
 ix=np.flatnonzero(d>5)
 if len(ix)<3:return None
 a=ix[0]
 j=a+1
 while j<len(p) and p[j,0]-p[a,0]<500 and abs(np.cross(np.r_[unit(p[j,1:]-o),0],np.r_[p[j-1,1:]-o,0])[2])<4 and d[j]>d[j-1] and np.dot(p[j,1:]-o,p[j-1,1:]-o)>0:j+=1
 if j-a<3 or d[j-1]-d[a]<25:return None
 p=p[a:j];t=p[:,0]-p[0,0]
 V=unit((t-t.mean())@p[:,1:])
 Y=(p[:,1:]-o)@V
 speed=np.polyfit(t,Y,1)[0]
 speed=speed+speed/(951+452*speed)*t.mean()
 return V,speed+Y[0]/(951+452*speed),p[0,0]-Y[0]/speed,j-a
def info(r):
 q=next(i for i,b in enumerate(r['input']) if b[2]=='cue')
 obj=r['target']
 shot=r['shot'];s=np.array(r['input'][q][:2]);x=np.array(r['input'][obj][:2]);m=shot.get('marker')
 if not m:return
 m=np.array(m)
 if abs(norm(m-x)-46)>3:return
 tracks=r['tracks']['rows']
 a,b=(np.array(tracks[i]['path']) for i in [q,obj])
 ob=seg(b,x)
 if ob is None:return
 n=unit(x-m);u=unit(m-s);w=rot(n)
 co=ob[0]
 T=ob[2]
 lead=a[(a[:,0]<T-3)&(norm(a[:,1:]-s,axis=1)>4)]
 if len(lead)<2:return
 i=lead[-1]
 v0=.184+.928*(shot['pull']/260)**.988
 v=2*(951*v0+226*v0**2-norm(s-m))/(951+np.sqrt(max(0,(951+452*v0)**2-904*norm(s-m))))
 if v<=0:return
 cue=seg(a,m,T-5)
 if not cue:return
 Q=cue[0]*cue[1]/v;O=ob[0]*ob[1]/v
 return np.array([shot['pull'],v,u@n,u@w,O@n/(u@n),O@w,Q@n,Q@w/(u@w or 1),Q@co,np.linalg.det([co,n]),norm(m-x),angle(co),angle(cue[0]),ob[3],cue[3]])
if __name__=='__main__':
 for r in json.load(open('review/first-ten/verified.json')):
  x=info(r);print(None if x is None else x.round(4))
 a=np.array([i for i in map(info,rs) if i is not None])
 print(len(a))
 for f in [a[(a[:,2]>.5)&(a[:,2]<.98)&(abs(a[:,9])<.06)],a[(a[:,2]<.5)&(abs(a[:,9])<.06)]]:
  if len(f):print(len(f),np.percentile(f,[20,50,80],axis=0).round(4))
