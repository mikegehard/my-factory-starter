"""PTY smoke check; run from the project root with python3."""
import fcntl
import os
from pathlib import Path
import pty
import re
import select
import signal
import struct
import subprocess
import termios
import time


class Terminal:
    def __init__(self, columns):
        self.master, self.slave = pty.openpty()
        self.resize(columns)
        self.original = termios.tcgetattr(self.slave)
        logs = Path(__file__).resolve().parent / 'npm-logs'
        self.proc = subprocess.Popen(['npm', 'start'], stdin=self.slave,
                                     stdout=self.slave, stderr=self.slave,
                                     env={**os.environ, 'npm_config_logs_dir': str(logs)},
                                     start_new_session=True)
        self.pending = b''

    def __enter__(self):
        return self

    def __exit__(self, *_):
        if self.proc.poll() is None:
            os.killpg(self.proc.pid, signal.SIGKILL)
            self.proc.wait()
        os.close(self.master)
        os.close(self.slave)

    def resize(self, columns):
        fcntl.ioctl(self.slave, termios.TIOCSWINSZ, struct.pack('HHHH', 24, columns, 0, 0))

    def expect(self, pattern):
        until = time.monotonic() + 8
        while not (match := re.search(pattern, self.pending)):
            remaining = until - time.monotonic()
            assert remaining > 0 and select.select([self.master], [], [], remaining)[0], self.pending[-1000:]
            self.pending += os.read(self.master, 4096)
        result = self.pending[:match.end()]
        self.pending = self.pending[match.end():]
        return result

    def send(self, keys):
        os.write(self.master, keys)

    def check_exit(self, status):
        self.expect(rb'\x1b\[\?25h\x1b\[\?1049l')
        assert self.proc.wait(timeout=5) == status
        assert termios.tcgetattr(self.slave) == self.original


def frame_rows(output, columns):
    frame = output.rsplit(b'\x1b[2J', 1)[-1]
    rows = re.findall(rb'\x1b\[(\d+);1H([^\x1b]*)', frame)
    assert [int(row) for row, _ in rows] == list(range(1, 25)), rows
    assert all(len(text) <= columns for _, text in rows)
    return [text for _, text in rows]


with Terminal(80) as term:
    output = term.expect(rb'Q: quit')
    assert b'\x1b[?1049h\x1b[?25l' in output
    rows = frame_rows(output, 80)
    assert rows[0] == b'Score: 0  Lines: 0'
    after_tick = frame_rows(term.expect(rb'Q: quit'), 80)
    assert after_tick[0] == rows[0]
    assert after_tick[2] == b'|' + b' ' * 20 + b'|'
    assert after_tick[3:22] == rows[2:21], 'Expected the piece to descend one row'
    term.send(b'q')
    term.check_exit(0)
    print('PASS: npm start, 24-row opening frame, gravity, and quit during play')

with Terminal(80) as term:
    term.expect(rb'Q: quit')
    term.send(b'\x1b[B')
    term.expect(rb'Score: 1  Lines: 0')
    term.send(b'\x1b[D\x1b[C\x1b[A' + b' ' * 24)
    output = term.expect(rb'\x1b\[24;1HGame over! Q: quit')
    assert frame_rows(output, 80)[-1] == b'Game over! Q: quit'
    assert not term.pending and not select.select([term.master], [], [], 0.75)[0], 'Unexpected redraw after top-out'
    term.resize(60)
    os.killpg(term.proc.pid, signal.SIGWINCH)
    term.expect(rb'\x1b\[24;1HGame over! Q: quit')
    term.send(b'q')
    term.check_exit(0)
    print('PASS: gameplay, 24-row game over, gravity stops, resize, quit, and terminal restoration')

with Terminal(12) as term:
    output = term.expect(rb'<> v \^ Spc Q')
    frame_rows(output, 12)
    term.resize(8)
    os.killpg(term.proc.pid, signal.SIGWINCH)
    term.expect(rb'\x1b\[2J\x1b\[1;1HResize t')
    term.resize(22)
    os.killpg(term.proc.pid, signal.SIGWINCH)
    term.expect(rb'\x1b\[24;1H<> v \^ Spc Q')
    term.send(b'\x03')
    term.check_exit(130)
    print('PASS: 12-column frame, resize down and back, Ctrl+C and terminal restoration')
