"""Extract isolated impacts from side-* batches only. Times are phone PTS in ms."""
import numpy as np,json
from pathlib import Path
def line(p,t):
    if len(p)<4 or np.ptp(t)<70 or np.max(np.diff(t))>56:return
    q=p.mean(axis=0)
    u=p[-1]-p[0]
    if np.linalg.norm(u)<16:return
    v=np.linalg.svd(p-q,full_matrices=False)[2][0]
    if v@u<0:v=-v
    s=(p-q)@v
    if np.max(np.linalg.norm((p-q)-s[:,None]*v,axis=1))>1.3 or min(np.diff(s))<=0:return
    speed=np.polyfit(t,s,1)[0]
    if not .045<speed<2.5:return
    rate=speed/(1010+310*speed)
    speed-=rate*(t[-1]-np.mean(t))
    return q+s[-1]*v,v,speed
def windows(folder):
    for file in sorted(folder.glob('*/analysis.json')):
        root=file.parent
        if not root.name.isdigit() or (Path('review/first-ten')/root.name).exists():raise ValueError(root)
        meta=json.loads((root/'clip.json').read_text())
        if any(meta[k] for k in ('exit','dropped','error','interrupted')):continue
        d=json.loads(file.read_text())
        if not d['start'] or d['kind']=='break':continue
        xy=np.array([[v if v else [np.nan,np.nan] for v in f] for f in d['tracks']])
        t=np.array(d['times'])
        for i,p in enumerate(xy.transpose(1,0,2)):
            # Manually checked multi-edge contact windows. Estimate brightness
            # centroid bias from the same cue in the overlap before and after.
            if i==d['q'] and Path('rattle-windows.json').exists():
                info=json.loads(Path('rattle-windows.json').read_text()).get(root.name)
                if info:
                    import hashlib
                    assert hashlib.sha256((root/'table.mkv').read_bytes()).hexdigest()==info['hash']
                    tr=next(w for w in json.loads(Path('pocket-traces.json').read_text()) if w['id']==root.name)
                    z=np.asarray(tr['track']);ix=z[:,0].astype(int)
                    j,k=info['in'],info['out']
                    assert np.all(np.diff(ix)==1) and ix[0]<=j-5 and ix[-1]>=k+6
                    off=np.nanmedian(p[ix]-z[:,1:],axis=0)
                    assert np.linalg.norm(off)<3
                    a=p[j-5:j];b=p[k:k+6]
                    before=line(a,t[j-5:j]);after=line(b,t[k:k+6])
                    if before and after:
                        pos,u,speed=before;end,v,final=after;x=tr['side']
                        points=z[(ix>=j)&(ix<k),1:]+off
                        yield dict(id=root.name,ball=i,frame=j,start=pos.tolist(),u=u.tolist(),speed=speed,
                            gap=pos[1]+(x-pos[0])*u[1]/u[0]-1493,side=x,v=v.tolist(),final=final,
                            dt=t[k+5]-t[j-1],end=end.tolist(),rattle=True,
                            middle=points.round(2).tolist(),ms=(t[j:k]-t[j-1]).tolist())
            decisions=json.loads(Path('side-pots.json').read_text()) if Path('side-pots.json').exists() else {}
            if root.name in decisions and i in d['potted']:
                approval=decisions[root.name]
                if approval['ball']==i and approval['note']:
                    import hashlib
                    assert hashlib.sha256((root/'table.mkv').read_bytes()).hexdigest()==approval['hash']
                    j=approval['frame'];x=approval['side']
                    before=line(p[j-5:j],t[j-5:j])
                    if before and abs(p[j,0]-x)<12 and abs(p[j,1]-1493)<55:
                        pos,u,speed=before
                        gap=pos[1]+(x-pos[0])*u[1]/u[0]-1493
                        yield dict(id=root.name,ball=i,frame=j,start=pos.tolist(),u=u.tolist(),speed=speed,
                            gap=gap,side=x,pot=True,observed=p[j-5:j+1].tolist())
            for x,sign in [(264,1),(996,-1)]:
                dist=sign*(p[:,0]-x)
                minima=np.flatnonzero((dist[1:-1]<dist[:-2])&(dist[1:-1]<=dist[2:])&(dist[1:-1]<16))+1
                for j in minima:
                    if j<d['start']+5 or j+6>=len(p) or abs(p[j,1]-1493)>80:continue
                    a=p[j-5:j];b=p[j+1:j+7]
                    if not np.isfinite(p[j-5:j+7]).all():continue
                    before=line(a,t[j-5:j]);after=line(b,t[j+1:j+7])
                    if not before or not after:continue
                    pos,u,speed=before;end,v,final=after
                    if u[0]*sign>-.1 or v[0]*sign<0:continue
                    gap=pos[1]+(x-pos[0])*u[1]/u[0]-1493
                    if abs(gap)>67:continue
                    other=np.delete(xy[j-5:j+7],i,axis=1)
                    if np.any(np.linalg.norm(other-p[j-5:j+7,None,:],axis=2)<48):continue
                    yield dict(id=root.name,ball=i,frame=int(j),start=pos.tolist(),u=u.tolist(),speed=speed,
                        gap=gap,side=x,v=v.tolist(),final=final,dt=t[j+6]-t[j-1],end=end.tolist(),
                        observed=p[j-5:j+7].tolist())
if __name__=='__main__':
    data=[s for folder in sorted(Path('review').glob('side-*')) for s in windows(folder)]
    for s in data:print(s['id'],s['ball'],s['frame'],s['side'],round(s['gap'],2),np.round(s.get('v',[]),3))
    Path('side-events.json').write_text(json.dumps(data,indent=2))

