"""Play a bounded series from the Pool Games tab. Never choose Ranked or rematches."""
from player import *
import os
WATCHED=os.environ.get("POOL_WATCHED")=="1"
sys.path.insert(0,str(ROOT.parent/'Phone'))
from auto import ui_nodes,focus,adb,dismiss_result,capture

def retry_read(read,*args):
    # Only retry observations. Never replay a tap or swipe on an uncertain state.
    for attempt in range(3):
        try:return read(*args)
        except (OSError,ValueError):
            if attempt==2 or focus()!='com.plato.android':raise
            time.sleep(.5)

def action(nodes,queued):
    labels=[s for s,_ in nodes]
    if queued and 'Quick Play' in labels and 'JOIN' in labels and 'CLOSE' in labels and len(nodes)<=5:
        if any('8-Ball 1v1' in x and 'Normal Scoring' in x for x in labels):
            return 'confirm',nodes[labels.index('JOIN')][1]
    if 'Pool' not in labels:return None
    for i,(name,box) in enumerate(nodes):
        if name not in ('Quick Play','Pool'):continue
        row=[]
        for label,b in nodes[i+1:i+6]:
            if label in ('Ranked','Ranked (Trick)','Quick Play','Pool','CANCEL'):break
            if label in ('JOIN','PLAY'):
                if 0<b[1]-box[1]<330 and any('8-Ball 1v1' in x and 'Normal Scoring' in x for x in row):
                    if name=='Quick Play' and label=='JOIN' and not queued:return 'join',b
                    if queued and name=='Pool' and label=='PLAY':return 'play',b
                break
            row.append(label)
    return None

def safe(stop,*args):
    if stop.is_set() or focus()!='com.plato.android' or stop.is_set():raise KeyboardInterrupt
    adb('-s','eb582795','shell','input',*args)

def has_table(im):
    return felt(im)

def game_over(im):
    if im.shape[:2]!=(2780,1264):return False
    bar=im[1600:1690,200:1050]
    title=im[1120:1195,455:810]
    return (((bar[:,:,0]>120)&(bar[:,:,1]>160)&(bar[:,:,2]<50)).mean()>.65
            and ((title[:,:,0]>200)&(title[:,:,1]>155)&(title[:,:,2]<100)).mean()>.04)

def queue_game(stop):
    queued=confirmed=False
    for i in range(50):
        if stop.is_set() or focus()!='com.plato.android':return False
        if queued or i==0:
            im=np.asarray(retry_read(capture,'com.plato.android'))
            if has_table(im) and not finished(im):return True
        nodes=retry_read(ui_nodes)
        target=action(nodes,queued)
        if target:
            what,(x,y,u,v)=target
            if what=='confirm' and confirmed:return False
            safe(stop,'tap',str((x+u)//2),str((y+v)//2))
            status('Pool Quick Play',what)
            if what=='play':return not stop.wait(1)
            queued=True
            if what=='confirm':confirmed=True
        elif not queued and i>2:return False
        if stop.wait(.6):return False
    return False

def reached():
    path=ROOT/'calibration-progress.json'
    return path.exists() and json.loads(path.read_text()).get('fullTable',{}).get('passed',False)

def session(games=3,batch=None):
    stop=threading.Event()
    def monitor():
        while not stop.wait(.05):
            if ctypes.windll.user32.GetAsyncKeyState(27)&0x8000 or (WATCHED and (ROOT/'overnight.stop').exists()):stop.set()
    threading.Thread(target=monitor,daemon=True).start()
    stop.watched=True
    if adb('get-serialno').strip()!=b'eb582795':raise RuntimeError('Connect only the calibrated Realme.')
    if WATCHED:
        (ROOT/'overnight.beat').touch()
        if focus()!='com.plato.android':return
        preview=np.asarray(retry_read(capture,'com.plato.android'))
        if finished(preview) and dismiss_result(stop):
            if game_over(np.asarray(retry_read(capture,'com.plato.android'))):safe(stop,'keyevent','4')
            if stop.wait(1):return
        elif game_over(preview):
            safe(stop,'keyevent','4')
            if stop.wait(1):return
    i=0
    while games is None or i<games:
        if batch and batch.full():return
        if games is None and not batch and reached():
            status('Calibration goal reached.');return
        if not queue_game(stop):
            status('No verified Quick Play. Open Pool > Games.');return
        i+=1
        status('Game',i,'of',games or 'calibration session')
        try:result=play(stop=stop,batch=batch)
        except (TimeoutError,RuntimeError) as e:
            from runner import failure
            failure(ROOT)
            status(str(e));result=None
        if stop.is_set() or i==games or (batch and batch.full()) or (games is None and not batch and reached()):return
        if result!='complete' and not finished(np.asarray(retry_read(capture,'com.plato.android'))):return
        try:closed=dismiss_result(stop)
        except (OSError,ValueError):
            # A new match can open while the result hierarchy is changing.
            im=np.asarray(retry_read(capture,'com.plato.android'))
            if has_table(im) and not game_over(im) and not finished(im):continue
            raise
        if not closed:
            im=np.asarray(retry_read(capture,'com.plato.android'))
            if has_table(im) and not game_over(im) and not finished(im):continue
            return
        im=np.asarray(retry_read(capture,'com.plato.android'))
        if game_over(im):
            safe(stop,'keyevent','4')
        elif has_table(im) and finished(im):return
        if stop.wait(1):return

if __name__=='__main__':
    from runner import run
    sys.exit(run(lambda: session(None if '--calibrate' in sys.argv else 3)))
