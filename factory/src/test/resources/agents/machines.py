#!/usr/bin/env python3
"""External machines for the homework examples; never part of the factory."""
import atexit
import json
import os
from pathlib import Path
import subprocess
import sys

sys.stdin.read()  # pi also waits for EOF on piped input.
prompt = sys.argv[-1]
role = prompt.splitlines()[0].removeprefix('Machine: ')
assert role in ('planner', 'doer', 'validator', 'plan-updater'), f'Unknown machine: {role}'
log = Path(os.environ['AGENT_CALLS'])
previous = [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []
folder = Path(os.environ.get('PI_CODING_AGENT_DIR') or os.environ.get('CLAUDE_CONFIG_DIR') or os.environ.get('CODEX_HOME'))
assert '--provider' not in sys.argv or '--model' in sys.argv
assert '--no-context-files' in sys.argv and '--no-session' in sys.argv
assert Path(sys.argv[sys.argv.index('--append-system-prompt') + 1]) == folder / 'AGENTS.md'
instructions = Path(sys.argv[sys.argv.index('--append-system-prompt') + 1]).read_text()
run = Path(prompt.split('Run folder: ', 1)[1].splitlines()[0])
plan = run / 'plan.md'
call = {'role': role, 'harness': Path(sys.argv[0]).name, 'prompt': prompt, 'instructions': instructions, 'config': str(folder), 'login': (folder / 'auth.json').exists(), 'api_key': bool(os.environ.get('ANTHROPIC_API_KEY')), 'args': sys.argv[1:], 'plan_before': plan.read_text() if plan.exists() else None}

def record_call():
    call['plan_after'] = plan.read_text() if plan.exists() else None
    with log.open('a') as stream:
        stream.write(json.dumps(call) + '\n')

atexit.register(record_call)
prose = os.environ.get('PROSE_PLAN') == 'yes'

def pending():
    if prose:
        text = plan.read_text()
        return [task for task in ('alpha', 'beta') if f'{task} is waiting' in text]
    return [line[6:] for line in plan.read_text().splitlines() if line.startswith('- [ ] ')]

def result(**fields):
    print(json.dumps(fields))

if role == 'planner':
    if 'PLANNER_RESULT' in os.environ:
        print(os.environ['PLANNER_RESULT'])
        sys.exit(0)
    if not plan.exists():
        plan.parent.mkdir(parents=True, exist_ok=True)
        plan.write_text('alpha is waiting; beta is waiting.\n' if prose else '- [ ] alpha\n- [ ] beta\n')
    if 'The previous task has been committed.' in prompt and pending():
        task = pending()[0]
        product = os.environ.get('PRODUCT_FILE', f'{task}.txt')
        subprocess.run(['git', 'show', f'HEAD:./{product}'], check=True, capture_output=True)
        if prose:
            plan.write_text(plan.read_text().replace(f'{task} is waiting', f'{task} is finished'))
        else:
            lines = plan.read_text().splitlines()
            parent = lines.index(f'- [ ] {task}')
            lines[parent] = f'- [x] {task}'
            for index in range(parent + 1, len(lines)):
                if lines[index].startswith('- ['): break
                lines[index] = lines[index].replace('- [ ]', '- [x]', 1)
            plan.write_text('\n'.join(lines) + '\n')
    result(complete=not pending())
elif role == 'plan-updater':
    if 'PLAN_UPDATER_RESULT' in os.environ:
        print(os.environ['PLAN_UPDATER_RESULT'])
        sys.exit(0)
    validation = json.loads(prompt.split('Validation: ', 1)[1].splitlines()[0])
    if validation['satisfied']:
        task = pending()[0]
        product = os.environ.get('PRODUCT_FILE', f'{task}.txt')
        committed = subprocess.run(['git', 'show', f'HEAD:./{product}'], text=True, capture_output=True, check=True)
        call['work_committed'] = committed.stdout == Path(product).read_text()
        assert call['work_committed'], 'Plan updater called before work was committed'
        if prose:
            plan.write_text(plan.read_text().replace(f'{task} is waiting', f'{task} is finished'))
        else:
            lines = plan.read_text().splitlines()
            parent = lines.index(f'- [ ] {task}')
            lines[parent] = f'- [x] {task}'
            for index in range(parent + 1, len(lines)):
                if lines[index].startswith('- ['): break
                lines[index] = lines[index].replace('- [ ]', '- [x]', 1)
            plan.write_text('\n'.join(lines) + '\n')
    else:
        assert not prose, 'Feedback prose fixture is not configured'
        task = pending()[0]
        lines = plan.read_text().splitlines()
        parent = lines.index(f'- [ ] {task}')
        for finding in validation['findings']:
            if not any(line.strip()[6:] == finding for line in lines[parent + 1:] if line.startswith('  - [')):
                lines.insert(parent + 1, f'  - [ ] {finding}')
        plan.write_text('\n'.join(lines) + '\n')
    result(recorded=True)
elif role == 'doer':
    assert os.environ.get('DOER_BEHAVIOR') == 'next'
    if os.environ.get('DOER_UNAVAILABLE') == 'yes':
        sys.exit(127)
    task = pending()[0]
    product = Path(os.environ.get('PRODUCT_FILE', f'{task}.txt'))
    if 'plan-updater' not in (run.parent.parent / 'assembly-line.dot').read_text() and not prose:
        findings = json.loads(prompt.split('Findings:\n', 1)[1])
        lines = plan.read_text().splitlines()
        parent = lines.index(f'- [ ] {task}')
        for finding in findings:
            if f'  - [ ] {finding}' not in lines:
                lines.insert(parent + 1, f'  - [ ] {finding}')
        plan.write_text('\n'.join(lines) + '\n')
    lines = plan.read_text().splitlines()
    subtasks = []
    if not prose:
        parent = lines.index(f'- [ ] {task}')
        for line in lines[parent + 1:]:
            if line.startswith('- ['): break
            if line.startswith('  - [ ] '): subtasks.append(line[8:])
    product.write_text(f'Work for {task}\n' + ''.join(f'Resolved: {finding}\n' for finding in subtasks))
    result(task=task)
else:
    if 'VALIDATOR_RESULT' in os.environ:
        print(os.environ['VALIDATOR_RESULT'])
        sys.exit(0)
    if os.environ.get('PROSE_ONLY') == 'yes':
        print('I reviewed the work but have no JSON result.')
        sys.exit(0)
    count = sum(call['role'] == 'validator' for call in previous)
    satisfied = os.environ.get('VALIDATION') != 'never' and not (os.environ.get('VALIDATION') == 'retry' and count == 0)
    if 'REJECTIONS_PER_TASK' in os.environ:
        task = pending()[0]
        count_for_task = sum(c['role'] == 'validator' and
                             next((line[6:] for line in (c['plan_before'] or '').splitlines()
                                   if line.startswith('- [ ] ')), None) == task for c in previous)
        satisfied = count_for_task >= int(os.environ['REJECTIONS_PER_TASK'])
    if os.environ.get('AGENT_CHAT'):
        print('{"satisfied": false, "findings": ["obsolete finding"]}')
        print(os.environ['AGENT_CHAT'])
    findings = json.loads(os.environ.get('VALIDATOR_FINDINGS', '["Clock cannot be controlled in tests."]'))
    if os.environ.get('NUMBER_FINDINGS') == 'yes':
        findings = [f'{finding} (review {count + 1})' for finding in findings]
    result(satisfied=satisfied, findings=[] if satisfied else findings)
