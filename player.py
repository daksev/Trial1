from tracks import Tracks
import os
from vision import *
from guide_fit import ray
from contact import marker
import json,time,ctypes,random,threading,msvcrt,subprocess
LOG=ROOT/'shots.jsonl'
def log(row):
    with LOG.open('a') as f:f.write(json.dumps(dict(time=time.time(),**row),default=lambda v:v.item())+'\n')
def history():
    if not LOG.exists():return []
    return [json.loads(x) for x in LOG.read_text().splitlines() if x.strip()]
def engine(args,data=None):
    p=subprocess.run(['node','live.js',*args],input=json.dumps(data),text=True,cwd=ROOT,
                     capture_output=True,timeout=45,creationflags=subprocess.CREATE_NO_WINDOW)
    if p.returncode:raise RuntimeError(p.stderr[-500:])
    return json.loads(p.stdout)
def calibrate():
    v=engine(['--update'])
    if v:status('Physics',v)
def choose(s,records,avoid=(),simulate=False,rejected=()):
    # Independent beta posteriors for power settings within each shot type.
    ranked=[]
    for candidate in candidates(s):
        if norm(np.subtract(candidate['target'],s['cue']))<91:continue
        if any(norm(np.subtract(candidate['aim'],p))<5 for p in rejected):continue
        if any(norm(np.subtract(candidate['target'],p))<14 for p in avoid):continue
        for offset in (-35,0,35):
            past=[r for r in records if r.get('key')==candidate['key'] and r.get('offset')==offset and r.get('reward') is not None]
            wins=sum(r['reward'] for r in past)
            rate=(wins+2)/(len(past)+4)
            score=candidate['cost']-.8*rate+abs(offset)*.001+random.random()*.025
            ranked.append((score,dict(**candidate,offset=offset,pull=min(580,max(135,candidate['base']+offset)))))
    if simulate:
        if not ranked:
            for b in s['balls']:
                if b[2]!=s['kind'] or any(norm(np.subtract(b[:2],p))<14 for p in avoid):continue
                q=np.array(s['cue'],float)
                for axis,rail in [(0,266),(0,996),(1,739),(1,2245)]:
                    mirror=np.array(b[:2],float)
                    mirror[axis]=2*rail-mirror[axis]
                    if abs(mirror[axis]-q[axis])<5:continue
                    hit=q+(mirror-q)*(rail-q[axis])/(mirror[axis]-q[axis])
                    if not (264<=hit[0]<=998 and 738<=hit[1]<=2246):continue
                    if min(norm(p-hit) for p in POCKETS)<90:continue
                    if norm(hit-q)<75:continue
                    ranked.append((7,dict(aim=hit.round().astype(int).tolist(),target=b[:2],pocket=None,
                                           offset=0,base=355,pull=355,key='kick',cost=7)))
        if ranked:
            plans=[dict(p,prior=-score) for score,p in sorted(ranked,key=lambda r:r[0])[:36]]
            return engine([],dict(board=s,plans=plans))
    return min(ranked,key=lambda p:p[0])[1] if ranked else None
def guide(im,q,aim):
    d=np.subtract(aim,q);u=d/norm(d)
    points=np.array(q)+np.arange(28,max(34,min(200,int(norm(d))-4)))[:,None]*u
    cross=np.arange(-4,5)[:,None]*np.array([-u[1],u[0]])
    xy=np.rint(points[:,None,:]+cross).astype(int)
    white=im[xy[:,:,1],xy[:,:,0]].min(2)>188
    return bool(white.any(1).mean()>.65)
def legal_marker(im,q,plan):
    # Plato marks illegal first contact with a red crossed circle.
    d=np.subtract(plan['aim'],q)
    if norm(d)<1:return False
    c=np.array(plan['aim'],float)
    if plan['pocket'] is None and plan.get('key')!='kick':c-=47*d/norm(d)
    a=np.arange(80)*math.pi/40
    p=c+np.stack([np.cos(a),np.sin(a)],axis=1)[None,:,:]*np.arange(14,29)[:,None,None]
    px=im[p[:,:,1].astype(int),p[:,:,0].astype(int)]
    red=(px[:,:,0]>120)&(px[:,:,1]<85)&(px[:,:,2]<85)
    white=px.min(2)>165
    return red.any(0).mean()<.30 and white.any(0).mean()>.42
def reward_for(before,after):
    if not after:return None
    if before['kind']=='black':
        if any(b[2]=='black' for b in after['balls']):return 0
        return None
    if before['kind']=='open':
        if after.get('assigned'):return int(after.get('retained',False))
        if after.get('rack_visible'):return None
        return int(len(after['balls'])<len(before['balls']) and after.get('retained',False))
    if after['own']==0 and not after.get('eight'):return None
    delta=before['own']-after['own']
    if 0<=delta<=2:return int(delta>0)
    return None

def trace_spot(im,spots,trace,ms,origin):
    # Match the neutral face to a plausible continuation of the last track.
    # The white portions of nearby stripes can make equally large contours.
    last=trace[-1][1:] if trace else origin
    gap=max(1,ms-trace[-1][0]) if trace else 0
    radius=min(500,3*gap+24) if trace else 45
    ranked=[]
    for x,y in spots:
        d=math.dist((x,y),last)
        if d>radius:continue
        pixels=im[y-20:y+21,x-20:x+21][mask].astype(float)
        white=((pixels.min(1)>155)&(np.ptp(pixels,axis=1)<50)).mean()
        if white<.69:continue
        ranked.append((white-.12*d/radius,[ms,x,y]))
    ranked.sort(reverse=True)
    if not ranked or len(ranked)>1 and ranked[0][0]-ranked[1][0]<.06:return None
    return ranked[0][1]

def finished(im):
    # Bright score card plus the blue Play Again button.
    b=im[1725:1800,300:960]
    return (im[1450:1660,140:1124].min(2)>221).mean()>.65 and ((b[:,:,2]>195)&(b[:,:,0]<90)).mean()>.5
def status(*msg):print(time.strftime('%H:%M:%S'),*msg,flush=True)
def play(limit=40,observe=False,stop=None,batch=None):
    stop=stop or threading.Event()
    def watch():
        while not stop.wait(.04):
            if ctypes.windll.user32.GetAsyncKeyState(0x1B)&0x8000:stop.set()
    if not getattr(stop,'watched',False):
        stop.watched=True
        threading.Thread(target=watch,daemon=True).start()
    if not observe and batch is None:calibrate()
    with Android('eb582795','com.plato.android',(1264,2780),fps=30 if batch else 24,max_size=2784 if batch else 2160,control=not observe) as device:
        seq=0
        heartbeat=0
        supervised=os.environ.get('POOL_WATCHED')=='1'
        def frame():
            nonlocal seq,heartbeat
            if supervised and clock()-heartbeat>10:
                (ROOT/'overnight.beat').touch()
                heartbeat=clock()
            f=device.frame(seq,5);seq=f.number
            return f,cv.resize(f.rgb,(1264,2780))
        def wait(t):
            if stop.wait(t):raise KeyboardInterrupt
        status('Waiting for Pool · Esc stops the player')
        deadline=clock()+180
        shots=0;last='';lastcheck=0;avoid=[];fixed=None;rejected=[];missing=0;rescues=0
        while shots<limit and clock()<deadline and not stop.is_set():
            if clock()-lastcheck>3:
                if not device.focused():return
                lastcheck=clock()
            f,im=frame()
            if finished(im):return 'complete'
            side=turn(im)
            if not side:avoid=[];fixed=None;rejected=[];missing=rescues=0;wait(.15);continue
            s=table(im)
            if not s:
                missing+=1
                if missing>=5 and rescues<(4 if batch else 2):
                    balls=detect(im)
                    # Re-aim within the cloth only. Never pull the power bar
                    # until normal cue detection and legal contact checks pass.
                    if len(balls)>=2 and not any(b[2]=='cue' for b in balls) and (any(b[3]>.6 for b in balls) or batch and rescues>=2):
                        wait(.18)
                        f,im=frame()
                        if turn(im)==side and not table(im) and device.focused():
                            point=[(632,880),(632,2010),(940,790),(315,2170)][rescues]
                            if device.tap(*point,f,stop,max_age=.32):
                                status('Moving guide off hidden cue')
                                rescues+=1;missing=0;wait(.45)
                wait(.18);continue
            missing=0
            if fixed and fixed['own']==s['own'] and fixed['kind']==s['kind'] and fixed['side']==side and norm(np.subtract(fixed['cue'],s['cue']))<5:
                s=fixed
            else:
                fixed=s;avoid=[];rejected=[]
            plan=None
            if batch and batch.path.name.startswith('side-'):
                from side_probes import probe
                plan=probe(s,rejected,batch.count())
            if not plan:plan=choose(s,history(),avoid,simulate=True,rejected=rejected)
            desc=str((s['cue'],s['kind'],len(s['balls']),s['votes'],plan))
            if desc!=last:status(desc);last=desc
            if observe:return
            if not plan:
                wait(1)
                if rejected or avoid:rejected=[];avoid=[]
                continue
            wait(.32)
            f,im=frame()
            check=table(im)
            if not check or check['side']!=side or check['kind']!=s['kind'] or check['own']!=s['own'] or norm(np.subtract(check['cue'],s['cue']))>4:
                fixed=None
                continue
            if not any(norm(np.subtract(b[:2],plan['target']))<6 for b in check['balls']) and plan['key']!='break':
                fixed=None
                continue
            measured=refine_centers(im,s['balls'])
            if plan['key']=='side-probe':
                from side_probes import refine_aim
                refine_aim(plan,measured)
            before_crop=im[670:2320,190:1070].copy()
            if not device.tap(*plan['aim'],f,stop,max_age=.32):continue
            wait(.38)
            f,im=frame()
            after=table(im)
            if not after or after['side']!=side or after['kind']!=s['kind'] or after['own']!=s['own'] or norm(np.subtract(after['cue'],s['cue']))>5:
                fixed=None
                continue
            if not guide(im,s['cue'],plan['aim']) or not legal_marker(im,s['cue'],plan):
                status('Unconfirmed aim or contact. Trying another line.')
                if plan['pocket'] is None and not plan.get('approach'):avoid.append(plan['target'])
                else:rejected.append(plan['aim'])
                wait(.2);continue
            # A cue decoration can look like a ball at the rail. Use the
            # second view taken after rotating the stick for confirmation.
            measured=[b for b in measured if b[2]=='cue' or
                      min(b[0]-266,996-b[0],b[1]-739,2245-b[1])>9 or
                      any(math.dist(b[:2],a[:2])<7 for a in after['balls'])]
            if plan['key']!='break' and not any(math.dist(b[:2],plan['target'])<7 for b in measured):continue
            if (ROOT/'roll-fit.json').exists():
                center=next(b[:2] for b in measured if b[2]=='cue')
                meta=dict(input=measured,aim=plan['aim'],pull=plan['pull'],guide=ray(im,center,plan['aim']))
                if plan['key'] not in ('kick','break'):
                    target=min((b[:2] for b in measured),key=lambda p:norm(np.subtract(p,plan['target'])))
                    plan['marker']=meta['marker']=marker(im,center,plan['aim'],target)
                plan['guideAngle']=meta['guide']
                pred=subprocess.run(['node','forecast.js'],input=json.dumps(meta),cwd=ROOT,text=True,
                    capture_output=True,timeout=3,creationflags=subprocess.CREATE_NO_WINDOW)
                if pred.returncode==0:plan['forecast']=json.loads(pred.stdout)
            if not device.focused() or clock()-f.received>.35 or stop.is_set():continue
            tracks=Tracks(im,measured,round(f.pts*1000))
            sid=str(time.time_ns())
            attempt=dict(event='attempt',id=sid,before=s,measured=measured,**plan)
            if batch:
                if stop.is_set() or not device.focused():return
                batch.start(device,f,before_crop,attempt)
                if stop.is_set() or not device.focused() or clock()-f.received>.8:
                    batch.end()
                    return
            else:log(attempt)
            device.cmd('shell','input','swipe','78','1540','78',str(1540+plan['pull']),'280')
            crops=ROOT/'measurements'
            crops.mkdir(exist_ok=True)
            if not batch and len(list(crops.glob('*.png')))<100:
                for name,img in [('before',before_crop),('guide',im[670:2320,190:1070])]:
                    cv.imwrite(str(crops/(sid+'-'+name+'.png')),cv.cvtColor(img,cv.COLOR_RGB2BGR),[cv.IMWRITE_PNG_COMPRESSION,1])
            shots+=1
            fixed=None;avoid=[];rejected=[]
            missing=rescues=0
            status('Released shot',shots,'pull',plan['pull'])
            start=clock();moved=False;stable=0;prev=None;result=None;counts=[];trace=[[round(f.pts*1000),*s['cue']]]
            last_focus=start
            while clock()-start<17:
                if batch and clock()-last_focus>.45:
                    if not device.focused():
                        batch.end()
                        return
                    last_focus=clock()
                wait(.003 if clock()-start<3.6 else .045)
                f,current=frame()
                if finished(current):break
                tracks.add(current,round(f.pts*1000))
                white=cv.inRange(current[720:2270,240:1020],(193,190,178),(255,255,255))
                contours=cv.findContours(white,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)[0]
                spots=[]
                for contour in contours:
                    if 740<cv.contourArea(contour)<1600:
                        (cx,cy),radius=cv.minEnclosingCircle(contour)
                        if 15<radius<25:spots.append([round(cx)+240,round(cy)+720])
                spot=trace_spot(current,spots,trace,round(f.pts*1000),s['cue'])
                if spot:trace.append(spot)
                roi=current[740:2250:3,263:1000:3]
                if prev is not None:
                    diff=(cv.absdiff(roi,prev).max(2)>48).sum()
                    stable=stable+1 if diff<65 else 0
                prev=roi.copy()
                x,y=s['cue']
                if (current[y-10:y+10,x-10:x+10].min(2)>165).mean()<.35:moved=True
                counts.append(rack(current,side)[0])
                # The opponent can move their stick continuously after the handoff.
                active=turn(current)
                handed_off=not active and current[1520:2140,45:55].mean()>50
                if moved and (stable>=4 or (handed_off and clock()-start>5)) and clock()-start>2.8 and len(set(counts[-4:]))==1:
                    balls=detect(current)
                    if not any(b[2]=='cue' for b in balls):
                        if active==side and stable>=4 and clock()-start>5 and rescues<1 and any(b[3]>.6 for b in balls):
                            if device.focused() and device.tap(632,880,f,stop,max_age=.32):
                                rescues+=1;stable=0
                                status('Clearing a guide from the resting cue')
                                wait(.45)
                        continue
                    if sum(b[2]!='cue' for b in balls)<1:continue
                    own=counts[-1]
                    if any(min(norm(p-b[:2]) for p in POCKETS)<71 for b in balls) and clock()-start<6:continue
                    result=dict(balls=balls,measured=refine_centers(current,balls),own=own,eight=bool(on_black(current,side)),
                                assigned=own>0,rack_visible=bool(badges(current,side)>=4),
                                retained=turn(current)==side)
                    break
            if result:tracks.add(current,round(f.pts*1000)+1,result['measured'])
            reward=reward_for(s,result)
            outcome=dict(event='outcome',id=sid,after=result,moved=moved,reward=reward,tracks=tracks.export(),trace=trace,**plan)
            if batch:
                # A four-frame pause in the live ROI can still hide a slow roll.
                if result and device.focused() and not stop.is_set():
                    until=clock()+1.25
                    while clock()<until:
                        wait(.04)
                        f,tail=frame()
                        if not felt(tail) or finished(tail):break
                batch.end(outcome)
            else:log(outcome)
            status('Shot outcome',reward,'motion',moved)
            if batch:
                status('Recorded',batch.count(),'of',batch.limit)
                if batch.full():return 'recorded'
            else:calibrate()
            if finished(current):return 'complete'
            if not result and not moved:return
            deadline=clock()+180
            wait(.45)
if __name__=='__main__':
    from runner import run
    sys.exit(run(lambda: play(observe='--observe' in sys.argv)))
