const assert = require('node:assert/strict');
const test = require('node:test');
const { Tetris } = require('./engine');

function gameWith(type) {
  const game = new Tetris({ random: () => 0.99 });
  if (type) {
    game.bag.push(type);
    game.spawn();
  }
  return game;
}

const occupied = game => game.board.flat().filter(Boolean).length;

test('spawns all seven tetrominoes once per bag', () => {
  const game = gameWith();
  for (let bag = 0; bag < 2; bag++) {
    const types = [];
    for (let i = 0; i < 7; i++) {
      types.push(game.active.type);
      assert.equal([...game.cells()].length, 4);
      game.spawn();
    }
    assert.equal(types.sort().join(''), 'IJLOSTZ');
  }
});

test('moves horizontally without passing walls or settled cells', () => {
  const game = gameWith('O');
  game.board[0][3] = 'J';
  assert.equal(game.moveLeft(), false);
  while (game.moveRight()) {}
  assert.equal(game.active.x, 8);
  assert.equal(game.moveRight(), false);
  assert.equal(game.moveLeft(), true);
});

test('rotates clockwise and kicks away from a wall', () => {
  const game = gameWith('I');
  const original = game.active.shape;
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.active.shape, ['..I.', '..I.', '..I.', '..I.']);
  while (game.moveLeft()) {}
  assert.equal(game.active.x, -2);
  assert.equal(game.rotate(), true);
  assert.equal(game.active.x, 0);
  assert.deepEqual(game.active.shape, ['....', '....', 'IIII', '....']);
  assert.equal(game.rotate(), true);
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.active.shape, original);
});

test('rejects rotation when every kick is blocked', () => {
  const game = gameWith('T');
  for (let i = 0; i < 3; i++) game.tick();
  const piece = game.active;
  game.board = game.board.map(row => row.map(() => 'J'));
  for (const [x, y] of game.cells()) game.board[y][x] = null;
  assert.equal(game.rotate(), false);
  assert.equal(game.active, piece);
});

test('gravity moves until collision, then locks and spawns without scoring', () => {
  const game = gameWith('O');
  while (game.moveLeft()) {}
  game.board[3][0] = 'T';
  game.bag.push('I');
  assert.equal(game.tick(), true);
  assert.equal(game.active.y, 1);
  assert.equal(occupied(game), 1);
  assert.equal(game.tick(), false);
  assert.equal(occupied(game), 5);
  assert.equal(game.board[2][0], 'O');
  assert.equal(game.active.type, 'I');
  assert.equal(game.active.y, 0);
  assert.equal(game.score, 0);
});

test('drops to the floor, clears two lines, shifts the stack, and adds points', () => {
  const game = gameWith('O');
  for (const y of [18, 19]) {
    game.board[y].fill('Z');
    game.board[y][4] = game.board[y][5] = null;
  }
  game.board[17][0] = 'T';
  assert.equal(game.softDrop(), true);
  assert.equal(game.score, 1);
  assert.equal(game.hardDrop(), 17);
  assert.equal(game.lines, 2);
  assert.equal(game.score, 1 + 34 + 300);
  assert.equal(game.board.length, 20);
  assert.equal(occupied(game), 1);
  assert.equal(game.board[19][0], 'T');
});

test('ends the game if the next spawn is obstructed', () => {
  const game = gameWith('O');
  game.board[0][4] = 'T';
  while (game.moveRight()) {}
  game.bag.push('O');
  assert.equal(game.hardDrop(), 18);
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  assert.equal(game.moveLeft(), false);
  assert.equal(game.rotate(), false);
  assert.equal(game.tick(), false);
  assert.equal(game.hardDrop(), 0);
  assert.equal(occupied(game), 5);
});
