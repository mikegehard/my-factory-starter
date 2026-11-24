const { occupiedCells, WIDTH } = require('./engine');

function renderFrame({ board, active, score, gameOver }) {
  const rows = board.map((row) => row.map((cell) => cell ?? ' '));
  if (active) {
    for (const [x, y] of occupiedCells(active)) rows[y][x] = active.type;
  }
  const border = `+${'-'.repeat(WIDTH)}+`;
  return [
    `Tetris | Score: ${score}${gameOver ? ' | Game over!' : ''}`,
    border,
    ...rows.map((row) => `|${row.join('')}|`),
    border,
    'Arrows: move/rotate  Space: drop  Q: quit',
  ].join('\n');
}

module.exports = { renderFrame };
