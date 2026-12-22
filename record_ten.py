from capture_shot import Batch
from session import session
from runner import run
from awake import windows,PhoneLease
import sys,time

def record():
    folder=sys.argv[1] if len(sys.argv)>1 else time.strftime('%Y%m%d-%H%M%S')
    if not folder.replace('-','').isalnum():raise ValueError('Invalid review folder')
    b=Batch(folder)
    print('Review folder',b.path,'already captured',b.count(),flush=True)
    if b.full():return
    p=PhoneLease()
    import threading
    stop=threading.Event()
    def pulse():
        while not stop.wait(15):p.pulse()
    windows(True)
    try:
        p.pulse()
        threading.Thread(target=pulse,daemon=True).start()
        session(None,batch=b)
    finally:
        stop.set()
        windows(False)
        p.close()
        b.end()
        if b.count():
            from capture_shot import ROOT,subprocess
            for cmd in [[sys.executable,'retrack.py',folder,'--new'],['node','film.js',folder]]:
                subprocess.run(cmd,cwd=ROOT,check=True,creationflags=subprocess.CREATE_NO_WINDOW)
if __name__=='__main__':sys.exit(run(record))
