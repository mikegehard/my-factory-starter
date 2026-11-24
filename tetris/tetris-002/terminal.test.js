const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const { startSession } = require('./terminal');

function openSession(isRaw = false, options = {}) {
  const stdin = new PassThrough();
  stdin.isTTY = true;
  stdin.isRaw = isRaw;
  const rawModes = [];
  stdin.setRawMode = (mode) => {
    rawModes.push(mode);
    stdin.isRaw = mode;
  };
  const signals = new EventEmitter();
  const stdout = new PassThrough();
  const close = startSession({ stdin, stdout, signals, ...options });
  assert.equal(stdout.read().toString(), 'Tetris\nPress Q to quit.\n');
  assert.deepEqual(rawModes, [true]);
  return { stdin, signals, close, rawModes };
}

function assertClosed({ stdin, signals }, exitCode) {
  assert.equal(signals.exitCode, exitCode);
  assert.equal(stdin.isPaused(), true);
  assert.equal(stdin.listenerCount('keypress'), 0);
  assert.equal(stdin.listenerCount('end'), 0);
  assert.equal(signals.listenerCount('SIGINT'), 0);
  assert.equal(signals.listenerCount('SIGTERM'), 0);
}

test('importing the terminal does not start the CLI', () => {
  const result = spawnSync(process.execPath, ['-e', 'require(process.argv[1])', require.resolve('./terminal')], {
    encoding: 'utf8',
    timeout: 3000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
});

test('Q restores the original raw mode and closes only once', () => {
  const session = openSession();
  session.stdin.write('Q');
  assertClosed(session, undefined);
  session.close();
  assert.deepEqual(session.rawModes, [true, false]);
});

for (const [name, exitCode, stop] of [
  ['Ctrl+C', 130, ({ stdin }) => stdin.write('\x03')],
  ['SIGINT', 130, ({ signals }) => signals.emit('SIGINT')],
  ['SIGTERM', 143, ({ signals }) => signals.emit('SIGTERM')],
]) {
  test(`${name} restores raw mode and sets exit code ${exitCode}`, () => {
    const session = openSession(name === 'SIGTERM');
    stop(session);
    assert.deepEqual(session.rawModes, [true, name === 'SIGTERM']);
    assertClosed(session, exitCode);
  });
}

test('keyboard controls and gravity dispatch gameplay actions; game over and quit stop gravity', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const actions = [];
  const updates = [];
  const game = {
    gameOver: false,
    dispatch(action) {
      actions.push(action);
      if (action === 'drop') this.gameOver = true;
      return true;
    },
  };
  const options = { game, onUpdate: (state) => updates.push(state.gameOver) };
  const session = openSession(false, options);
  t.after(session.close);
  t.mock.timers.tick(500);
  for (const key of ['\x1b[D', '\x1b[C', '\x1b[B', '\x1b[A', ' ']) session.stdin.write(key);
  t.mock.timers.tick(1000);
  assert.deepEqual(actions, ['tick', 'left', 'right', 'down', 'rotate', 'drop']);
  assert.deepEqual(updates, [false, false, false, false, false, false, true]);
  session.stdin.write('q');
  assertClosed(session, undefined);

  game.gameOver = false;
  const second = openSession(false, options);
  t.after(second.close);
  second.stdin.write('q');
  t.mock.timers.tick(500);
  assert.equal(actions.length, 6);
});

test('EOF restores raw mode and closes the session', async () => {
  const session = openSession();
  const ended = once(session.stdin, 'end');
  session.stdin.end();
  await ended;
  assert.deepEqual(session.rawModes, [true, false]);
  assertClosed(session, undefined);
});
