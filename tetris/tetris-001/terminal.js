'use strict';

const { emitKeypressEvents } = require('node:readline');
const { Game, WIDTH } = require('./engine');

function render(game) {
  const border = `+${'-'.repeat(WIDTH * 2)}+`;
  const rows = game.displayBoard().map(row =>
    `|${row.map(cell => cell ? '[]' : '  ').join('')}|`);
  const score = `Score: ${game.score}${game.gameOver ? '  GAME OVER' : ''}`;
  return [border, ...rows, border, score,
    'Left/Right: move  Up: rotate  Down: drop  Space: hard drop  Q: quit',
  ].join('\n');
}

function run() {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error('Tetris requires an interactive terminal.');
    process.exitCode = 1;
    return;
  }

  const game = new Game();
  const wasRaw = stdin.isRaw;
  const draw = () => {
    stdout.write(`\x1b[H\x1b[J${render(game)}`);
    if (game.gameOver) clearInterval(timer);
  };
  const stop = () => {
    clearInterval(timer);
    stdin.off('keypress', onKey);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    stdout.write('\x1b[?25h\x1b[?1049l');
  };
  const onKey = (_, key) => {
    if (!key) return;
    if (key.name === 'q' || (key.ctrl && key.name === 'c')) return stop();
    if (game.gameOver) return;
    switch (key.name) {
      case 'left': game.move(-1); break;
      case 'right': game.move(1); break;
      case 'up': game.rotate(); break;
      case 'down': game.tick(); break;
      case 'space': game.hardDrop(); break;
      default: return;
    }
    draw();
  };

  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on('keypress', onKey);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  stdout.write('\x1b[?1049h\x1b[?25l');
  const timer = setInterval(() => {
    game.tick();
    draw();
  }, 500);
  draw();
}

if (require.main === module) run();
module.exports = { render };
