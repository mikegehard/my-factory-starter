const assert = require('node:assert/strict');
const test = require('node:test');
const { Game, WIDTH, HEIGHT } = require('../src/game');

const withI = () => new Game({ random: () => 0 });
const occupied = game => game.board.flat().filter(Boolean).length;

test('spawns one of each tetromino per bag on an empty board', () => {
  const game = withI();
  const types = [];
  for (let i = 0; i < 14; i++) {
    types.push(game.active.type);
    const cells = game.activeCells();
    assert.equal(cells.length, 4);
    assert.ok(cells.every(([x, y]) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT));
    game.hardDrop();
    game.board.forEach(row => row.fill(null));
  }
  for (const bag of [types.slice(0, 7), types.slice(7)]) {
    assert.equal(bag.sort().join(''), 'IJLOSTZ');
  }
});

test('previews the next spawn across bag boundaries', () => {
  const game = withI();
  const types = 'IZTSOLJIZTSOLJI';
  for (let i = 1; i < types.length; i++) {
    const preview = game.nextPiece;
    assert.equal(preview.type, types[i]);
    game.hardDrop();
    assert.equal(game.active.type, preview.type);
    assert.deepEqual(game.active.shape, preview.shape);
    game.board.forEach(row => row.fill(null));
  }
});

test('movement, rotation and gravity do not consume or alter the preview', () => {
  const game = withI();
  const preview = game.nextPiece;
  game.nextPiece.shape[0] = '...';
  game.moveLeft();
  game.rotate();
  game.tick();
  game.softDrop();
  assert.deepEqual(game.nextPiece, preview);
});

test('moves laterally but cannot pass through walls or settled blocks', () => {
  const game = withI();
  assert.deepEqual(game.activeCells(), [[3, 1], [4, 1], [5, 1], [6, 1]]);
  while (game.moveLeft()) {}
  assert.deepEqual(game.activeCells(), [[0, 1], [1, 1], [2, 1], [3, 1]]);
  game.board[1][4] = 'T';
  assert.equal(game.moveRight(), false);
  assert.equal(game.activeCells()[0][0], 0);
  game.board[1][4] = null;
  while (game.moveRight()) {}
  assert.equal(game.activeCells().at(-1)[0], WIDTH - 1);
});

test('rotates clockwise and kicks away from a wall when needed', () => {
  const game = withI();
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells(), [[5, 0], [5, 1], [5, 2], [5, 3]]);
  while (game.moveLeft()) {}
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells(), [[0, 2], [1, 2], [2, 2], [3, 2]]);
});

test('kicks a horizontal I piece up when rotating on the floor', () => {
  const game = withI();
  for (let i = 0; i < HEIGHT - 2; i++) assert.equal(game.tick(), true);
  assert.ok(game.activeCells().every(([, y]) => y === HEIGHT - 1));
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activeCells(), Array.from({ length: 4 }, (_, i) => [5, HEIGHT - 4 + i]));
  assert.equal(occupied(game), 0);
});

test('rejects rotation when every kick would hit settled blocks or the ceiling', () => {
  const game = withI();
  game.board[2].fill('Z', 3, 8);
  const before = game.activeCells();
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.activeCells(), before);
});

test('gravity moves without points and locks on a blocked step', () => {
  const game = withI();
  game.board[3][3] = 'T';
  assert.equal(game.tick(), true);
  assert.equal(game.activeCells()[0][1], 2);
  assert.equal(game.score, 0);
  assert.equal(occupied(game), 1);
  assert.equal(game.tick(), false);
  assert.equal(occupied(game), 5);
  assert.deepEqual(game.board[2].slice(3, 7), ['I', 'I', 'I', 'I']);
  assert.notEqual(game.active.type, 'I');
});

test('awards soft and hard drop points and locks at the floor', () => {
  const game = withI();
  assert.equal(game.softDrop(), true);
  assert.equal(game.score, 1);
  assert.equal(game.hardDrop(), HEIGHT - 3);
  assert.equal(game.score, 1 + 2 * (HEIGHT - 3));
  assert.equal(occupied(game), 4);
  assert.deepEqual(game.board[HEIGHT - 1].slice(3, 7), ['I', 'I', 'I', 'I']);
});

test('clears a completed row and shifts remaining blocks down', () => {
  const game = withI();
  game.board[HEIGHT - 1].fill('O');
  game.board[HEIGHT - 1].fill(null, 3, 7);
  game.board[HEIGHT - 2][0] = 'J';
  const distance = game.hardDrop();
  assert.equal(game.lines, 1);
  assert.equal(game.score, 100 + distance * 2);
  assert.equal(game.board[HEIGHT - 1][0], 'J');
  assert.equal(occupied(game), 1);
  assert.equal(game.board.length, HEIGHT);
});

test('clears nonadjacent rows together and shifts only the rows above them', () => {
  const game = withI();
  game.rotate();
  for (const y of [HEIGHT - 4, HEIGHT - 2]) {
    game.board[y].fill('S');
    game.board[y][5] = null;
  }
  game.board[HEIGHT - 5][0] = 'J';
  game.board[HEIGHT - 3][0] = 'L';
  game.board[HEIGHT - 1][0] = 'T';

  const distance = game.hardDrop();

  assert.equal(game.lines, 2);
  assert.equal(game.score, 300 + 2 * distance);
  assert.deepEqual(game.board.slice(-3).map(row => [row[0], row[5]]), [
    ['J', null], ['L', 'I'], ['T', 'I'],
  ]);
  assert.equal(occupied(game), 5);
});

test('clears and scores four lines in a single lock', () => {
  const game = withI();
  game.rotate();
  for (const row of game.board.slice(-4)) {
    row.fill('S');
    row[5] = null;
  }
  const distance = game.hardDrop();
  assert.equal(game.lines, 4);
  assert.equal(game.score, 800 + distance * 2);
  assert.equal(occupied(game), 0);
});

test('ends the game when the next piece cannot spawn and ignores further input', () => {
  const game = withI();
  game.board[0].fill('T');
  game.board[0][0] = null;
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.nextPiece, null);
  assert.deepEqual(game.activeCells(), []);
  const board = game.board.map(row => [...row]);
  const score = game.score;
  assert.equal(game.moveLeft(), false);
  assert.equal(game.moveRight(), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.tick(), false);
  assert.equal(game.softDrop(), false);
  assert.equal(game.hardDrop(), 0);
  assert.deepEqual(game.board, board);
  assert.equal(game.score, score);
});
