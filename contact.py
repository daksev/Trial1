"""Measure the centre of the game's hollow, pre-release contact guide."""
from vision import *
angles=np.arange(128)*math.tau/128
directions=np.stack([np.cos(angles),np.sin(angles)],axis=1)
matrix=np.column_stack([directions,np.ones(len(angles))])
radii=np.arange(11,32,.25)
def marker(im,q,aim,target,origin=(0,0)):
    d=np.subtract(aim,q).astype(float)
    if norm(d)<40:return
    d/=norm(d)
    m=np.asarray(aim,float)
    if norm(m-target)<6:m=m-47*d
    if not 39<norm(m-target)<54:return
    for _ in range(3):
        pts=m-origin+directions[:,None]*radii[None,:,None]
        raw=cv.remap(im,pts.astype('float32'),None,cv.INTER_LINEAR).min(2).astype(float)
        weights=np.maximum(raw-178,0)
        mass=weights.sum(1)
        radius=weights@radii/np.maximum(mass,1)
        valid=(mass>360)&(mass<2450)
        for limit in [2,1.1,.7]:
            if valid.sum()<58:return
            fit=np.linalg.lstsq(matrix[valid],radius[valid],rcond=None)[0]
            valid&=abs(radius-matrix@fit)<limit
        if not 17<fit[2]<25:return
        m+=fit[:2]
    if valid.sum()<60 or abs(norm(m-target)-46)>3:return
    return m.round(3).tolist()

if __name__=='__main__':
    from player import history
    import json
    markers={}
    for a in history():
        if a['event']!='attempt' or not a.get('forecast') or a['key'] in ('break','kick'):continue
        p=ROOT/'measurements'/(a['id']+'-guide.png')
        if not p.exists():continue
        im=cv.imread(str(p))
        q=next(b[:2] for b in a['measured'] if b[2]=='cue')
        t=min((b[:2] for b in a['measured']),key=lambda b:norm(np.subtract(b,a['target'])))
        pt=marker(im,q,a['aim'],t,(190,670))
        if pt:markers[a['id']]=pt
    print(json.dumps(markers))
