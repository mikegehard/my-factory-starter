const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Game, BOARD_HEIGHT, BOARD_WIDTH } = require('../dist/game.js');

// Fix the bag order so each test starts with an I piece.
const newGame = () => new Game(() => 0);

test('wall and floor collisions preserve the active piece', () => {
  const game = newGame();
  assert.equal(game.activeKind, 'I');
  for (let x = 3; x > 0; x--) assert.equal(game.move(-1), true);
  const atWall = game.activeCells;
  assert.equal(game.move(-1), false);
  assert.deepEqual(game.activeCells, atWall);

  game.tick();
  assert.deepEqual(game.activeCells, atWall.map(({ x, y }) => ({ x, y: y + 1 })));
  for (let y = 2; y < BOARD_HEIGHT - 1; y++) game.tick();
  const atFloor = game.activeCells;
  assert.ok(atFloor.every(({ y }) => y === BOARD_HEIGHT - 1));
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.activeCells, atFloor);
  game.tick();
  assert.deepEqual(game.board[BOARD_HEIGHT - 1].slice(0, 4), Array(4).fill('I'));
  assert.notEqual(game.activeKind, 'I');
  assert.equal(game.score, 0);
});

test('locked blocks prevent movement and stop a drop above the stack', () => {
  const game = newGame();
  game.board[1][2] = 'J';
  game.board[5][3] = 'O';
  const before = game.activeCells;
  assert.equal(game.move(-1), false);
  assert.deepEqual(game.activeCells, before);
  game.hardDrop();
  assert.deepEqual(game.board[4].slice(3, 7), Array(4).fill('I'));
  assert.equal(game.board[5][3], 'O');
});

for (const [count, points] of [[1, 100], [2, 300], [3, 500], [4, 800]]) {
  test(`clearing ${count} row(s) compacts the board and awards ${points} points`, () => {
    const game = newGame();
    assert.equal(game.rotate(), true);
    const column = game.activeCells[0].x;
    // Seed a well and a marker above it. The marker must fall by count rows.
    game.board[BOARD_HEIGHT - count - 1][0] = 'L';
    for (let y = BOARD_HEIGHT - count; y < BOARD_HEIGHT; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        if (x !== column) game.board[y][x] = 'J';
      }
    }
    game.hardDrop();
    assert.equal(game.linesCleared, count);
    assert.equal(game.score, points);
    assert.equal(game.board[BOARD_HEIGHT - 1][0], 'L');
    assert.equal(game.board.flat().filter(Boolean).length, 5 - count);
    assert.equal(game.board.length, BOARD_HEIGHT);
  });
}

test('a blocked spawn ends play and later inputs do not alter state', () => {
  const game = newGame();
  // Probe the second piece's spawn positions using the same deterministic bag.
  const probe = newGame();
  probe.hardDrop();
  const { x, y } = probe.activeCells.find(cell => !game.activeCells.some(
    point => point.x === cell.x && point.y === cell.y,
  ));
  assert.equal(game.gameOver, false);
  game.board[y][x] = 'O';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.activeKind, null);
  assert.deepEqual(game.activeCells, []);
  const before = game.board.map(row => [...row]);
  assert.equal(game.move(1), false);
  assert.equal(game.rotate(), false);
  game.tick();
  game.hardDrop();
  assert.deepEqual(game.board, before);
  assert.equal(game.score, 0);
  assert.equal(game.linesCleared, 0);
});
