"""Offline observation only. No simulator input or training writes."""
from vision import cv,np,math,detect,refine_centers,POCKETS,ROOT
from capture_shot import save,BASE
from tracks import signature
import json,csv,sys,hashlib
from pathlib import Path

def assign(cost):
    # Shortest augmenting path assignment; one private missing column per track.
    n,m=cost.shape
    u=np.zeros(n+1);v=np.zeros(m+1)
    p=np.zeros(m+1,int);way=p.copy()
    for i in range(1,n+1):
        p[0]=i;j=0
        used=np.zeros(m+1,bool);dist=np.full(m+1,np.inf)
        while True:
            used[j]=True
            a=p[j];free=np.flatnonzero(~used)
            c=cost[a-1,free-1]-u[a]-v[free]
            changed=c<dist[free];idx=free[changed]
            dist[idx]=c[changed];way[idx]=j
            j=free[np.argmin(dist[free])];delta=dist[j]
            u[p[used]]+=delta;v[used]-=delta;dist[~used]-=delta
            if not p[j]:break
        while j:
            prev=way[j];p[j]=p[prev];j=prev
    out=np.zeros(n,int)
    for j in np.flatnonzero(p[1:])+1:out[p[j]-1]=j-1
    return out

def describe(im,balls):
    result=[]
    for b in balls:
        h=signature(im,b)
        result.append([*b[:4],None if h is None else [round(h.real,3),round(h.imag,3)]])
    return result

def match(orig,frames,times):
    n=len(orig);tracks=[[(times[0],*b[:2])] for b in orig]
    output=[];conflicts=[]
    for frame,(t,balls) in enumerate(zip(times,frames)):
        m=len(balls);cost=np.full((n,m+n),1e5)
        for i,path in enumerate(tracks):
            last,x,y=path[-1];dt=abs(t-last)
            x1,y1=x,y
            if len(path)>1:
                t0,x0,y0=path[-2]
                f=min(1.7,dt/max(1,abs(last-t0)))
                x1+=f*(x-x0);y1+=f*(y-y0)
            for j,(a,b,kind,white,hue) in enumerate(balls):
                d=math.hypot(a-x,b-y)
                if d>min(320,dt*(4.4 if kind=='cue' else 3.5)+14):continue
                if (kind=='cue')!=(orig[i][2]=='cue'):continue
                ref=orig[i][4]
                color=math.dist(hue,ref) if hue and ref else 0
                if color>.94 and d>10:continue
                cost[i,j]=min(d+21,math.hypot(a-x1,b-y1))+min(1,color)*55+min(d,15)*(kind!=orig[i][2])
            cost[i,m+i]=max(70,min(240,dt*(4.8 if orig[i][2]=='cue' else 3)+28))
        selected=assign(cost)
        row=[]
        for i,j in enumerate(selected):
            if j>=m:row.append(None);continue
            if cost[i,j]>20 and np.any(np.delete(cost[i,:m],j)<cost[i,j]+8):conflicts.append([frame,i])
            a,b=balls[j][:2]
            if tracks[i][-1][0]!=t:tracks[i].append((t,a,b))
            row.append([a,b])
        output.append(row)
    return output,conflicts

def decode(path,force=False):
    cache=path/'detections.json'
    source=hashlib.sha256((path/'table.mkv').read_bytes()).hexdigest()
    stamp=path/'decoded.sha256'
    if cache.exists() and not force and stamp.exists() and stamp.read_text()==source:return json.loads(cache.read_text())
    cap=cv.VideoCapture(str(path/'table.mkv'))
    if not cap.isOpened():raise RuntimeError('No decodable video')
    im=np.zeros((2780,1264,3),np.uint8)
    previews=path/'frames';previews.mkdir(exist_ok=True)
    data=[]
    while True:
        ok,raw=cap.read()
        if not ok:break
        im[670:2320,190:1070]=cv.cvtColor(raw,cv.COLOR_BGR2RGB)
        points=refine_centers(im,detect(im))
        cv.imwrite(str(previews/f'{len(data):04d}.jpg'),raw,[cv.IMWRITE_JPEG_QUALITY,94])
        data.append(describe(im,points))
    cap.release()
    save(cache,data)
    stamp.write_text(source)
    return data

def analyse(path,force=False):
    a=json.loads((path/'attempt.json').read_text())
    meta=json.loads((path/'clip.json').read_text())
    data=decode(path,force)
    pts=[[int(x) for x in row] for row in list(csv.reader((path/'frames.csv').open()))[1:]]
    if not len(data)==len(pts)==meta['frames'] or len(pts)<3:raise ValueError('Frame count mismatch or truncated shot')
    times=[round((row[2]-pts[0][2])/1000,3) for row in pts]
    im=np.zeros((2780,1264,3),np.uint8)
    im[670:2320,190:1070]=cv.cvtColor(cv.imread(str(path/'before.png')),cv.COLOR_BGR2RGB)
    initial=describe(im,a['measured'])
    q=next(i for i,b in enumerate(initial) if b[2]=='cue')
    rejected=[]
    # A break guide is a hollow circle directly behind the apex. Require
    # multiple clean pre-motion views before removing a candidate.
    if a['key']=='break' and len(initial)>16:
        check=next((k for k,frame in enumerate(data) if any(b[2]=='cue' and math.dist(b[:2],initial[q][:2])>8 for b in frame)),0)
        if check>=5:
            rejected=[j for j,b in enumerate(initial) if j!=q and 39<math.dist(b[:2],a['target'])<57 and
                      not any(math.dist(b[:2],v[:2])<8 for fr in data[check-4:check] for v in fr)]
            initial=[b for j,b in enumerate(initial) if j not in rejected]
            q=next(i for i,b in enumerate(initial) if b[2]=='cue')
    obs,ambiguous=match(initial,data,times)
    # Once the aim ring has cleared but before release, take a robust
    # estimate without using any samples after the first cue movement.
    first=next((k for k,row in enumerate(obs) if row[q] and math.dist(row[q],initial[q][:2])>7),0)
    adjustments=[]
    if first>=6:
        for i,b in enumerate(initial):
            centres=[row[i] for row in obs[first-6:first] if row[i]]
            # Integer-only Hough centres indicate the rim solver failed.
            rims=[row[i] for row in obs[max(0,first-12):first] if row[i] and
                  any(float(v)!=int(v) for v in row[i])]
            if len(rims)>=5:centres=rims
            if len(centres)<5:continue
            centre=np.median(centres,axis=0).round(2).tolist()
            if sum(math.dist(x,centre)<1.6 for x in centres)<5:continue
            change=math.dist(b[:2],centre)
            if change>7:continue
            if change>.5:adjustments.append([i,b[:2],centre])
            b[:2]=centre
        obs,ambiguous=match(initial,data,times)
    # Ignore a guide briefly passing through a pocket after a ball has left.
    removed=[]
    for i,b in enumerate(initial):
        known=[k for k,row in enumerate(obs) if row[i]]
        if obs[-1][i]:continue
        for n in range(3,len(known)-1):
            k=known[n];v=obs[k][i]
            if times[known[n+1]]-times[k]<250 or len(known)-n>5:continue
            h=min(POCKETS,key=lambda h:math.dist(v,h))
            if math.dist(h,v)<78 and math.dist(h,obs[known[n-3]][i])>math.dist(h,v)+10:
                for l in known[n+1:]:obs[l][i]=None
                removed.append(i)
                break
    reverse=[[*b] for b in initial]
    for i,v in enumerate(obs[-1]):
        if v:reverse[i][:2]=v
    # Backtrack only balls present at rest. Potted identities require manual review.
    visible=[i for i,v in enumerate(obs[-1]) if v]
    back,_=match([reverse[i] for i in visible],data[::-1],times[::-1]) if visible else ([],[])
    differences=[]
    for j,row in enumerate(back[::-1]):
        for i,v in zip(visible,row):
            if v and obs[j][i] and math.dist(v,obs[j][i])>8:differences.append([j,i])
    start=next((k for k,row in enumerate(obs) if row[q] and math.dist(row[q],initial[q][:2])>7),None)
    flags=[];missing=0;potted=[];unstable=[];gaps=[]
    if meta['error'] or meta['exit'] or meta['interrupted'] or meta['dropped']:flags.append('incomplete video')
    if a['key']=='break':flags.append('packed break')
    if start is None or start<4 or not all(row[q] and math.dist(row[q],initial[q][:2])<7 for row in obs[start-3:start]):flags.append('launch not verified')
    if any(times[i]<=times[i-1] or times[i]-times[i-1]>100 or pts[i][1]!=pts[i-1][1]+1 for i in range(max(1,(start or 1)-2),len(times))):flags.append('video timing gap')
    if differences:flags.append('reverse identity mismatch')
    if ambiguous:flags.append('ambiguous assignments')
    for i,b in enumerate(initial):
        known=[k for k,row in enumerate(obs) if row[i] is not None]
        if len(known)<5:missing+=1;continue
        end=known[-1]
        if end<len(obs)-1:
            p=obs[end][i]
            h=min(POCKETS,key=lambda h:math.dist(h,p))
            if end<len(obs)-4 and math.dist(p,h)<88 and math.dist(obs[known[-4]][i],h)>math.dist(p,h)+7:potted.append(i)
            else:missing+=1
        elif any(math.dist(obs[k][i],obs[end][i])>5 for k in known[-5:]):unstable.append(i)
        if any(times[y]-times[x]>100 and math.dist(obs[x][i],obs[y][i])>5 for x,y in zip(known,known[1:]) if y>=(start or 1)):gaps.append(i)
    if potted:flags.append('check pocket identity')
    if missing:flags.append('unresolved balls')
    if unstable:flags.append('unstable final centres')
    if gaps:flags.append('moving track gaps')
    if len(initial)>16 or len([b for b in initial if b[2]=='cue'])!=1:flags.append('invalid starting count')
    extra=[];guide_art=[]
    still=cv.imread(str(path/'frames'/f'{len(data)-1:04d}.jpg'))
    def hollow(b):
        x,y=round(b[0]-190),round(b[1]-670)
        a=np.arange(80)*math.tau/80
        radii=np.arange(16,25)[:,None]
        rim=still[np.rint(y+np.sin(a)*radii).astype(int),np.rint(x+np.cos(a)*radii).astype(int)]
        centre=still[y-10:y+11,x-10:x+11].astype(float)
        return (rim.min(2)>160).any(0).mean()>.8 and centre.std((0,1)).max()<13 and np.ptp(centre.mean((0,1)))>32
    for b in data[-1]:
        if any(v and math.dist(b[:2],v)<6 for v in obs[-1]):continue
        # Confirm a hollow white aim ring around uniform cloth.
        if hollow(b):guide_art.append(b[:2])
        else:extra.append(b[:3])
    if extra:flags.append('unassigned final detections')
    if any(len([1 for row in obs if row[i]])<.92*len(obs) for i in visible):flags.append('low detection coverage')
    if any(abs(times[j]-times[j-1])>95 for j in range(max(1,(start or 1)-1),len(times))):flags.append('sparse timestamps')
    penalty=20*len(flags)+min(20,len(differences))
    result=dict(id=path.name,adjustments=adjustments,rejected=rejected,removed=removed,extra=extra,guide_art=guide_art,kind=a['key'],times=times,tracks=obs,initial=initial,q=q,start=start,
        flags=flags,score=max(0,100-penalty),potted=potted,unstable=unstable,ambiguous=ambiguous,
        conflicts=differences,gaps=gaps,missing=missing,status='HOLD' if flags else 'REVIEW')
    save(path/'analysis.json',result)
    print(path.name,len(data),a['key'],'launch',start,flags,flush=True)
    return result

if __name__=='__main__':
    folder=BASE/(sys.argv[1] if len(sys.argv)>1 else 'first-ten')
    for f in sorted(folder.glob('*/clip.json')):
        if '--new' in sys.argv and (f.parent/'analysis.json').exists():continue
        analyse(f.parent,'--decode' in sys.argv)
