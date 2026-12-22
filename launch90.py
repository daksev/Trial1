"""Fit launch from independent side clips using only straight pre-impact cue runs."""
import numpy as np,json
from pathlib import Path
def estimate(files):
    out=[]
    for file in sorted(files):
        a=json.loads(file.read_text())
        cmd=json.loads((file.parent/'attempt.json').read_text())
        if a['start'] is None:continue
        origin=np.array(a['initial'][a['q']][:2])
        gain=cmd['pull']/260
        guess=.13+1.01*gain
        dist=[0];pts=[];n=0;z=[]
        for j in range(a['start'],len(a['tracks'])):
            b=a['tracks'][j][a['q']]
            if not b:break
            d=np.array(b[:2])-origin
            r=np.linalg.norm(d)
            if r<6 or r<dist[-1] or r>np.linalg.norm(origin-cmd['aim'])-54:break
            if not pts:u=d/r
            if abs(d@[u[1],-u[0]])>2:break
            speed=(np.sqrt((1010+310*guess)**2-620*(r+dist[-1])/2)-1010)/310
            k=(r-dist[-1])/speed*.09
            if abs(k-round(k))>.23:break
            n+=round(k)
            if not n:break
            pts.append([n,r]);dist.append(r)
            s=r*.09/n
            z.append(s*np.exp(n/.18/(1010+310*s)))
            if n>=24:break
        if len(z)<3 or np.ptp(z)>.02:continue
        out.append(dict(id=a['id'],pull=cmd['pull'],speed=float(np.median(z)),count=len(z)))
        print(cmd['pull'],len(z),round(np.median(z),4),round(np.median(z)-guess,4))
    return out
if __name__=='__main__':
    out=estimate(Path('review').glob('side-0[12]/*/analysis.json'))
    Path('launch90.json').write_text(json.dumps(out,indent=2))

