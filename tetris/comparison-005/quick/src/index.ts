import { emitKeypressEvents, type Key } from "node:readline";
import { stdin, stdout } from "node:process";
import { BOARD_HEIGHT, BOARD_WIDTH, Game } from "./game";

const ESC = "\x1b[";
const FRAME_HEIGHT = BOARD_HEIGHT + 4;
const BOARD_DISPLAY_WIDTH = BOARD_WIDTH * 2 + 2;

function frame(game: Game, width: number): string[] {
  const board = game.board.map(row => row.map<string>(cell => cell === null ? "  " : "##"));
  for (const { x, y } of game.activeCells) board[y][x] = "[]";
  const border = `+${"-".repeat(BOARD_DISPLAY_WIDTH - 2)}+`;
  const score = `${game.gameOver ? "Game Over  " : ""}Score: ${game.score}`;
  const status = `${score}  Lines: ${game.linesCleared}`;
  const controls = "Left/Right: move  Up: rotate  Down: drop  Space: hard drop  Q: quit";
  return [
    status.length <= width ? status : score,
    border,
    ...board.map(row => `|${row.join("")}|`),
    border,
    width >= controls.length ? controls : "Arrows Space:drop Q",
  ];
}

function play(): void {
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("Terminal Tetris needs an interactive terminal.");
    process.exitCode = 1;
    return;
  }

  const game = new Game();
  const wasRaw = stdin.isRaw;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;

  // Leave one unused column so printing the frame cannot trigger line wrapping.
  const width = () => (stdout.columns || 80) - 1;
  const fits = () => width() >= BOARD_DISPLAY_WIDTH && (stdout.rows || 24) >= FRAME_HEIGHT;

  function render(): void {
    const rows = fits() ? frame(game, width()) : ["Resize to 23x24 or press Q to quit."];
    stdout.write(`${ESC}H${rows.map(row => row.slice(0, width()) + `${ESC}K`).join("\r\n")}${ESC}J`);
    if (game.gameOver) clearInterval(timer);
  }

  function onKey(_text: string | undefined, key: Key): void {
    if (key.ctrl && key.name === "c") {
      onInterrupt();
      return;
    }
    if (key.name === "q") {
      cleanup();
      return;
    }
    if (!fits() || game.gameOver) return;
    switch (key.name) {
      case "left": game.move(-1); break;
      case "right": game.move(1); break;
      case "up": game.rotate(); break;
      case "down": game.tick(); break;
      case "space": game.hardDrop(); break;
      default: return;
    }
    render();
  }

  function onInterrupt(): void {
    process.exitCode = 130;
    cleanup();
  }

  function onTerminate(): void {
    process.exitCode = 143;
    cleanup();
  }

  function cleanup(): void {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    stdin.off("keypress", onKey);
    stdin.off("end", cleanup);
    stdout.off("resize", render);
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    process.off("exit", cleanup);
    stdin.pause();
    try {
      stdin.setRawMode(wasRaw);
    } finally {
      stdout.write(`${ESC}?25h${ESC}?1049l`);
    }
  }

  process.once("exit", cleanup);
  process.once("SIGINT", onInterrupt);
  process.once("SIGTERM", onTerminate);
  try {
    emitKeypressEvents(stdin);
    stdin.on("keypress", onKey);
    stdin.once("end", cleanup);
    stdin.setRawMode(true);
    stdout.on("resize", render);
    stdout.write(`${ESC}?1049h${ESC}?25l`);
    render();
    timer = setInterval(() => {
      if (!fits()) return;
      game.tick();
      render();
    }, 500);
    stdin.resume();
  } catch (error) {
    cleanup();
    throw error;
  }
}

play();
