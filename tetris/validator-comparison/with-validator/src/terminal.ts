import { emitKeypressEvents } from "node:readline";
import { BOARD_WIDTH, TetrisGame } from "./game";

const GRAVITY_MS = 500;
const CONTROLS = "Left/Right move; Down soft drop; Up rotate CW; Z CCW; Space hard drop; Q quit";
const BORDER = `+${"-".repeat(BOARD_WIDTH * 2)}+`;

export function renderFrame(game: TetrisGame): string[] {
  const board = game.board.map(row => [...row]);
  const piece = game.activePiece;
  if (piece) {
    for (const { x, y } of piece.cells) board[y][x] = piece.kind;
  }

  const title = game.gameOver ? "Game over" : "Tetris";
  return [
    `${title} | Score: ${game.score} | Lines: ${game.lines}`,
    BORDER,
    ...board.map(row => `|${row.map(cell => cell ? "##" : "  ").join("")}|`),
    BORDER,
    game.gameOver ? "Q: quit" : CONTROLS,
  ];
}

export function runTerminalGame(): void {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("Terminal Tetris requires an interactive terminal.");
    process.exitCode = 1;
    return;
  }

  const game = new TetrisGame();
  const initialFrame = renderFrame(game);
  // The frame uses only printable ASCII, so string length equals column width.
  const requiredColumns = Math.max(...initialFrame.map(row => row.length));
  if (stdout.columns < requiredColumns || stdout.rows < initialFrame.length) {
    console.error(`Terminal Tetris needs at least ${requiredColumns} columns and ${initialFrame.length} rows.`);
    process.exitCode = 1;
    return;
  }

  const wasRaw = stdin.isRaw;
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

  function paint(frame: readonly string[]): void {
    // Erase to the end of each row so shorter text (e.g. on game over) replaces it.
    stdout.write(`\x1b[H${frame.map(row => `${row}\x1b[K`).join("\r\n")}`);
  }

  function redrawAndStopGravityIfGameOver(): void {
    paint(renderFrame(game));
    if (game.gameOver) clearInterval(gravity);
  }

  function quit(): void {
    clearInterval(gravity);
    stdin.off("keypress", onKeypress);
    stdin.off("end", quit);
    for (const signal of signals) process.off(signal, quit);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write("\x1b[?25h\r\n");
  }

  function onKeypress(_text: string | undefined, key?: { name?: string; ctrl?: boolean }): void {
    if (key?.name === "q" || (key?.ctrl && key.name === "c")) {
      quit();
      return;
    }
    if (game.gameOver) return;

    switch (key?.name) {
      case "left": game.move(-1); break;
      case "right": game.move(1); break;
      case "down": game.softDrop(); break;
      case "up": game.rotate(); break;
      case "z": game.rotate(-1); break;
      case "space": game.hardDrop(); break;
      default: return;
    }
    redrawAndStopGravityIfGameOver();
  }

  stdin.setRawMode(true);
  emitKeypressEvents(stdin);
  stdin.on("keypress", onKeypress);
  stdin.once("end", quit);
  for (const signal of signals) process.once(signal, quit);
  stdout.write("\x1b[?25l\x1b[2J");
  paint(initialFrame);
  const gravity = setInterval(() => {
    game.tick();
    redrawAndStopGravityIfGameOver();
  }, GRAVITY_MS);
  stdin.resume();
}
