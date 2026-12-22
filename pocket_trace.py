"""Trace the bright cue through the black pocket region beyond the cloth bounds."""
from vision import cv,np
from pathlib import Path
import json
def trace(root):
    a=json.loads((root/'attempt.json').read_text())
    if a['key']!='kick' or not a.get('approach'):return
    d=json.loads((root/'analysis.json').read_text())
    x=a['approach'][0]
    p=np.asarray([f[d['q']] or [np.nan]*2 for f in d['tracks']])
    if not d['start']:return
    j=next((k for k in range(d['start'],len(p)) if np.linalg.norm(p[k]-a['approach'])<35),None)
    if not j:return
    stream=cv.VideoCapture(str(root/'table.mkv'))
    start=max(j-7,0)
    track=[]
    left=0 if x<600 else 600
    for i in range(j+26):
        ok,im=stream.read()
        if not ok:break
        if i<start:continue
        region=im[620:1030,left:left+280]
        mask=cv.inRange(region,(154,168,169),(255,255,255))
        contours=cv.findContours(mask,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0]
        hits=[]
        for c in contours:
            if not 950<cv.contourArea(c)<1740:continue
            (u,v),r=cv.minEnclosingCircle(c)
            if not 18<r<25:continue
            point=np.array([190+left+u,1290+v])
            if track and np.linalg.norm(point-track[-1][1:])>83:continue
            hits.append(point)
        if len(hits)!=1:
            if track:break
            continue
        track.append([i,*hits[0].round(2)])
    stream.release()
    return dict(id=root.name,side=x,near=j,track=track)
if __name__=='__main__':
    data=[t for f in sorted(Path('review').glob('side-*/*/analysis.json')) if (t:=trace(f.parent))]
    Path('pocket-traces.json').write_text(json.dumps(data,indent=2))
    for t in data:print(t['id'],len(t['track']),[v for v in t['track'] if abs(v[1]-t['side'])<25])

