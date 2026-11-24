const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const { startSession } = require('./terminal');
const { createGame } = require('./engine');

function readFrame(stdout) {
  const output = stdout.read().toString();
  assert.ok(output.startsWith('\x1b[H\x1b[2J'));
  const rows = output.slice('\x1b[H\x1b[2J'.length).split('\n');
  assert.equal(rows.length, 24);
  assert.ok(rows.every((row) => row.length > 0 && row.length < 80));
  return rows;
}

function openSession(t, isRaw = false, options = {}) {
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
  stdout.isTTY = true;
  const close = startSession({ stdin, stdout, signals, ...options });
  t.after(close);
  const firstFrame = readFrame(stdout);
  assert.deepEqual(rawModes, [true]);
  return { stdin, stdout, signals, close, rawModes, firstFrame };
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

test('Q restores the original raw mode and closes only once', (t) => {
  const session = openSession(t);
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
  test(`${name} restores raw mode and sets exit code ${exitCode}`, (t) => {
    const session = openSession(t, name === 'SIGTERM');
    stop(session);
    assert.deepEqual(session.rawModes, [true, name === 'SIGTERM']);
    assertClosed(session, exitCode);
  });
}

test('keyboard controls and gravity dispatch gameplay actions; game over and quit stop gravity', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const actions = [];
  const updates = [];
  const game = createGame();
  game.dispatch = (action) => {
    actions.push(action);
    if (action === 'drop') game.gameOver = true;
    return true;
  };
  const options = { game, onUpdate: (state) => updates.push(state.gameOver) };
  const session = openSession(t, false, options);
  assert.doesNotMatch(session.firstFrame[0], /Game over/);
  t.mock.timers.tick(500);
  readFrame(session.stdout);
  for (const key of ['\x1b[D', '\x1b[C', '\x1b[B', '\x1b[A']) {
    session.stdin.write(key);
    readFrame(session.stdout);
  }
  session.stdin.write(' ');
  assert.match(readFrame(session.stdout)[0], /Game over!/);
  t.mock.timers.tick(1000);
  assert.equal(session.stdout.read(), null);
  assert.deepEqual(actions, ['tick', 'left', 'right', 'down', 'rotate', 'drop']);
  assert.deepEqual(updates, [false, false, false, false, false, false, true]);
  session.stdin.write('q');
  assertClosed(session, undefined);

  game.gameOver = false;
  const second = openSession(t, false, options);
  second.stdin.write('q');
  t.mock.timers.tick(500);
  assert.equal(actions.length, 6);
});

test('EOF restores raw mode and closes the session', async (t) => {
  const session = openSession(t);
  const ended = once(session.stdin, 'end');
  session.stdin.end();
  await ended;
  assert.deepEqual(session.rawModes, [true, false]);
  assertClosed(session, undefined);
});
