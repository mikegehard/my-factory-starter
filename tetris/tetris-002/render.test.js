const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createGame } = require('./engine');
const { renderFrame } = require('./render');

test('frame shows the active piece, locked blocks, score, borders, and controls in 24 rows', () => {
  const game = createGame();
  game.active = { type: 'O', shape: ['OO', 'OO'], x: 3, y: 2 };
  game.board[19][9] = 'I';
  game.score = 123;
  const rows = renderFrame(game).split('\n');
  assert.equal(rows.length, 24);
  assert.equal(rows[0], 'Tetris | Score: 123');
  assert.equal(rows[1], '+----------+');
  assert.equal(rows[22], rows[1]);
  for (const row of rows.slice(2, 22)) assert.match(row, /^\|.{10}\|$/);
  assert.equal(rows[4], '|   OO     |');
  assert.equal(rows[5], rows[4]);
  assert.equal(rows[21], '|         I|');
  assert.match(rows[23], /Arrows: move\/rotate.*Space: drop.*Q: quit/);
  assert.equal(game.board[2][3], null);
});

test('a real game over adds its message without adding a display row', () => {
  const game = createGame({ random: () => 0.5 });
  for (let i = 0; i < 20 && !game.gameOver; i++) game.dispatch('drop');
  assert.equal(game.gameOver, true);
  const rows = renderFrame(game).split('\n');
  assert.equal(rows.length, 24);
  assert.equal(rows[0], `Tetris | Score: ${game.score} | Game over!`);
  assert.match(rows[23], /Q: quit/);
});
