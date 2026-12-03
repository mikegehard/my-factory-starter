import { emitKeypressEvents, type Key } from "node:readline";
import { BOARD_HEIGHT, BOARD_WIDTH, Game, pieceCells } from "./game";

const CONTROLS = "←/→ Move  ↑ Rotate  ↓ Soft  Space Hard  Q Quit";
const DISPLAY_HEIGHT = BOARD_HEIGHT + 4;
const DISPLAY_WIDTH = CONTROLS.length;

function frame(game: Game): string[] {
  const board = game.board.map((row) => row.slice());
  if (game.active) {
    for (const { x, y } of pieceCells(game.active)) board[y][x] = game.active.kind;
  }
  const border = `+${"-".repeat(BOARD_WIDTH * 2)}+`;
  return [
    `${game.gameOver ? "GAME OVER  " : ""}Score: ${game.score}  Lines: ${game.lines}`,
    border,
    ...board.map((row) => `|${row.map((cell) => cell ? "██" : "  ").join("")}|`),
    border,
    CONTROLS,
  ];
}

export function runTerminal(game: Game): void {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("Terminal Tetris requires an interactive terminal.");
    process.exitCode = 1;
    return;
  }

  const wasRaw = stdin.isRaw;
  let timer: NodeJS.Timeout | undefined;
  let running = true;
  let screenEntered = false;
  const fits = () => stdout.rows >= DISPLAY_HEIGHT && stdout.columns >= DISPLAY_WIDTH;

  function draw(): void {
    const lines = fits()
      ? frame(game)
      : [`Resize to ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT} (Q quits)`];
    // No final newline: on a 24-row screen that would scroll the frame.
    const body = lines.map((line) => `${line.slice(0, stdout.columns)}\x1b[K`).join("\r\n");
    stdout.write(`\x1b[H${body}\x1b[J`);
    if (game.gameOver) clearInterval(timer);
  }

  function stop(): void {
    if (!running) return;
    running = false;
    clearInterval(timer);
    stdin.off("keypress", onKey);
    stdin.off("end", stop);
    stdout.off("resize", draw);
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    process.off("SIGHUP", onHangup);
    process.off("exit", stop);
    stdin.pause();
    try {
      stdin.setRawMode(wasRaw);
    } finally {
      if (screenEntered) stdout.write("\x1b[?1049l\x1b[?25h");
    }
  }

  function onInterrupt(): void { process.exitCode = 130; stop(); }
  function onTerminate(): void { process.exitCode = 143; stop(); }
  function onHangup(): void { process.exitCode = 129; stop(); }

  function onKey(_text: string | undefined, key: Key): void {
    if (key.name === "c" && key.ctrl) return onInterrupt();
    if (key.name === "q" || key.name === "escape") return stop();
    if (game.gameOver || !fits()) return;
    switch (key.name) {
      case "left": game.move(-1); break;
      case "right": game.move(1); break;
      case "up": game.rotate(); break;
      case "down": game.softDrop(); break;
      case "space": game.hardDrop(); break;
      default: return;
    }
    draw();
  }

  process.once("exit", stop);
  try {
    stdin.setRawMode(true);
    screenEntered = true;
    stdout.write("\x1b[?1049h\x1b[?25l\x1b[2J");
    emitKeypressEvents(stdin);
    stdin.on("keypress", onKey);
    stdin.once("end", stop);
    stdout.on("resize", draw);
    process.once("SIGINT", onInterrupt);
    process.once("SIGTERM", onTerminate);
    process.once("SIGHUP", onHangup);
    timer = setInterval(() => {
      if (!fits()) return;
      game.tick();
      draw();
    }, 500);
    draw();
    stdin.resume();
  } catch (error) {
    stop();
    throw error;
  }
}
