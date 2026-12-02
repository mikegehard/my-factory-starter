#!/usr/bin/env python3
"""Launch a generated game in a 24-row terminal and capture its live display."""
import fcntl
import json
import os
import pty
import select
import signal
import struct
import subprocess
import sys
import termios
import time

master, slave = pty.openpty()
fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack('HHHH', 24, 80, 0, 0))
process = subprocess.Popen(sys.argv[1:], stdin=slave, stdout=slave, stderr=slave,
                           env={**os.environ, 'TERM': 'xterm-256color'}, start_new_session=True)
os.close(slave)
output = bytearray()
def collect(seconds):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        if select.select([master], [], [], 0.1)[0]:
            try:
                data = os.read(master, 65536)
                if not data:
                    break
                output.extend(data)
            except OSError:
                break
try:
    collect(4)
    alive = process.poll() is None
    os.write(master, b'\x1b[D\x1b[C\x1b[B ')
    collect(2)
    print(json.dumps(dict(alive=alive, transcript=output.decode(errors='replace'))))
finally:
    if process.poll() is None:
        os.killpg(process.pid, signal.SIGTERM)
    process.wait()
    os.close(master)
