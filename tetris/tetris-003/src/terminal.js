const readline = require('node:readline');
const { Game, WIDTH } = require('./game');

const CONTROLS = 'Left/Right: move  Up: rotate  Down: drop  Space: hard drop  Q: quit';

function render(game, columns = 80) {
  const board = game.board.map(row => row.slice());
  for (const [x, y] of game.activeCells()) board[y][x] = game.active.type;

  const cellWidth = columns >= WIDTH * 2 + 2 ? 2 : 1;
  const border = `+${'-'.repeat(WIDTH * cellWidth)}+`;
  const status = `${game.gameOver ? 'Game over!  ' : ''}Score: ${game.score}  Lines: ${game.lines}`;
  const controls = columns >= CONTROLS.length ? CONTROLS : '< > Move ^ Turn v Drop Space Hard Q Quit';
  return [
    border,
    ...board.map(row => `|${row.map(cell => (cell ?? ' ').repeat(cellWidth)).join('')}|`),
    border,
    status,
    controls,
  ].map(line => line.slice(0, columns)).join('\r\n');
}

function play({ terminal = process, clock = globalThis, game = new Game() } = {}) {
  const { stdin, stdout, stderr } = terminal;
  if (!stdin.isTTY || !stdout.isTTY) {
    stderr.write('Tetris needs an interactive terminal.\n');
    terminal.exitCode = 1;
    return;
  }

  const wasRaw = stdin.isRaw;
  let timer;
  let screenOpen = false;
  const draw = () => stdout.write(`\x1b[H${render(game, stdout.columns || 80)}\x1b[J`);
  const update = action => {
    game[action]();
    if (game.gameOver) clock.clearInterval(timer);
    draw();
  };
  const actions = { left: 'moveLeft', right: 'moveRight', up: 'rotate', down: 'softDrop', space: 'hardDrop' };

  function onKeypress(_, key) {
    if (!key) return;
    if (key.name === 'q' || (key.ctrl && key.name === 'c')) {
      stop(key.ctrl && key.name === 'c' ? 130 : 0);
    } else if (!game.gameOver && Object.hasOwn(actions, key.name)) {
      update(actions[key.name]);
    }
  }

  const onHangup = () => stop(129);
  const onInterrupt = () => stop(130);
  const onTerminate = () => stop(143);

  function cleanup() {
    clock.clearInterval(timer);
    stdin.off('keypress', onKeypress);
    stdout.off('resize', draw);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    if (screenOpen) {
      screenOpen = false;
      stdout.write('\x1b[?25h\x1b[?1049l');
    }
  }

  function stop(code) {
    terminal.off('exit', cleanup);
    terminal.off('SIGHUP', onHangup);
    terminal.off('SIGINT', onInterrupt);
    terminal.off('SIGTERM', onTerminate);
    cleanup();
    terminal.exitCode = code;
  }

  terminal.once('exit', cleanup);
  terminal.once('SIGHUP', onHangup);
  terminal.once('SIGINT', onInterrupt);
  terminal.once('SIGTERM', onTerminate);
  stdin.setRawMode(true);
  readline.emitKeypressEvents(stdin);
  stdin.on('keypress', onKeypress);
  stdin.resume();
  stdout.on('resize', draw);
  screenOpen = true;
  stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J');
  draw();
  if (!game.gameOver) timer = clock.setInterval(() => update('tick'), 500);
}

if (require.main === module) play();
module.exports = { play, render };
