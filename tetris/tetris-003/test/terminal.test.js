const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough, Writable } = require('node:stream');
const test = require('node:test');
const { Game } = require('../src/game');
const { play, render } = require('../src/terminal');

test('renders active and settled pieces, score and controls in 24 rows', () => {
  const game = new Game({ random: () => 0 });
  game.board[19][0] = 'Z';
  game.score = 100;
  game.lines = 1;
  const rows = render(game).split('\r\n');
  assert.equal(rows.length, 24);
  assert.equal(rows[0], '+--------------------+');
  assert.equal(rows[2], '|      IIIIIIII      |');
  assert.match(rows[20], /^\|ZZ/);
  assert.equal(rows[21], rows[0]);
  assert.equal(rows[22], 'Score: 100  Lines: 1');
  assert.match(rows[23], /Space: hard drop  Q: quit$/);
  assert.ok(game.board[1].every(cell => cell === null));
});

test('shows game over without adding a row or wrapping in an 80-column terminal', () => {
  const game = new Game({ random: () => 0 });
  while (!game.gameOver) game.hardDrop();
  const rows = render(game, 80).split('\r\n');
  assert.equal(rows.length, 24);
  assert.match(rows[22], /^Game over!  Score: \d+  Lines: \d+$/);
  assert.ok(rows.every(row => row.length <= 80));
});

test('reports a non-TTY on the injected stderr and sets exit code 1', () => {
  for (const [inputTTY, outputTTY] of [[false, true], [true, false]]) {
    const stderr = new PassThrough();
    const terminal = { stdin: { isTTY: inputTTY }, stdout: { isTTY: outputTTY }, stderr };

    play({ terminal });

    assert.equal(stderr.read()?.toString(), 'Tetris needs an interactive terminal.\n');
    assert.equal(terminal.exitCode, 1);
  }
});

function startSession(wasRaw = false, game = new Game({ random: () => 0 })) {
  const frames = [];
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    isRaw: wasRaw,
    setRawMode(value) { this.isRaw = value; },
  });
  const stdout = Object.assign(new Writable({
    write(chunk, _, done) {
      frames.push(chunk.toString());
      done();
    },
  }), { isTTY: true, columns: 80 });
  const terminal = Object.assign(new EventEmitter(), { stdin, stdout });
  const intervals = new Map();
  const clock = {
    setInterval(callback, delay) {
      assert.equal(delay, 500);
      const id = Symbol();
      intervals.set(id, callback);
      return id;
    },
    clearInterval(id) { intervals.delete(id); },
    tick() { for (const callback of intervals.values()) callback(); },
  };
  play({ terminal, clock, game });
  return { terminal, game, clock, frames };
}

test('dispatches terminal keys, stops gravity at game over, and restores the terminal on quit', () => {
  const { terminal, game, clock, frames } = startSession();
  const { stdin, stdout } = terminal;
  assert.equal(stdin.isRaw, true);
  const { x, y, shape } = game.active;
  stdin.write('\x1b[D');
  assert.equal(game.active.x, x - 1);
  stdin.write('\x1b[C');
  assert.equal(game.active.x, x);
  stdin.write('\x1b[A');
  assert.notDeepEqual(game.active.shape, shape);
  stdin.write('\x1b[B');
  assert.equal(game.active.y, y + 1);
  clock.tick();
  assert.equal(game.active.y, y + 2);
  stdin.write(' ');
  assert.notEqual(game.active.type, 'I');
  assert.ok(game.score > 1);

  for (let i = 0; i < 20 && !game.gameOver; i++) stdin.write(' ');
  assert.equal(game.gameOver, true);
  assert.match(frames.at(-1), /Game over!/);
  const frameCount = frames.length;
  clock.tick();
  stdin.write('\x1b[D');
  assert.equal(frames.length, frameCount);

  stdin.write('q');
  assert.equal(terminal.exitCode, 0);
  assert.equal(stdin.isRaw, false);
  assert.equal(stdin.isPaused(), true);
  assert.equal(stdin.listenerCount('keypress'), 0);
  assert.equal(stdout.listenerCount('resize'), 0);
  assert.equal(terminal.listenerCount('exit'), 0);
  assert.equal(frames.at(-1), '\x1b[?25h\x1b[?1049l');
});

test('quitting during play cancels gravity and preserves an already raw terminal', () => {
  const { terminal, game, clock, frames } = startSession(true);
  assert.equal(game.gameOver, false);
  terminal.stdin.write('q');
  assert.equal(terminal.exitCode, 0);
  assert.equal(terminal.stdin.isRaw, true);
  const frameCount = frames.length;
  clock.tick();
  assert.equal(frames.length, frameCount);
});

test('does not start gravity when the game is already over', () => {
  const game = new Game({ random: () => 0 });
  while (!game.gameOver) game.hardDrop();
  const { terminal, clock, frames } = startSession(false, game);
  assert.match(frames.at(-1), /Game over!/);
  const frameCount = frames.length;
  clock.tick();
  assert.equal(frames.length, frameCount);
  terminal.stdin.write('q');
});

test('restores the terminal and cancels gravity on Ctrl-C or SIGTERM', () => {
  for (const [interrupt, exitCode] of [
    [terminal => terminal.stdin.write('\x03'), 130],
    [terminal => terminal.emit('SIGTERM'), 143],
  ]) {
    const { terminal, clock, frames } = startSession();
    interrupt(terminal);
    assert.equal(terminal.exitCode, exitCode);
    assert.equal(terminal.stdin.isRaw, false);
    assert.equal(terminal.stdin.isPaused(), true);
    assert.equal(frames.at(-1), '\x1b[?25h\x1b[?1049l');
    const frameCount = frames.length;
    clock.tick();
    assert.equal(frames.length, frameCount);
  }
});
