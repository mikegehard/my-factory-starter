import { emitKeypressEvents, type Key } from "node:readline";
import { renderFrame } from "./display";
import { Game } from "./game";

const GRAVITY_MS = 500;
const ENTER_SCREEN = "\x1b[?1049h\x1b[?25l";
const LEAVE_SCREEN = "\x1b[?25h\x1b[?1049l";
const CLEAR_SCREEN = "\x1b[H\x1b[2J";

function play(): void {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("Terminal Tetris requires an interactive terminal.");
    process.exitCode = 1;
    return;
  }

  const game = new Game();
  const wasRaw = stdin.isRaw;
  let timer: ReturnType<typeof setInterval>;
  let sessionClosed = false;

  function draw(): void {
    stdout.write(CLEAR_SCREEN + renderFrame(game.snapshot(), stdout.columns, stdout.rows));
  }

  function finishGameplayUpdate(): void {
    if (game.gameOver) clearInterval(timer);
    draw();
  }

  function onKey(_text: string | undefined, key: Key): void {
    if (!key) return;
    if (key.ctrl && key.name === "c") return onInterrupt();
    if (key.name === "q" || (key.ctrl && key.name === "d")) return closeSession();
    if (game.gameOver) return;
    switch (key.name) {
      case "left": game.move(-1); break;
      case "right": game.move(1); break;
      case "up": game.rotate(); break;
      case "down": game.softDrop(); break;
      case "space": game.hardDrop(); break;
      default: return;
    }
    finishGameplayUpdate();
  }

  function onInterrupt(): void { process.exitCode = 130; closeSession(); }
  function onTerminate(): void { process.exitCode = 143; closeSession(); }
  function onHangup(): void { process.exitCode = 129; closeSession(); }

  function closeSession(): void {
    if (sessionClosed) return;
    sessionClosed = true;
    clearInterval(timer);
    stdin.off("keypress", onKey);
    stdin.off("end", closeSession);
    stdout.off("resize", draw);
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
    process.off("SIGHUP", onHangup);
    process.off("exit", closeSession);
    stdin.setRawMode(wasRaw);
    stdin.pause();
    stdout.write(LEAVE_SCREEN);
  }

  process.on("exit", closeSession);
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);
  process.on("SIGHUP", onHangup);
  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.on("keypress", onKey);
  stdin.on("end", closeSession);
  stdin.resume();
  stdout.on("resize", draw);
  stdout.write(ENTER_SCREEN);
  timer = setInterval(() => {
    game.tick();
    finishGameplayUpdate();
  }, GRAVITY_MS);
  draw();
}

play();
