"""Temporary Windows sleep veto and USB-only phone keep-awake lease."""
import subprocess as sp
import ctypes
import time

ADB=['adb','-s','eb582795']
FLAGS=sp.CREATE_NO_WINDOW

def shell(cmd):
    return sp.check_output(ADB+['shell',cmd],timeout=7,creationflags=FLAGS,stderr=sp.PIPE).decode().strip()

# The device restores its own setting on EOF, timeout or a lost ADB shell.
LEASE="""
key=stay_on_while_plugged_in
old=$(settings get global $key)
case "$old" in null) value=2;; ''|*[!0-9]*) exit 2;; *) value=$((old | 2));; esac
restore() {
 if [ "$(settings get global $key)" = "$value" ] && [ "$old" != "$value" ]; then
  if [ "$old" = null ]; then settings delete global $key; else settings put global $key "$old"; fi
 fi
}
trap restore EXIT
trap 'exit 0' HUP TERM INT
settings put global $key "$value" || exit 3
[ "$(settings get global $key)" = "$value" ] || exit 4
while read -r -t 60 msg && [ "$msg" = pulse ]; do :; done
"""

def windows(active):
    # Keep Windows running, allow the monitor to turn off normally.
    if not ctypes.windll.kernel32.SetThreadExecutionState(ctypes.c_uint(0x80000001 if active else 0x80000000)):
        raise ctypes.WinError()

class PhoneLease:
    def __init__(self):
        self.proc=None
    def pulse(self):
        if self.proc is None or self.proc.poll() is not None:
            self.proc=sp.Popen(ADB+['shell','-T',LEASE],stdin=sp.PIPE,creationflags=FLAGS)
            time.sleep(.65)
            if 'mStayOn=true' not in shell('dumpsys power | grep mStayOn='):
                self.close()
                raise OSError('Phone keep-awake not confirmed. Check USB power.')
        self.proc.stdin.write(b'pulse\n')
        self.proc.stdin.flush()
    def close(self):
        if self.proc:
            try:self.proc.stdin.close()
            except OSError:pass
            try:self.proc.wait(timeout=5)
            except sp.TimeoutExpired:self.proc.terminate()
            self.proc=None
