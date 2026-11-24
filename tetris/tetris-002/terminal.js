const readline = require('node:readline');
const { createGame } = require('./engine');

const ACTIONS = new Map([
  ['left', 'left'], ['right', 'right'], ['down', 'down'],
  ['up', 'rotate'], ['space', 'drop'],
]);

function startSession({ stdin, stdout, signals, game = createGame(), onUpdate = () => {} }) {
  const previousRawMode = stdin.isTTY ? Boolean(stdin.isRaw) : null;
  let closed = false;
  let gravity;

  function update(action) {
    if (!game.dispatch(action)) return;
    if (game.gameOver) clearInterval(gravity);
    onUpdate(game);
  }

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(gravity);
    stdin.off('keypress', onKeypress);
    stdin.off('end', close);
    signals.off('SIGINT', onInterrupt);
    signals.off('SIGTERM', onTerminate);
    if (previousRawMode !== null) stdin.setRawMode(previousRawMode);
    stdin.pause();
  }

  function onInterrupt() {
    signals.exitCode = 130;
    close();
  }

  function onTerminate() {
    signals.exitCode = 143;
    close();
  }

  function onKeypress(_text, key) {
    if (key?.ctrl && key.name === 'c') onInterrupt();
    else if (key?.name === 'q') close();
    else if (ACTIONS.has(key?.name)) update(ACTIONS.get(key.name));
  }

  readline.emitKeypressEvents(stdin);
  stdin.on('keypress', onKeypress);
  stdin.once('end', close);
  signals.once('SIGINT', onInterrupt);
  signals.once('SIGTERM', onTerminate);

  if (previousRawMode !== null) stdin.setRawMode(true);
  stdout.write('Tetris\nPress Q to quit.\n');
  if (!game.gameOver) gravity = setInterval(() => update('tick'), 500);
  onUpdate(game);
  stdin.resume();
  return close;
}

module.exports = { startSession };

if (require.main === module) {
  startSession({ stdin: process.stdin, stdout: process.stdout, signals: process });
}
