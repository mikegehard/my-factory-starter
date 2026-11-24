const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createGame, occupiedCells, WIDTH, HEIGHT } = require('./engine');

const newGame = () => createGame({ random: () => 0 });

function cells(piece) {
  return [...occupiedCells(piece)];
}

test('gravity and soft drops move the active piece; contact locks it and spawns another', () => {
  const game = newGame();
  assert.equal(game.active.type, 'I');
  game.dispatch('tick');
  assert.equal(game.active.y, 1);
  assert.equal(game.score, 0);
  game.dispatch('down');
  assert.equal(game.active.y, 2);
  assert.equal(game.score, 1);

  game.board[4][3] = 'T';
  const landed = cells(game.active);
  game.dispatch('tick');
  for (const [x, y] of landed) assert.equal(game.board[y][x], 'I');
  assert.equal(game.board[4][3], 'T');
  assert.equal(game.active.type, 'Z');
  assert.equal(game.active.y, 0);
});

test('movement respects walls and occupied cells; rotation can kick away from a wall', () => {
  const game = newGame();
  while (game.dispatch('right')) {}
  assert.equal(Math.max(...cells(game.active).map(([x]) => x)), WIDTH - 1);
  game.board[1][WIDTH - 5] = 'T';
  assert.equal(game.dispatch('left'), false);

  assert.equal(game.dispatch('rotate'), true);
  assert.equal(new Set(cells(game.active).map(([x]) => x)).size, 1);
  assert.equal(game.dispatch('right'), true);
  assert.equal(game.dispatch('right'), false);
  assert.equal(game.dispatch('rotate'), true);
  assert.equal(Math.max(...cells(game.active).map(([x]) => x)), WIDTH - 1);
});

test('hard drop clears four rows, shifts the remaining stack, and awards points', () => {
  const game = newGame();
  game.dispatch('rotate');
  const [[column]] = cells(game.active);
  for (let y = HEIGHT - 4; y < HEIGHT; y++) {
    game.board[y].fill('J');
    game.board[y][column] = null;
  }
  game.board[HEIGHT - 5][0] = 'T';
  game.dispatch('drop');

  assert.equal(game.lines, 4);
  assert.equal(game.score, 800 + 2 * (HEIGHT - 4));
  assert.equal(game.board.length, HEIGHT);
  assert.equal(game.board.flat().filter(Boolean).length, 1);
  assert.equal(game.board[HEIGHT - 1][0], 'T');
});

test('the first seven spawns contain each tetromino exactly once', () => {
  const game = newGame();
  const types = [];
  for (let i = 0; i < 7; i++) {
    types.push(game.active.type);
    game.dispatch('drop');
    for (const row of game.board) row.fill(null);
  }
  assert.equal(types.sort().join(''), 'IJLOSTZ');
});

test('blocked spawn ends the game and further actions leave the board and score unchanged', () => {
  const game = newGame();
  game.board[0][3] = 'J'; // Blocks the next Z, but not the current horizontal I.
  game.dispatch('drop');
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  const board = game.board.map((row) => row.slice());
  const score = game.score;
  for (const action of ['tick', 'down', 'drop', 'left', 'right', 'rotate']) {
    assert.equal(game.dispatch(action), false);
  }
  assert.deepEqual(game.board, board);
  assert.equal(game.score, score);
});
