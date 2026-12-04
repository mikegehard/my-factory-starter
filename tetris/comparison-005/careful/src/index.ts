import { emitKeypressEvents, type Key } from "node:readline";
import { BOARD_HEIGHT, BOARD_WIDTH, TetrisGame } from "./game";

const FRAME_ROWS = BOARD_HEIGHT + 4; // Board, two borders, score, and controls/status.
const GRAVITY_MS = 500;

function frame(game: TetrisGame, columns: number, rows: number): string[] {
  if (columns < BOARD_WIDTH + 2 || rows < FRAME_ROWS) {
    return ["Resize terminal (need 12x24). Q quits.".slice(0, columns)];
  }

  const cellWidth = columns >= BOARD_WIDTH * 2 + 2 ? 2 : 1;
  const border = `+${"-".repeat(BOARD_WIDTH * cellWidth)}+`;
  const cells = game.board.map(row => row.map(cell => cell ?? " "));
  const active = game.activePiece;
  if (active) {
    for (const { x, y } of active.cells) {
      if (y >= 0) cells[y][x] = active.kind;
    }
  }

  const controls = columns >= 54
    ? "Arrows: move/down/rotate | Space: hard drop | Q: quit"
    : "<> v ^ Spc Q";
  const score = `Score: ${game.score}  Lines: ${game.lines}`;
  return [
    score.length <= columns ? score : `Score:${game.score}`.slice(0, columns),
    border,
    ...cells.map(row => `|${row.map(cell => cell.repeat(cellWidth)).join("")}|`),
    border,
    (game.gameOver ? "Game over! Q: quit" : controls).slice(0, columns),
  ];
}

function play(): void {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("Terminal Tetris requires an interactive terminal (TTY).");
    process.exitCode = 1;
    return;
  }

  const game = new TetrisGame();
  const wasRaw = stdin.isRaw;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;

  function draw(): void {
    const lines = frame(game, stdout.columns, stdout.rows);
    // Explicit positions avoid scrolling even when the frame fills all 24 rows.
    stdout.write("\x1b[2J" + lines.map((line, i) => `\x1b[${i + 1};1H${line}`).join(""));
  }

  function afterAction(): void {
    if (game.gameOver) clearInterval(timer);
    draw();
  }

  function close(): void {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    stdin.off("keypress", onKeypress);
    stdout.off("resize", draw);
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    process.off("exit", close);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write("\x1b[?25h\x1b[?1049l");
  }

  function onInterrupt(): void {
    process.exitCode = 130;
    close();
  }

  function onTerminate(): void {
    process.exitCode = 143;
    close();
  }

  function onKeypress(_text: string | undefined, key: Key): void {
    if (key.ctrl && key.name === "c") return onInterrupt();
    if (key.name === "q" || key.name === "escape") return close();
    if (game.gameOver || key.ctrl || key.meta) return;
    switch (key.name) {
      case "left": game.move(-1); break;
      case "right": game.move(1); break;
      case "down": game.softDrop(); break;
      case "up": game.rotate(); break;
      case "space": game.hardDrop(); break;
      default: return;
    }
    afterAction();
  }

  process.on("exit", close);
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);
  stdout.on("resize", draw);
  stdout.write("\x1b[?1049h\x1b[?25l");
  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on("keypress", onKeypress);
  stdin.resume();
  draw();
  timer = setInterval(() => {
    game.tick();
    afterAction();
  }, GRAVITY_MS);
}

play();
