"""Record the decoded table, including frames skipped by the live player."""
from vision import cv,ROOT,np
import threading,subprocess,queue,json,os,shutil,time
from pathlib import Path
BASE=ROOT/'review'
def save(path,data):
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(data,default=lambda v:v.item()),encoding='utf8')
    temp.replace(path)

class Clip:
    def __init__(self,device,path,initial,before,attempt):
        self.device=device
        self.path=path
        if shutil.disk_usage(ROOT).free<3_000_000_000:raise RuntimeError('Insufficient video space')
        path.mkdir(parents=True)
        save(path/'attempt.json',attempt)
        cv.imwrite(str(path/'before.png'),cv.cvtColor(before,cv.COLOR_RGB2BGR))
        self.frames=[]
        self.gaps=0
        self.error=None
        self.lock=threading.Lock()
        self.pending=queue.Queue(40)
        self.closed=False
        self.encoder=subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24',
            '-s','880x1650','-r','30','-i','pipe:0','-an','-c:v','libx264rgb','-crf','0','-threads','4',
            '-preset','ultrafast','-g','30',str(path/'table.mkv')],stdin=subprocess.PIPE,creationflags=subprocess.CREATE_NO_WINDOW)
        self.worker=threading.Thread(target=self.write,daemon=True)
        self.worker.start()
        self.put(device.latest or initial)
        device.frame_sink=self.put

    def put(self,f):
        with self.lock:
            if self.closed:return
            try:self.pending.put_nowait(f)
            except queue.Full:self.gaps+=1

    def write(self):
        try:
            with (self.path/'frames.csv').open('w') as stream:
                stream.write('index,sequence,pts_us\n')
                while True:
                    f=self.pending.get()
                    if f is None:break
                    rgb=cv.resize(f.rgb,(1264,2780))[670:2320,190:1070]
                    self.encoder.stdin.write(rgb.tobytes())
                    row=[len(self.frames),f.number,round(f.pts*1e6)]
                    self.frames.append(row)
                    stream.write(','.join(map(str,row))+'\n')
                    stream.flush()
        except Exception as e:self.error=str(e)
        finally:
            try:self.encoder.stdin.close()
            except OSError:pass

    def finish(self,outcome=None):
        with self.lock:
            if self.closed:return
            self.closed=True
            self.device.frame_sink=None
        if self.worker.is_alive():
            try:self.pending.put(None,timeout=4)
            except queue.Full:self.error='Encoder blocked'
        self.worker.join(8)
        try:rc=self.encoder.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.encoder.kill();rc=-1
        save(self.path/'clip.json',dict(frames=len(self.frames),dropped=self.gaps,error=self.error,exit=rc,
             roi=[190,670,880,1650],interrupted=outcome is None))
        if outcome:save(self.path/'outcome.json',outcome)
        if self.error or rc:raise RuntimeError('Encoding failed in '+str(self.path))

class Batch:
    def __init__(self,folder,limit=10):
        self.path=BASE/folder
        self.limit=limit
        self.current=None
    def count(self):return len(list(self.path.glob('*/attempt.json')))
    def full(self):return self.count()>=self.limit
    def start(self,device,f,before,attempt):
        if self.full():raise RuntimeError('Capture limit reached')
        self.current=Clip(device,self.path/attempt['id'],f,before,attempt)
    def end(self,row=None):
        if self.current:self.current.finish(row)
        self.current=None
