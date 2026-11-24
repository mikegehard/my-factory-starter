'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Game } = require('./engine');
const { render } = require('./terminal');

function checkFrame(game) {
  const lines = render(game).split('\n');
  assert.equal(lines.length, 24);
  assert.ok(lines.every(line => line.length <= 80), 'no rows wrap in an 80-column terminal');
  assert.match(lines[0], /^\+-{20}\+$/);
  assert.equal(lines[21], lines[0]);
  for (const row of lines.slice(1, 21)) {
    assert.match(row, /^\|(?:  |\[\]){10}\|$/);
  }
  assert.match(lines[23], /Left\/Right: move.*Up: rotate.*Down: drop.*Space: hard drop.*Q: quit/);
  return lines;
}

test('active play shows the piece, score, and controls within 24 rows', () => {
  const lines = checkFrame(new Game(() => 0.99));
  assert.equal(lines.slice(1, 21).join('').match(/\[\]/g).length, 4);
  assert.equal(lines[22], 'Score: 0');
});

test('game over shows the message without adding a row', () => {
  const game = new Game(() => 0.99);
  game.bag = ['O'];
  game.board[0][4] = 'I';
  game.hardDrop();
  assert.equal(game.gameOver, true);
  const lines = checkFrame(game);
  assert.equal(lines[22], 'Score: 0  GAME OVER');
});
