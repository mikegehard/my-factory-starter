import { emitKeypressEvents, type Key } from "node:readline";
import { TetrisGame, WIDTH, type GameState } from "./game";

const CONTROLS = "Left/Right Move  Up Rotate  Down Drop  Space Slam  Q Quit";

function frame(state: GameState): string[] {
  const border = `+${"-".repeat(WIDTH * 2)}+`;
  return [
    `${state.gameOver ? "GAME OVER" : "TETRIS"}  Score: ${state.score}  Lines: ${state.lines}`,
    border,
    ...state.board.map(row => `|${row.map(cell => cell === null ? "  " : "[]").join("")}|`),
    border,
    CONTROLS,
  ];
}

function play(): void {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("Terminal Tetris requires an interactive terminal.");
    process.exitCode = 1;
    return;
  }

  const game = new TetrisGame();
  let gravity: NodeJS.Timeout | undefined;
  // The resize warning pauses movement and gravity, but quit keys still work.
  let frameFitsTerminal = false;
  let closed = false;

  function updateTerminalFitAndRender(state: GameState): void {
    const rows = frame(state);
    const columns = Math.max(...rows.map(row => row.length));
    frameFitsTerminal = stdout.rows >= rows.length && stdout.columns >= columns;
    const content = frameFitsTerminal
      ? rows.join("\r\n")
      : `Resize to ${columns} cols x ${rows.length} rows (Q quits)`.slice(0, stdout.columns);
    // No trailing newline: the controls can occupy the terminal's last row.
    stdout.write(`\x1b[2J\x1b[H${content}`);
  }

  function onResize(): void {
    updateTerminalFitAndRender(game.state);
  }

  function afterAction(): void {
    const state = game.state;
    if (state.gameOver) clearInterval(gravity);
    updateTerminalFitAndRender(state);
  }

  function onKey(_text: string | undefined, key: Key): void {
    if (key.ctrl && key.name === "c") {
      onInterrupt();
      return;
    }
    if (key.name === "q") {
      process.exitCode = 0;
      cleanup();
      return;
    }
    if (!frameFitsTerminal || game.state.gameOver) return;
    switch (key.name) {
      case "left": game.move(-1); break;
      case "right": game.move(1); break;
      case "up": game.rotate(); break;
      case "down": game.softDrop(); break;
      case "space": game.hardDrop(); break;
      default: return;
    }
    afterAction();
  }

  function cleanup(): void {
    if (closed) return;
    closed = true;
    clearInterval(gravity);
    stdin.off("keypress", onKey);
    stdin.off("end", cleanup);
    stdout.off("resize", onResize);
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    process.off("SIGHUP", onHangup);
    process.off("exit", cleanup);
    if (stdin.isRaw) stdin.setRawMode(false);
    stdin.pause();
    stdout.write("\x1b[?1049l\x1b[?25h");
  }

  const onInterrupt = () => {
    process.exitCode = 130;
    cleanup();
  };
  const onTerminate = () => {
    process.exitCode = 143;
    cleanup();
  };
  const onHangup = () => {
    process.exitCode = 129;
    cleanup();
  };
  process.once("SIGINT", onInterrupt);
  process.once("SIGTERM", onTerminate);
  process.once("SIGHUP", onHangup);
  process.once("exit", cleanup);
  stdin.once("end", cleanup);
  stdout.on("resize", onResize);
  emitKeypressEvents(stdin);
  stdin.on("keypress", onKey);
  stdin.setRawMode(true);
  stdin.resume();
  stdout.write("\x1b[?1049h\x1b[?25l");
  const initialState = game.state;
  updateTerminalFitAndRender(initialState);
  if (!initialState.gameOver) {
    gravity = setInterval(() => {
      if (!frameFitsTerminal) return;
      game.tick();
      afterAction();
    }, 500);
  }
}

play();
