"""Evaluate the locked launch and rotation estimates on the next batch."""
from pathlib import Path
import numpy as np,json
from launch90 import estimate
from power_study import measure
from spin_study import pairs
from table_contacts import extract
from impact_windows import windows
base=Path('review/side-03')
files=sorted(base.glob('*/analysis.json'))
power=json.loads(Path('power-study.json').read_text())
spin=json.loads(Path('spin-study.json').read_text())['video']
archive=json.loads(Path('ordered90.json').read_text())
assert not set(f.parent.name for f in files).intersection(archive['ids']+archive['archive']+[r['id'] for r in archive['results']])
rows=measure(estimate(files),base.name)
for r in rows:
    d=json.loads((base/r['id']/'analysis.json').read_text())
    r['flags']=d['flags']
    r['kind']=d['kind']
    start=d['start'];cue=d['q']
    origin=np.array(d['initial'][cue][:2])
    before=[x[cue] for x in d['tracks'][max(0,start-6):start]]
    r['stableFrames']=sum(bool(v and np.linalg.norm(np.array(v[:2])-origin)<1) for v in before)
    r['localCheck']=bool(r['stableFrames']>=4 and r['count']>=5 and
                        not any(k in d['flags'] for k in ['incomplete video','video timing gap']))
    pred=power['pull']['intercept']+power['pull']['slope']*r['pull']
    visual=power['draw']['intercept']+power['draw']['slope']*(r['draw'] or 0)
    r['pullError']=abs(pred-r['speed'])
    r['visible']=bool(r['draw'] and abs(visual-pred)<.15*pred)
    r['guardedError']=abs((visual if r['visible'] else pred)-r['speed'])
    print('launch',r['id'],r['visible'],round(r['pullError'],4),round(r['guardedError'],4))
events=list(pairs(True,base.name))
for e in events:
    strength,tau=spin['fit']
    for label,scale in [('none',0),('spin',strength)]:
        slip=e['approach']-scale*e['generated']*np.exp(-e['dt']/tau)
        pred=e['approach']-np.clip(.39*slip,-.194,.194)
        e[label]=abs(np.arctan(pred/.947)-np.arctan(e['exit']/.947))*180/np.pi
contacts=[c for f in files for c in extract(json.loads(f.read_text()))]
side=list(windows(base))
n=sum(len(json.loads(f.read_text())['times']) for f in files)
print(len(files),'clips',n,'frames',len(events),'pairs',len(contacts),'straight contacts',len(side),'side contacts')
for seq,fields in [(rows,['pullError','guardedError']),(events,['none','spin'])]:
    if seq:print({k:np.mean([r[k] for r in seq]) for k in fields})
Path('fresh-power.json').write_text(json.dumps(dict(clips=len(files),frames=n,rows=rows,events=events,contacts=contacts,side=side),indent=2))

