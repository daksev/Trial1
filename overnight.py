"""Supervise local Pool calibration. No inputs to other apps or lock screens."""
from awake import PhoneLease,shell,windows,FLAGS
import os,sys,ctypes,subprocess as sp,threading,time,json,msvcrt
from pathlib import Path
from collections import deque
ROOT=Path(__file__).resolve().parent
STOP=ROOT/'overnight.stop'
BEAT=ROOT/'overnight.beat'
APP='com.plato.android'
STOPPING=threading.Event()
CHECK="""dumpsys window displays | grep mCurrentFocus
dumpsys window policy | grep -E '^ +showing='
dumpsys power | grep -E 'mWakefulness=|mStayOn='
dumpsys activity activities | grep topResumedActivity | head -1
dumpsys window windows | grep -A42 'Window #.* NotificationShade}' | grep -m1 'isOnScreen='
echo pid=$(pidof com.plato.android)"""

def log(*args):
    msg=time.strftime('%Y-%m-%d %H:%M:%S ' )+' '.join(map(str,args))
    print(msg,flush=True)
    with (ROOT/'overnight.log').open('a',encoding='utf8') as f:print(msg,file=f)

def state(data):
    if 'showing=false' not in data or 'mWakefulness=Awake' not in data:return 'locked'
    if APP+'/' in data and ('NotificationShade' in data or 'isOnScreen=true' in data):return 'shade'
    focus=next((x for x in data.splitlines() if 'mCurrentFocus=Window' in x),'')
    if APP+'/' in focus:return 'pool'
    if 'com.android.launcher/' in focus and data.strip().endswith('pid='):return 'crash'
    return 'away'

def confirm(expected):
    try:return state(shell(CHECK))==expected and not STOPPING.is_set()
    except (OSError,sp.SubprocessError):return False

def done():
    try:return json.loads((ROOT/'calibration-progress.json').read_text())['fullTable']['passed']
    except (OSError,ValueError,KeyError):return False

def watch():
    while not STOPPING.wait(.04):
        if STOP.exists() or ctypes.windll.user32.GetAsyncKeyState(27)&0x8000:
            STOPPING.set()
            return

def occupied():
    with (ROOT/'pool.lock').open('a+b') as f:
        f.seek(0)
        try:msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
        except PermissionError:return True
        return False

def launch():
    BEAT.touch()
    env=dict(os.environ,POOL_WATCHED='1',PYTHONIOENCODING='utf-8')
    with (ROOT/'overnight-player.log').open('ab') as out:
        return sp.Popen([sys.executable,'-u','session.py','--calibrate'],cwd=ROOT,
            stdout=out,stderr=sp.STDOUT,env=env,creationflags=FLAGS)

def supervise(attach=False):
    if occupied() and not attach:
        log('Pool already running. Press Esc before switching modes.');return
    if attach and not occupied():attach=False
    STOP.unlink(missing_ok=True)
    threading.Thread(target=watch,daemon=True).start()
    phone=PhoneLease()
    child=None
    starts=deque()
    away=None
    collapsed=0
    crashed=0
    last=''
    windows(True)
    try:
        log('Windows sleep inhibited. Esc stops overnight mode.', 'Monitoring existing player.' if attach else '')
        while not STOPPING.is_set():
            running=occupied() if attach else child is not None and child.poll() is None
            if not running and done():
                log('Calibration goal reached.');break
            if not running and attach:
                attach=False
                log('Existing player ended.')
                if STOPPING.wait(3):break
            if child and not running:
                log('Player exit',child.returncode)
                child=None
                if STOPPING.wait(6):break
            try:
                raw=shell(CHECK)
                current=state(raw)
                if current in ('pool','shade'):
                    phone.pulse()
                elif current in ('locked','away'):
                    phone.close()
            except (OSError,sp.SubprocessError) as e:
                phone.close()
                current='offline'
            if current!=last:
                log('Phone state',current,'USB stay-awake verified' if current in ('pool','shade') else '')
                last=current
            if current=='pool':
                away=None
                crashed=0
                if not running:
                    now=time.monotonic()
                    while starts and now-starts[0]>900:starts.popleft()
                    if len(starts)>=5:
                        log('Repeated unsuccessful restarts. Waiting 5 minutes.')
                        STOPPING.wait(300);continue
                    if STOPPING.is_set() or done():break
                    if occupied():
                        log('Another controller took over.');break
                    child=launch()
                    starts.append(now)
                    log('Started calibration',child.pid)
                elif child and time.time()-BEAT.stat().st_mtime>240:
                    log('Unresponsive supervised player. Restarting.')
                    child.terminate()
                    child.wait(timeout=10)
            else:
                if away is None:away=time.monotonic()
                delay=time.monotonic()-away
                if current=='shade' and delay>=5 and time.monotonic()-collapsed>30:
                    if confirm('shade'):
                        try:shell('cmd statusbar collapse')
                        except (OSError,sp.SubprocessError):continue
                        log('Collapsed notification panel over Plato.')
                        collapsed=time.monotonic()
                elif current=='crash' and delay>=12 and not running and not crashed:
                    if confirm('crash'):
                        try:shell('am start -n com.plato.android/com.playchat.ui.activity.SplashActivity')
                        except (OSError,sp.SubprocessError):continue
                        log('Reopened Plato after process exit.')
                        crashed=1
                if delay> (900 if current=='offline' else 180):
                    log('Recovery timed out. No verified unlocked Plato screen.');break
            STOPPING.wait(3)
    finally:
        STOPPING.set()
        try:
            if child and child.poll() is None:
                STOP.touch()
                try:child.wait(timeout=18)
                except sp.TimeoutExpired:child.terminate()
        finally:
            windows(False)
            phone.close()
            log('Overnight mode stopped. Sleep requests released.')

def main():
    with (ROOT/'overnight.lock').open('a+b') as f:
        f.seek(0)
        try:msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
        except PermissionError:
            print('Overnight mode is already running. Esc stops it.');return
        supervise('--attach' in sys.argv)

if __name__=='__main__':main()
