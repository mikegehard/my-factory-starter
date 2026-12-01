const readline = require('node:readline');
const { Game, WIDTH } = require('./game');

const CONTROLS = 'Left/Right: move  Up: rotate  Down: drop  Space: hard drop  Q: quit';
const PIECE_COLORS = { I: 96, J: 94, L: '38;5;208', O: 93, S: 92, T: 95, Z: 91 };
const RESET = '\x1b[0m';
const PREVIEW_GAP = '  ';
const PREVIEW_COLUMNS = 4;
const PREVIEW_ROWS = 2;

function colorCells(text) {
  return text.replace(/([IJLOSTZ])\1*/g,
    (run, type) => `\x1b[${PIECE_COLORS[type]}m${run}${RESET}`);
}

function boardWidth(cellWidth) {
  return WIDTH * cellWidth + 2;
}

function fitsSidePreview(columns, cellWidth) {
  return columns >= boardWidth(cellWidth) + PREVIEW_GAP.length + PREVIEW_COLUMNS * cellWidth + 2;
}

function center(text, width) {
  return text.padStart(text.length + Math.floor((width - text.length) / 2)).padEnd(width);
}

function renderPreview(shape, cellWidth) {
  const width = PREVIEW_COLUMNS * cellWidth;
  const occupied = shape.filter(row => /[^.]/.test(row));
  const left = Math.min(...occupied.map(row => row.search(/[^.]/)));
  const right = Math.max(...occupied.map(row => row.search(/\.*$/)));
  const border = `+${'-'.repeat(width)}+`;
  return [
    center('Next:', width + 2).trimEnd(),
    border,
    ...Array.from({ length: PREVIEW_ROWS }, (_, index) => {
      const row = occupied[index]?.slice(left, right) ?? '';
      const line = [...row.replaceAll('.', ' ')].map(cell => cell.repeat(cellWidth)).join('');
      return `|${colorCells(center(line, width))}|`;
    }),
    border,
  ].map(row => PREVIEW_GAP + row);
}

function render(game, columns = 80) {
  const board = game.board.map(row => row.slice());
  for (const [x, y] of game.activeCells()) board[y][x] = game.active.type;

  // Prefer a smaller board over losing the shape preview when the terminal grows.
  const cellWidth = fitsSidePreview(columns, 2) ? 2 : 1;
  const border = `+${'-'.repeat(WIDTH * cellWidth)}+`;
  const status = `${game.gameOver ? 'Game over!  ' : ''}Score: ${game.score}  Lines: ${game.lines}`;
  const controls = columns >= CONTROLS.length ? CONTROLS : '< > Move ^ Turn v Drop Space Hard Q Quit';
  const next = game.nextPiece;
  const sidePreview = next && fitsSidePreview(columns, cellWidth);
  const previewRows = sidePreview ? renderPreview(next.shape, cellWidth) : [];
  let top = border.slice(0, columns);
  if (next && !sidePreview && top.length >= 9) {
    // In tight terminals, show the piece letter inside the top border.
    const start = Math.floor((top.length - 7) / 2);
    top = `${top.slice(0, start)}Next: ${colorCells(next.type)}${top.slice(start + 7)}`;
  }
  return [
    top + (previewRows[0] ?? ''),
    ...board.map((row, index) => {
      const line = `|${row.map(cell => (cell ?? ' ').repeat(cellWidth)).join('')}|`;
      // Clip the visible board text before adding ANSI escapes.
      return colorCells(line.slice(0, columns)) + (previewRows[index + 1] ?? '');
    }),
    border.slice(0, columns),
    status.slice(0, columns),
    controls.slice(0, columns),
  ].join('\r\n');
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
  const draw = () => {
    // Clear each row before writing it so a disappearing preview leaves no
    // stale characters. Erasing after a full-width row can erase its last cell.
    const frame = render(game, stdout.columns || 80).replaceAll('\r\n', '\r\n\x1b[K');
    stdout.write(`\x1b[H\x1b[K${frame}`);
  };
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
      stdout.write(`${RESET}\x1b[?25h\x1b[?1049l`);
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
  stdout.write(`\x1b[?1049h${RESET}\x1b[?25l\x1b[2J`);
  draw();
  if (!game.gameOver) timer = clock.setInterval(() => update('tick'), 500);
}

if (require.main === module) play();
module.exports = { play, render };
