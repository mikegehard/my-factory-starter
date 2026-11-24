const readline = require('node:readline');

function startSession({ stdin, stdout, signals }) {
  const previousRawMode = stdin.isTTY ? Boolean(stdin.isRaw) : null;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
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
  }

  readline.emitKeypressEvents(stdin);
  stdin.on('keypress', onKeypress);
  stdin.once('end', close);
  signals.once('SIGINT', onInterrupt);
  signals.once('SIGTERM', onTerminate);

  if (previousRawMode !== null) stdin.setRawMode(true);
  stdout.write('Tetris\nPress Q to quit.\n');
  stdin.resume();
  return close;
}

module.exports = { startSession };

if (require.main === module) {
  startSession({ stdin: process.stdin, stdout: process.stdout, signals: process });
}
