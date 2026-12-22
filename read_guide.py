from contact import marker,cv,np,norm
import math,json
from pathlib import Path
def read(root,r):
    a=json.loads((root/'attempt.json').read_text())
    obj=np.array(r['input'][r['target']][:2])
    q=next(b[:2] for b in r['input'] if b[2]=='cue')
    stream=cv.VideoCapture(str(root/'table.mkv'))
    ok,im=stream.read()
    stream.release()
    if not ok: raise ValueError('Missing pre-release frame')
    m=marker(im,q,a['aim'],obj,(190,670)) or r['shot']['marker']
    if not m:return
    m=np.array(m)
    u=(obj-m)/norm(obj-m);w=np.array([-u[1],u[0]])
    t=np.arange(71,158,.5);offset=np.arange(-9,9.1,.2)
    pts=m-[190,670]+t[:,None,None]*u+offset[:,None]*w
    vals=cv.remap(im,pts.astype('float32'),None,cv.INTER_LINEAR).astype(float)
    g=vals[:,:,1]
    # Use the midpoint between the dark outlines, including yellow guides.
    mask=g<80
    l=mask.argmax(1);h=mask.shape[1]-1-mask[:,::-1].argmax(1)
    ok=(l>0)&(h<mask.shape[1]-1)&(h-l>=40)&(h-l<=60)&(g[:,0]>96)&(g[:,-1]>96)
    y=(offset[l]+offset[h])/2
    theta=math.atan2(u[1],u[0])
    result=dict(marker=m.tolist())
    if sum(ok)>=24:
        delta=np.arctan2(y[ok],t[ok])
        if np.percentile(delta,90)-np.percentile(delta,10)<.008:
            result.update(contactAngle=theta+float(np.median(delta)),guideSamples=int(sum(ok)))
    return result
if __name__=='__main__':
    import sys
    from stroke import stroke
    base=Path('review')/sys.argv[1]
    result={}
    for r in json.loads(sys.stdin.read()):
        result[r['id']]=dict(read(base/r['id'],r) or {},draw=stroke(base/r['id'],r))
    print(json.dumps(result))
