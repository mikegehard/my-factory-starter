const assert = require('node:assert/strict');
const test = require('node:test');
const { Tetris } = require('./engine');
const { renderFrame } = require('./terminal');

test('play and game-over frames fit within 24 rows, including controls and borders', () => {
  const game = new Tetris({ random: () => 0.99 });

  function checkFrame() {
    const rows = renderFrame(game).split('\r\n');
    const border = `+${'-'.repeat(game.width * 2)}+`;
    assert.ok(rows.length <= 24);
    assert.equal(rows[0], `Score: ${game.score}  Lines: ${game.lines}${game.gameOver ? '  GAME OVER' : ''}`);
    assert.equal(rows[1], border);
    for (const row of rows.slice(2, 2 + game.height)) {
      assert.match(row, /^\|(?:##|  ){10}\|$/);
    }
    assert.equal(rows[2 + game.height], border);
    assert.match(rows.at(-1), /Move.*Rotate.*Drop.*Slam.*Quit/);
  }

  checkFrame();
  for (let i = 0; i < game.height && !game.gameOver; i++) {
    game.hardDrop();
    checkFrame();
  }
  assert.equal(game.gameOver, true);
});
