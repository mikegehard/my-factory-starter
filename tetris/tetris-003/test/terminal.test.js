const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough, Writable } = require('node:stream');
const test = require('node:test');
const { Game } = require('../src/game');
const { play, render } = require('../src/terminal');

const stripColors = text => text.replace(/\x1b\[[\d;]+m/g, '');
const RESTORE_SCREEN = '\x1b[0m\x1b[?25h\x1b[?1049l';

test('renders active and settled pieces, score and controls in 24 rows', () => {
  const game = new Game({ random: () => 0 });
  game.board[19][0] = 'Z';
  game.score = 100;
  game.lines = 1;
  const frame = render(game);
  assert.match(frame, /\x1b\[96mIIIIIIII\x1b\[0m/);
  assert.match(frame, /\x1b\[91mZZ\x1b\[0m/);
  const rows = stripColors(frame).split('\r\n');
  assert.equal(rows.length, 24);
  assert.equal(rows[0], '+--------------------+    Next:');
  assert.equal(rows[2].slice(0, 22), '|      IIIIIIII      |');
  assert.match(rows[20], /^\|ZZ/);
  assert.equal(rows[21], '+--------------------+');
  assert.equal(rows[22], 'Score: 100  Lines: 1');
  assert.match(rows[23], /Space: hard drop  Q: quit$/);
  assert.ok(game.board[1].every(cell => cell === null));
});

test('gives each tetromino a distinct color and resets before drawing the border', () => {
  const game = new Game({ random: () => 0 });
  const pieces = 'IJLOSTZ';
  game.board[19].splice(0, pieces.length, ...pieces);
  const row = render(game).split('\r\n')[20];
  const runs = [...row.matchAll(/\x1b\[([\d;]+)m([A-Z]+)\x1b\[0m/g)];
  assert.deepEqual(runs.map(run => run[2]), [...pieces].map(piece => piece.repeat(2)));
  assert.equal(new Set(runs.map(run => run[1])).size, pieces.length);
  assert.ok(row.endsWith('\x1b[0m      |'));
});

test('draws the colored next shape beside the board and updates it after a lock', () => {
  const game = new Game({ random: () => 0 });
  const preview = () => render(game).split('\r\n').slice(0, 5).map((row, index) =>
    index === 0 ? row.slice(22) : row.slice(row.indexOf('|', 1) + 1));
  const z = ['    Next:', '  +--------+', '  | \x1b[91mZZZZ\x1b[0m   |', '  |   \x1b[91mZZZZ\x1b[0m |', '  +--------+'];
  assert.deepEqual(preview(), z);
  game.rotate();
  assert.deepEqual(preview(), z);
  game.hardDrop();
  assert.deepEqual(preview(), [z[0], z[1], '  |   \x1b[95mTT\x1b[0m   |', '  | \x1b[95mTTTTTT\x1b[0m |', z[4]]);
});

test('uses a compact preview when there is no room for a side panel', () => {
  const game = new Game({ random: () => 0 });
  for (let i = 0; i < 6; i++) {
    game.hardDrop();
    game.board.forEach(row => row.fill(null));
  }
  for (let columns = 12; columns <= 40; columns++) {
    const rows = stripColors(render(game, columns)).split('\r\n');
    assert.equal(rows.length, 24);
    assert.ok(rows.every(row => row.length <= columns), `frame wraps at ${columns} columns`);
    if (columns >= 20) {
      const width = columns >= 34 ? 8 : 4;
      assert.match(rows[0], /  +Next:$/);
      assert.ok(rows[2].endsWith(`|  |${'I'.repeat(width)}|`));
      assert.ok(rows[3].endsWith(`|  |${' '.repeat(width)}|`));
    } else {
      assert.match(rows[0], /^\+-*Next: I-*\+$/);
    }
  }
});

test('clips visible columns without cutting a color sequence', () => {
  const game = new Game({ random: () => 0 });
  game.board[19].fill('T');
  for (const columns of [5, 12, 22, 80]) {
    const rows = render(game, columns).split('\r\n');
    const visible = rows.map(stripColors);
    assert.equal(rows.length, 24);
    assert.ok(visible.every(row => row.length <= columns && !row.includes('\x1b')));
    assert.match(rows[20], /^\|\x1b\[95mT+\x1b\[0m\|?$/);
    assert.equal(visible[20].length, Math.min(columns, columns < 34 ? 12 : 22));
  }
});

test('shows game over without adding a row or wrapping in an 80-column terminal', () => {
  const game = new Game({ random: () => 0 });
  while (!game.gameOver) game.hardDrop();
  const frame = render(game, 80);
  assert.match(frame, /\x1b\[[\d;]+m[A-Z]+\x1b\[0m/);
  const rows = stripColors(frame).split('\r\n');
  assert.equal(rows.length, 24);
  assert.match(rows[22], /^Game over!  Score: \d+  Lines: \d+$/);
  assert.ok(!frame.includes('Next:'));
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

test('the displayed preview matches the type and orientation spawned by the drop key', () => {
  let calls = 0;
  const game = new Game({ random: () => calls++ < 6 ? 0 : 0.99 });
  const { terminal, frames } = startSession(false, game);
  const rows = () => stripColors(frames.at(-1)).replaceAll('\x1b[K', '').split('\r\n');
  const footprint = lines => {
    const occupied = lines.filter(line => /\S/.test(line));
    const left = Math.min(...occupied.map(line => line.search(/\S/)));
    return occupied.map(line => line.slice(left).trimEnd());
  };
  for (const type of 'ZTSOLJZTSOLJI') {
    const preview = footprint(rows().slice(2, 4).map(row => row.slice(25, -1)));
    assert.equal(preview.join('').replaceAll(' ', ''), type.repeat(8));
    terminal.stdin.write(' ');
    assert.equal(game.active.type, type);
    const spawned = footprint(rows().slice(1, 5).map(row => row.slice(1, 21)));
    assert.deepEqual(spawned, preview);
    game.board.forEach(row => row.fill(null));
  }
  terminal.stdin.write('q');
});

test('redraw erases the old side panel on resize and at game over', () => {
  const { terminal, game, frames } = startSession();
  let screen = [];
  const paint = () => {
    const old = screen;
    screen = stripColors(frames.at(-1)).replace(/^\x1b\[H/, '').split('\r\n').map((row, index) =>
      row.startsWith('\x1b[K') ? row.slice(3) : row + (old[index]?.slice(row.length) ?? ''));
  };
  paint();
  assert.equal(screen[1].slice(22), '  +--------+');
  terminal.stdout.columns = 33;
  terminal.stdout.emit('resize');
  paint();
  assert.equal(screen[1], '|          |  +----+');
  for (let i = 0; i < 20 && !game.gameOver; i++) terminal.stdin.write(' ');
  assert.equal(game.gameOver, true);
  paint();
  assert.deepEqual(screen.slice(0, 5).map(row => row.slice(12)), ['', '', '', '', '']);
  terminal.stdin.write('q');
});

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
  assert.equal(frames.at(-1), RESTORE_SCREEN);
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
    assert.equal(frames.at(-1), RESTORE_SCREEN);
    const frameCount = frames.length;
    clock.tick();
    assert.equal(frames.length, frameCount);
  }
});
