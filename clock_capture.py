"""Passive table-only probe. No control socket or phone inputs."""
from vision import Android,cv,ROOT,clock,felt
from pathlib import Path
import time,subprocess,csv
def capture(seconds=65):
    root=ROOT/'timing'/time.strftime('%Y%m%d-%H%M%S')
    root.mkdir(exist_ok=False,parents=True)
    with Android('eb582795','com.plato.android',(1264,2780),fps=120,max_size=2784,control=False) as dev:
        last=0;until=clock()+seconds;check=0;enc=None
        with (root/'frames.csv').open('w',newline='') as file:
            writer=csv.writer(file)
            try:
                while clock()<until:
                    f=dev.frame(last,5)
                    last=f.number
                    if clock()>check:
                        if not dev.focused():break
                        check=clock()+1
                    im=cv.resize(f.rgb,(1264,2780))
                    if not felt(im):break
                    if not enc:
                        enc=subprocess.Popen(['ffmpeg','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','880x1650','-r','60','-i','pipe:0','-an','-c:v','libx264rgb','-crf','0','-threads','4','-preset','ultrafast','-g','60',str(root/'table.mkv')],stdin=subprocess.PIPE)
                    enc.stdin.write(im[670:2320,190:1070].tobytes())
                    writer.writerow([last,round(f.pts*1e6)])
                    if last%60==0:file.flush()
            finally:
                if enc:
                    enc.stdin.close()
                    if enc.wait():raise RuntimeError('Capture failed')
                print(root,last)
if __name__=='__main__':capture()

