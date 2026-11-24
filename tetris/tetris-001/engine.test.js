'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Game } = require('./engine');

const count = board => board.flat().filter(Boolean).length;
// An RNG that leaves the bag order intact, so the first draw is Z.
const gameWith = type => {
  const game = new Game(() => 0.99);
  if (type !== 'Z') {
    game.bag = [type];
    game.spawn();
  }
  return game;
};

test('creates a 10 by 20 board and deals all seven four-cell pieces per bag', () => {
  const game = gameWith('Z');
  assert.equal(game.board.length, 20);
  assert.ok(game.board.every(row => row.length === 10));
  const dealt = new Set();
  for (let i = 0; i < 7; i++) {
    dealt.add(game.active.type);
    const display = game.displayBoard();
    assert.equal(count(display), 4);
    assert.equal(count(game.board), 0);
    display[0][0] = 'X';
    assert.equal(game.board[0][0], null);
    game.spawn();
  }
  assert.deepEqual([...dealt].sort(), ['I', 'J', 'L', 'O', 'S', 'T', 'Z']);
});

test('blocks horizontal movement at walls and against locked cells', () => {
  const game = gameWith('O');
  game.board[0][6] = 'T';
  assert.equal(game.move(1), false);
  while (game.move(-1)) {}
  assert.equal(game.active.x, 0);
  assert.equal(game.move(-1), false);
});

test('rotates clockwise and rejects a rotation into a locked cell', () => {
  const game = gameWith('T');
  const initial = game.active.shape;
  game.board[2][4] = 'O';
  assert.equal(game.rotate(), false);
  assert.equal(game.active.shape, initial);
  game.board[2][4] = null;
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.active.shape, ['.T.', '.TT', '.T.']);
  for (let i = 0; i < 3; i++) assert.equal(game.rotate(), true);
  assert.deepEqual(game.active.shape, initial);
});

test('gravity advances one row and locks at the floor', () => {
  const game = gameWith('O');
  game.tick();
  assert.equal(game.active.y, 1);
  for (let i = 1; i < 18; i++) game.tick();
  assert.equal(game.active.y, 18);
  assert.equal(count(game.board), 0);
  game.tick();
  assert.equal(count(game.board), 4);
  assert.deepEqual(game.board[19].slice(4, 6), ['O', 'O']);
  assert.equal(game.active.y, 0);
});

test('hard drop lands on a stack, clears two lines, and scores', () => {
  const game = gameWith('O');
  for (const row of game.board.slice(-2)) {
    row.fill('L', 0, 4);
    row.fill('L', 6);
  }
  game.board[17][0] = 'T';
  game.hardDrop();
  assert.equal(game.score, 300);
  assert.equal(count(game.board), 1);
  assert.equal(game.board[19][0], 'T');
  game.hardDrop();
  assert.equal(game.score, 300);
});

test('hard drop locks directly above an occupied cell', () => {
  const game = gameWith('O');
  game.board[15][4] = 'T';
  game.hardDrop();
  assert.equal(game.board[14][4], 'O');
  assert.equal(game.board[15][4], 'T');
  assert.equal(count(game.board), 5);
});

test('an obstructed spawn ends the game and controls stop changing the board', () => {
  const game = gameWith('Z');
  game.bag = ['O'];
  game.board[0][4] = 'I';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.active, null);
  const snapshot = game.displayBoard();
  game.tick();
  game.hardDrop();
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(), false);
  assert.deepEqual(game.board, snapshot);
});
