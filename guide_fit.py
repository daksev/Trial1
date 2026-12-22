"""Recover the actual aiming ray from a pre-release image, independently of the result."""
from vision import *
def ray(image,q,aim,origin=(0,0)):
    q=np.asarray(q,float);d=np.subtract(aim,q);length=norm(d)
    if length<110:return None
    d/=length;n=np.array([-d[1],d[0]])
    t=np.arange(33,length-32,2.0)
    v=np.arange(-9,9.1,.5)
    pts=q-origin+t[:,None,None]*d+v[None,:,None]*n
    band=cv.remap(image,pts.astype(np.float32),None,cv.INTER_LINEAR).min(2).astype(float)
    weights=np.maximum(0,band-np.maximum(np.median(band,axis=1)[:,None]+30,172))
    peak=weights.sum(1)
    y=(weights@v)/np.maximum(1,peak)
    mask=peak>80
    for _ in range(3):
        if mask.mean()<.55:return None
        slope,shift=np.polyfit(t[mask],y[mask],1)
        mask&=np.abs(y-(slope*t+shift))<.85
    if mask.mean()<.55 or abs(slope)>.025:return None
    return math.atan2(d[1],d[0])+math.atan(slope)
if __name__=='__main__':
    from player import history
    import json
    for a in history():
        if a['event']!='attempt' or not a.get('forecast'):continue
        p=ROOT/'measurements'/(a['id']+'-guide.png')
        if not p.exists():continue
        im=cv.imread(str(p))
        q=next(b[:2] for b in a['measured'] if b[2]=='cue')
        angle=ray(im,q,a['aim'],(190,670))
        print(json.dumps(dict(id=a['id'],angle=angle)))
