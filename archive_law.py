"""Identify the power curve and drag from the old shots only.
Velocity in px/ms, time in ms. No review-file access."""
import sys
sys.path.insert(0,'../../work/physicsdeps')
from scipy.optimize import least_squares
from fit_drag import rs,paths
import numpy as np,json
from pathlib import Path
L=list(paths(rs))
def finish(rows):
 for r in rows:
  for b in r['tracks']['rows']:
   if b['uncertain'] or not b['end']:continue
   p=np.array(b['path'],float)
   xy=p[:,1:]-b['end']
   d=np.linalg.norm(xy,axis=1)
   idx=np.flatnonzero(d>7)
   if not len(idx):continue
   last=idx[-1];j=last
   if last<10 or d[-4]>6 or d[last]>12:continue
   while j>0 and p[j,0]-p[j-1,0]<130 and d[j-1]>=d[j]-1 and np.max(np.abs(xy[j:last+1]@np.array([-xy[j-1,1],xy[j-1,0]])/max(d[j-1],1)))<3:j-=1
   while j<last and d[j]-d[j+1]<4:j+=1
   if last-j>=10 and d[j]>60:yield p[j:last+1,0],d[j:last+1]
tails=list(finish(rs))
def flatten(dataset):
 return np.concatenate([np.full(len(t),i) for i,(t,d) in enumerate(dataset)]),*map(np.concatenate,zip(*dataset))
i,t,s=flatten([(t,s) for p,t,s,e,l in L])
ii,tt,ss=flatten(tails)
powers=np.array([p for p,t,s,e,l in L])
def center(x,ix):return x-(np.bincount(ix,weights=x)/np.bincount(ix))[ix]
def objective(x,report=False):
 # tabulate the time and distance integrals of 1/a(v), v/a(v).
 offset,gain,curve,cut,*a=x
 v=np.linspace(.0001,3,30001)
 dv=np.interp(v,[0,.05,.15,.3,.5,.75,1,1.3,1.6,2.1,3],a)/1000
 T=np.cumsum(.0001/dv)
 D=np.cumsum(.0001*v/dv)
 U=offset+gain*(powers/260)**curve
 speed=U[i]
 Y=np.interp(speed,v,D)-s
 vel=np.interp(Y,D,v)
 early=center(np.interp(speed,v,T)-np.interp(Y,D,T)-t,i)*vel
 Y=ss+np.interp(cut,v,D)
 late=center(np.interp(Y,D,T)+tt,ii)*np.minimum(.18,np.interp(Y,D,v))
 if report:print('early and tail abs error quantiles',np.percentile(abs(early),[25,50,90]),np.percentile(abs(late),[25,50,90]))
 return np.r_[early,late*1.6,np.diff(a,2)*30]
if __name__=='__main__':
 init=np.array([.184,.928,.988,.010,.003,.052,.15,.28,.43,.58,.7,.84,.96,1.06,1.28])
 fit=least_squares(objective,init,loss='soft_l1',f_scale=3,bounds=([-.1,.5,.6,.001]+[.0001]*11,[.35,1.5,1.4,.03]+[3]*11),max_nfev=70)
 print(len(L),len(tails),fit.x)
 objective(init,True);objective(fit.x,True)
 Path('archive-law.json').write_text(json.dumps(dict(offset=fit.x[0],gain=fit.x[1],curve=fit.x[2],stop=fit.x[3],decel=fit.x[4:].tolist())))
