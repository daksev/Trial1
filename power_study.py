"""Separate side-game release calibration. No benchmark tracks are read."""
from pathlib import Path
import math,json
import numpy as np
from stroke import stroke
def measure(rows=None,pattern='side-0[12]'):
    if rows is None:rows=json.loads(Path('launch90.json').read_text())
    for r in rows:
        path=next(Path('review').glob(pattern+'/'+r['id']))
        a=json.loads((path/'analysis.json').read_text())
        cmd=json.loads((path/'attempt.json').read_text())
        q=np.array(a['initial'][a['q']][:2])
        angle=math.atan2(*(cmd['aim']-q)[::-1])
        r['draw']=stroke(path,dict(input=a['initial'],shot=dict(angle=cmd['guideAngle'] or angle,guideDelta=0)))
        # Solve the distance integral of du/dt = -u/(A+B*u)
        A,B=1010,310
        z=[]
        for j in range(a['start'],a['start']+r['count']):
            d=np.linalg.norm(a['tracks'][j][a['q']][:2]-q)
            initial=r['speed']
            v=(np.sqrt((A+B*initial)**2-2*B*d)-A)/B
            ticks=round(.09*(A*math.log(initial/v)+B*(initial-v)))
            for _ in range(5):
                v=(np.sqrt((A+B*initial)**2-2*B*d)-A)/B
                dt=A*math.log(initial/v)+B*(initial-v)
                initial-=(dt-ticks/.09)/((A+B*initial)*(1/initial-1/v))
            z.append([ticks,initial])
        r['speed']=float(np.average([v for t,v in z],weights=[t*t for t,v in z]))
        r['ticks']=z
    return rows
def fit(rows,field):
    pairs=[(r[field],r['speed']) for r in rows if r[field]]
    slope=float(np.median([(v-u)/(y-x) for x,u in pairs for y,v in pairs if y-x>10]))
    return dict(slope=slope,intercept=float(np.median([v-slope*x for x,v in pairs])))
if __name__=='__main__':
    rows=measure()
    for r in rows:
        for field in ['pull','draw']:
            if not r[field]:continue
            f=fit([x for x in rows if x['id']!=r['id']],field)
            if field=='draw':
                ref=fit([x for x in rows if x['id']!=r['id']],'pull')
                pred=ref['slope']*r['pull']+ref['intercept']
                r['fallback']=abs(f['slope']*r[field]+f['intercept']-pred)>.15*pred
            r[field+'Error']=abs(r['speed']-f['slope']*r[field]-f['intercept'])
        print(r['pull'],r['draw'],round(r['speed'],5),round(r['pullError'],5),round(r.get('drawError',0),5))
    result=dict(rows=rows)
    for field in ['draw','pull']:
        f=fit(rows,field)
        eligible=[r for r in rows if r[field]]
        f.update(count=len(eligible),mae=float(np.mean([r[field+'Error'] for r in eligible])),pullMae=float(np.mean([r['pullError'] for r in eligible])))
        if field=='draw':
            f['gatedMae']=float(np.mean([r['pullError'] if r['fallback'] else r['drawError'] for r in eligible]))
        result[field]=f
        print(field,f)
    Path('power-study.json').write_text(json.dumps(result,indent=2))

