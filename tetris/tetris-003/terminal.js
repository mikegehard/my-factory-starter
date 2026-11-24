const readline = require('node:readline');
const { Tetris } = require('./engine');

const GRAVITY_MS = 500;
const ENTER_SCREEN = '\x1b[?1049h\x1b[?25l\x1b[2J';
const LEAVE_SCREEN = '\x1b[?25h\x1b[?1049l';

function renderFrame(game) {
  const board = game.board.map(row => row.slice());
  for (const [x, y, type] of game.cells()) {
    if (y >= 0) board[y][x] = type;
  }

  const border = `+${'-'.repeat(game.width * 2)}+`;
  return [
    `Score: ${game.score}  Lines: ${game.lines}${game.gameOver ? '  GAME OVER' : ''}`,
    border,
    ...board.map(row => `|${row.map(cell => cell ? '##' : '  ').join('')}|`),
    border,
    '←/→ Move  ↑ Rotate  ↓ Drop  Space Slam  Q Quit',
  ].join('\r\n');
}

function play(input = process.stdin, output = process.stdout) {
  if (!input.isTTY || !output.isTTY) {
    process.stderr.write('Tetris needs an interactive terminal.\n');
    process.exitCode = 1;
    return;
  }

  const game = new Tetris();
  const wasRaw = input.isRaw;
  let timer;

  function draw() {
    // Clear from home so a shorter frame never leaves stale characters behind.
    output.write(`\x1b[H\x1b[J${renderFrame(game)}`);
    if (game.gameOver) clearInterval(timer);
  }

  function stop() {
    clearInterval(timer);
    input.off('keypress', onKey);
    input.off('end', stop);
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
    input.setRawMode(wasRaw);
    input.pause();
    output.write(LEAVE_SCREEN);
  }

  function onInterrupt() {
    process.exitCode = 130;
    stop();
  }

  function onTerminate() {
    process.exitCode = 143;
    stop();
  }

  function onKey(_text, key) {
    if (key.name === 'c' && key.ctrl) return onInterrupt();
    if (key.name === 'q' || key.name === 'escape') return stop();
    if (game.gameOver) return;

    switch (key.name) {
      case 'left': game.moveLeft(); break;
      case 'right': game.moveRight(); break;
      case 'up': game.rotate(); break;
      case 'down': game.softDrop(); break;
      case 'space': game.hardDrop(); break;
      default: return;
    }
    draw();
  }

  readline.emitKeypressEvents(input);
  input.setRawMode(true);
  input.on('keypress', onKey);
  input.once('end', stop);
  process.once('SIGINT', onInterrupt);
  process.once('SIGTERM', onTerminate);
  output.write(ENTER_SCREEN);
  timer = setInterval(() => {
    game.tick();
    draw();
  }, GRAVITY_MS);
  draw();
  input.resume();
}

if (require.main === module) play();

module.exports = { renderFrame };
