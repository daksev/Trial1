"""One controller for all Pool phone modes. The OS releases locks on exit."""
import datetime
import errno
import json
import msvcrt
import os
from pathlib import Path
import traceback

ROOT = Path(__file__).resolve().parent

def failure(root):
    path = root / 'pool-errors.log'
    try:
        with path.open('a', encoding='utf-8') as out:
            print(datetime.datetime.now().isoformat(), 'PID', os.getpid(), file=out)
            traceback.print_exc(file=out)
        print('Diagnostic log:', path)
    except OSError:
        traceback.print_exc()

def run(action, root=ROOT):
    try:
        with (root / 'pool.lock').open('a+b') as lock:
            lock.seek(0)
            try:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as exc:
                if exc.errno not in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
                    raise
                print('Pool is already running. No second controller was started.')
                print('Press Esc to stop the active player before switching modes.')
                try:
                    p=json.loads((root/'calibration-progress.json').read_text(encoding='utf-8'))
                    print('Saved calibration shots:',p['n'])
                    print('Dashboard:',root.parent/'Pool Accuracy.html')
                except (OSError,ValueError,KeyError,TypeError):
                    pass
                return 0
            print('Pool controller started. PID',os.getpid(),'- Esc stops play.')
            action()
            print('Pool controller stopped.')
            return 0
    except KeyboardInterrupt:
        print('Pool stopped by user.')
        return 0
    except Exception as exc:
        print('Pool stopped:',type(exc).__name__,str(exc))
        failure(root)
        return 1
