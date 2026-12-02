#!/usr/bin/env python3
"""Observe real pi calls without changing their prompts, tools, or responses."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

def snapshot():
    return {str(p): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in Path('.').rglob('*') if p.is_file() and '.git' not in p.parts}

prompt = sys.argv[-1]
role = prompt.splitlines()[0].removeprefix('Machine: ')
stdin = sys.stdin.read()
for attempt in range(3):
    before = snapshot()
    result = subprocess.run([os.environ['REAL_PI'], *sys.argv[1:]],
                            input=stdin, text=True, capture_output=True)
    record = dict(role=role, prompt=prompt, answer=result.stdout, stderr=result.stderr,
                  before=before, after=snapshot(), exit_code=result.returncode, attempt=attempt + 1)
    with Path(os.environ['AGENT_CALLS']).open('a') as stream:
        stream.write(json.dumps(record) + '\n')
    transient = any(error in result.stderr for error in
                    ('UND_ERR_SOCKET', 'ECONNRESET', 'ETIMEDOUT', 'fetch failed'))
    if result.returncode == 0 or not transient or attempt == 2:
        break
    print(f"Retrying {role} after a transient connection failure (attempt {attempt + 1}).", file=sys.stderr)
    time.sleep(attempt + 1)
sys.stdout.write(result.stdout)
sys.stderr.write(result.stderr)
sys.exit(result.returncode)
