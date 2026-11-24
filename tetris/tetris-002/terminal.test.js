const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const { startSession } = require('./terminal');

function openSession(isRaw = false) {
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
  const close = startSession({ stdin, stdout, signals });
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

test('EOF restores raw mode and closes the session', async () => {
  const session = openSession();
  const ended = once(session.stdin, 'end');
  session.stdin.end();
  await ended;
  assert.deepEqual(session.rawModes, [true, false]);
  assertClosed(session, undefined);
});
