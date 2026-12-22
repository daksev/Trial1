"""Separate pre-motion features from outcome tracks for the offline viewer."""
import json,math,csv
from pathlib import Path
import numpy as np
from stroke import stroke
from read_guide import read
root=Path('overlay-data')
root.mkdir(exist_ok=True)
def load(p):return json.loads(p.read_text(encoding='utf8'))
def build():
    shots=[];labels=[];summary=[]
    verified={r['id']:r for r in load(Path('review/first-ten/verified.json'))}
    guides={r['id']:r['guide'] for r in load(Path('review/first-ten/crosscheck.json'))}
    for batch in ['first-ten','side-01','side-02','side-03']:
        for idx,file in enumerate(sorted(Path('review',batch).glob('*/analysis.json')),1):
            d=load(file);p=file.parent;a=load(p/'attempt.json');key=p.name
            meta=load(p/'clip.json');pts=list(csv.DictReader((p/'frames.csv').open()))
            assert key==d['id'] and len(pts)==meta['frames']==len(d['tracks'])==len(d['times'])
            assert all(int(x['pts_us'])<int(y['pts_us']) for x,y in zip(pts,pts[1:]))
            b=[x[:4] for x in d['initial']];q=d['q'];start=d['start']
            target=min(range(len(b)),key=lambda i:math.dist(b[i][:2],a['target']))
            direction=math.atan2(a['aim'][1]-b[q][1],a['aim'][0]-b[q][0])
            shot=dict(angle=direction,pull=a['pull'],marker=a.get('marker'),guideDelta=(a.get('guideAngle') or direction)-direction)
            if key in verified:
                assert b==verified[key]['input']
                shot={**verified[key]['shot'],**guides[key]}
            elif start:
                r=dict(input=b,target=target,shot=shot)
                if a['key'] not in ['kick','break'] and target!=q:
                    shot.update(read(p,r) or {})
                shot['draw']=stroke(p,r)
            precision=[]
            for i,ball in enumerate(b):
                samples=[f[i] for f in d['tracks'][max(0,(start or 0)-12):start or 0] if f[i]]
                jitter=[math.dist(v,ball[:2]) for v in samples]
                precision.append(dict(samples=len(samples),p90px=round(float(np.percentile(jitter,90)),3) if jitter else None))
            flags=d['flags']
            shots.append(dict(id=key,batch=batch,index=idx,kind=a['key'],input=b,cue=q,aim=a['aim'],shot=shot,precision=precision,benchmark=key in verified))
            labels.append(dict(id=key,flags=flags,timesMs=d['times'],tracks=d['tracks'],potted=d['potted'],firstMotion=start))
            summary.append(dict(batch=batch,clip=idx,id=key,kind=a['key'],frames=len(pts),drops=meta['dropped'],balls=len(b),pull=a['pull'],draw=shot.get('draw'),marker=int(bool(shot.get('marker'))),guideAngle=int(shot.get('contactAngle') is not None),benchmark=int(key in verified),flags=' | '.join(flags)))
    assert len(shots)==len(set(s['id'] for s in shots))==40
    for name,obj in [('inputs',shots),('observations',labels)]:
        (root/(name+'.json')).write_text(json.dumps(obj,allow_nan=False))
    with (root/'inventory.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=summary[0].keys());w.writeheader();w.writerows(summary)
    for k in ['frames','drops','balls','marker','guideAngle','benchmark']:print(k,sum(x[k] for x in summary))
    print('draw readings',sum(bool(x['draw']) for x in summary))
if __name__=='__main__':build()

