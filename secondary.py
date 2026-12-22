"""Infer contact delay from collisions with stationary balls in older games."""
from impact_study import seg,unit,norm
from fit_drag import rs,np
def impacts(rows):
 for r in rows:
  tracks=r['tracks']['rows']
  for i,b in enumerate(tracks):
   if b['uncertain'] or i==r['target'] or r['input'][i][2]=='cue':continue
   o=np.array(r['input'][i][:2]);p=np.array(b['path'])
   if len(p)<6:continue
   hit=seg(p,o)
   if not hit:continue
   n,s,t,count=hit
   if count<4:continue
   for j,a in enumerate(tracks):
    if i==j or a['uncertain'] or len(a['path'])<7:continue
    q=np.array(a['path']);q=q[(q[:,0]<=t+5)&(q[:,0]>=t-240)]
    if len(q)<4 or norm(q[-1,1:]-o)>115:continue
    v,xy=np.polyfit(q[:,0]-t,q[:,1:],1)
    if norm(v)<.12:continue
    u=unit(v);w=np.array([-u[1],u[0]])
    if np.max(abs((q[:,1:]-xy)@w))>2 or u@n<.22 or abs(n@w)<.25:continue
    d=(o-xy)@w/(n@w)
    if d<30 or d>55:continue
    D=45.8
    if abs((o-xy)@w)>D:continue
    lag=(np.sqrt(D**2-((o-xy)@w)**2)-d*(u@n))/norm(v)
    yield [d,lag,norm(v),u@n,s]
if __name__=='__main__':
 a=np.array(list(impacts(rs)))
 print(len(a),np.percentile(a,[10,25,50,75,90],axis=0).round(2))
 print(a[a[:,2]>.5].round(2)[:18])
