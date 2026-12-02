#!/usr/bin/env python3
"""External machines for the homework examples; never part of the factory."""
import json
import os
from pathlib import Path
import subprocess
import sys

sys.stdin.read()  # pi also waits for EOF on piped input.
prompt = sys.argv[-1]
role = prompt.splitlines()[0].removeprefix('Machine: ')
assert role in ('planner', 'doer', 'validator'), f'Unknown machine: {role}'
log = Path(os.environ['AGENT_CALLS'])
previous = [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []
folder = Path(os.environ.get('PI_CODING_AGENT_DIR') or os.environ.get('CLAUDE_CONFIG_DIR') or os.environ.get('CODEX_HOME'))
assert '--provider' not in sys.argv or '--model' in sys.argv
assert '--no-context-files' in sys.argv and '--no-session' in sys.argv
assert Path(sys.argv[sys.argv.index('--append-system-prompt') + 1]) == folder / 'AGENTS.md'
instructions = Path(sys.argv[sys.argv.index('--append-system-prompt') + 1]).read_text()
with log.open('a') as stream:
    stream.write(json.dumps({'role': role, 'harness': Path(sys.argv[0]).name, 'prompt': prompt, 'instructions': instructions, 'config': str(folder), 'login': (folder / 'auth.json').exists(), 'api_key': bool(os.environ.get('ANTHROPIC_API_KEY')), 'args': sys.argv[1:]}) + '\n')

plan = Path('.factory/plan.md')
prose = os.environ.get('PROSE_PLAN') == 'yes'

def pending():
    if prose:
        text = plan.read_text()
        return [task for task in ('alpha', 'beta') if f'{task} is waiting' in text]
    return [line[6:] for line in plan.read_text().splitlines() if line.startswith('- [ ] ')]

def result(**fields):
    print(json.dumps(fields))

if role == 'planner':
    if not plan.exists():
        plan.parent.mkdir(parents=True, exist_ok=True)
        plan.write_text('alpha is waiting; beta is waiting.\n' if prose else '- [ ] alpha\n- [ ] beta\n')
    elif 'Phase: complete' in prompt:
        task = pending()[0]
        product = os.environ.get('PRODUCT_FILE', f'{task}.txt')
        committed = subprocess.run(['git', 'show', f'HEAD:./{product}'], text=True, capture_output=True, check=True)
        assert committed.stdout == Path(product).read_text(), 'Planner called before work was committed'
        if prose:
            plan.write_text(plan.read_text().replace(f'{task} is waiting', f'{task} is finished'))
        else:
            plan.write_text(plan.read_text().replace(f'- [ ] {task}', f'- [x] {task}', 1))
    result(complete=not pending())
elif role == 'doer':
    assert os.environ.get('DOER_BEHAVIOR') == 'next'
    if os.environ.get('DOER_UNAVAILABLE') == 'yes':
        sys.exit(127)
    task = pending()[0]
    product = Path(os.environ.get('PRODUCT_FILE', f'{task}.txt'))
    product.write_text(f'Work for {task}\n')
    findings = json.loads(prompt.split('Findings:\n', 1)[1]) if 'Findings:\n' in prompt else []
    if findings:
        lines = plan.read_text().splitlines()
        parent = lines.index(f'- [ ] {task}')
        for finding in findings:
            subtask = f'  - [x] {finding}'
            if subtask not in lines:
                lines.insert(parent + 1, subtask)
        plan.write_text('\n'.join(lines) + '\n')
    result(task=task)
else:
    if os.environ.get('PROSE_ONLY') == 'yes':
        print('I reviewed the work but have no JSON result.')
        sys.exit(0)
    count = sum(call['role'] == 'validator' for call in previous)
    satisfied = os.environ.get('VALIDATION') != 'never' and not (os.environ.get('VALIDATION') == 'retry' and count == 0)
    if os.environ.get('AGENT_CHAT'):
        print('{"satisfied": false, "findings": ["obsolete finding"]}')
        print(os.environ['AGENT_CHAT'])
    findings = json.loads(os.environ.get('VALIDATOR_FINDINGS', '["Clock cannot be controlled in tests."]'))
    if os.environ.get('NUMBER_FINDINGS') == 'yes':
        findings = [f'{finding} (review {count + 1})' for finding in findings]
    result(satisfied=satisfied, findings=[] if satisfied else findings)
