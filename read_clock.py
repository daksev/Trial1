"""Measure white ball centres in the passive crop, retaining actual frame timestamps."""
from vision import cv,np
from pathlib import Path
import json
def read(root):
    cap=cv.VideoCapture(str(root/'table.mkv'))
    rows=[]
    for n,t in np.loadtxt(root/'frames.csv',delimiter=','):
        ok,im=cap.read()
        if not ok: raise ValueError('Truncated probe')
        mask=cv.inRange(im,(151,168,173),(255,255,255))
        contours=cv.findContours(mask,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_NONE)[0]
        hits=[]
        for c in contours:
            if not 990<cv.contourArea(c)<1700:continue
            (x,y),r=cv.minEnclosingCircle(c)
            if r>24 or not (32<x<850 and 36<y<1616):continue
            a=cv.moments(c)
            hits.append([round(190+a['m10']/a['m00'],3),round(670+a['m01']/a['m00'],3)])
        rows.append([int(n),t/1000,*((hits[0]) if len(hits)==1 else [None,None])])
    cap.release()
    (root/'centres.json').write_text(json.dumps(rows))
    return rows
if __name__=='__main__':
    for root in sorted(Path('timing').glob('*')):
        if (root/'table.mkv').exists() and not (root/'centres.json').exists():
            rows=read(root)
            print(root,len(rows),sum(x[2]!=None for x in rows))

