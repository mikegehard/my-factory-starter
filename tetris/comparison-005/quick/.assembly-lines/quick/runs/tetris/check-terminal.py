"""Run from the project root on a POSIX host with Python 3."""
import errno
import fcntl
import os
import pty
import re
import select
import struct
import subprocess
import termios
import time
from pathlib import Path

RUN = Path(__file__).resolve().parent
ESC = b"\x1b["
FRAME = re.compile(re.escape(ESC + b"H") + b"(.*?)" + re.escape(ESC + b"J"), re.S)


def check(columns):
    master, slave = pty.openpty()
    fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 24, columns, 0, 0))
    original_mode = termios.tcgetattr(slave)
    process = subprocess.Popen(["npm", "start"], stdin=slave, stdout=slave,
                               stderr=slave, start_new_session=True)
    output = bytearray()

    def pump(timeout):
        if select.select([master], [], [], timeout)[0]:
            try:
                output.extend(os.read(master, 65536))
            except OSError as error:
                if error.errno != errno.EIO:
                    raise

    def wait_for(predicate, timeout=10):
        deadline = time.monotonic() + timeout
        while not predicate():
            assert time.monotonic() < deadline, bytes(output)
            pump(0.1)
            if process.poll() is not None:
                pump(0)
                assert predicate(), bytes(output)

    def frames():
        return FRAME.findall(output)

    def verify_rows(frame):
        # Some PTYs add a CR before LF on output; either form advances one row.
        lines = re.split(rb"\r+\n", frame)
        assert len(lines) == 24, lines
        assert all(line.endswith(ESC + b"K") for line in lines), lines
        rows = [line[:-3] for line in lines]
        assert all(len(row) < columns and row.isascii() and not re.search(rb"[\x00-\x1f]", row)
                   for row in rows), rows
        assert rows[1] == rows[22] == b"+--------------------+", rows
        assert all(re.fullmatch(rb"\|(?:  |\[\]|##){10}\|", row) for row in rows[2:22]), rows
        assert re.fullmatch(rb"(?:Game Over  )?Score: \d+(?:  Lines: \d+)?", rows[0]), rows
        if columns == 80:
            assert b"Lines:" in rows[0], rows
        assert b"Q" in rows[23], rows

    try:
        wait_for(frames)
        assert ESC + b"?1049h" in output and ESC + b"?25l" in output
        initial = frames()[0]
        assert initial.startswith(b"Score: 0") and initial.count(b"[]") == 4
        assert not termios.tcgetattr(slave)[3] & termios.ICANON
        # Drop in the center repeatedly to stack pieces into the spawn area.
        for _ in range(24):
            count = len(frames())
            os.write(master, b" ")
            wait_for(lambda: len(frames()) > count)
            if frames()[-1].startswith(b"Game Over"):
                break
        assert frames()[-1].startswith(b"Game Over"), bytes(output)
        assert b"[]" not in frames()[-1] and b"##" in frames()[-1]
        for frame in frames():
            verify_rows(frame)
        os.write(master, b"q")
        wait_for(lambda: ESC + b"?25h" in output and ESC + b"?1049l" in output)
        assert process.wait(timeout=5) == 0
        assert termios.tcgetattr(slave) == original_mode
        print(f"{columns}x24: {len(frames())} frames fit without wrapping, including game over; Q restored the terminal")
    finally:
        if process.poll() is None:
            os.killpg(process.pid, 9)
            process.wait()
        (RUN / f"terminal-{columns}x24.ansi").write_bytes(output)
        os.close(master)
        os.close(slave)


if __name__ == "__main__":
    check(80)
    check(23)
