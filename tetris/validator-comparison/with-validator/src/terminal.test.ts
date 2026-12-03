import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { TetrisGame } from "./game";
import { renderFrame } from "./terminal";

// Every shuffle swap is a no-op, so pieces spawn in SHAPES order, starting with I.
const gameWithUnshuffledBag = () => new TetrisGame(() => 0.999);

function terminalRows(frame: readonly string[], columns: number): number {
  return frame.reduce((rows, line) => rows + Math.max(1, Math.ceil(line.length / columns)), 0);
}

test("play frame fits in 80×24 and overlays the active piece without locking it", () => {
  const game = gameWithUnshuffledBag();
  const frame = renderFrame(game);

  assert.equal(terminalRows(frame, 80), 24);
  assert.ok(terminalRows(frame, 60) > 24, "the controls wrap on a 60-column terminal");
  assert.equal(frame[0], "Tetris | Score: 0 | Lines: 0");
  assert.equal(frame[1], "+--------------------+");
  assert.equal(frame[3], "|      ########      |");
  assert.equal(frame[22], frame[1]);
  assert.match(frame[23], /Left\/Right move; Down soft drop; Up rotate CW/);
  assert.match(frame[23], /Z CCW; Space hard drop; Q quit/);
  assert.ok(game.board.every(row => row.every(cell => cell === null)));
});

test("startup rejects a 60×24 TTY before entering raw mode", () => {
  const frame = renderFrame(gameWithUnshuffledBag());
  const requiredColumns = Math.max(...frame.map(row => row.length));

  // Simulate a narrow TTY in a child so the entry point can set its real exit status.
  const result = spawnSync(process.execPath, ["-e", `
    Object.assign(process.stdin, {
      isTTY: true,
      setRawMode() { throw new Error("Startup must not enable raw mode"); },
    });
    Object.assign(process.stdout, { isTTY: true, columns: 60, rows: 24 });
    require(process.argv[1]);
  `, require.resolve("./index")], { encoding: "utf8", timeout: 5000 });

  assert.ifError(result.error);
  assert.equal(result.stderr.trim(), `Terminal Tetris needs at least ${requiredColumns} columns and 24 rows.`);
  assert.equal(result.status, 1);
});

test("game-over frame keeps the final board, score and quit control within 24 rows", () => {
  const game = gameWithUnshuffledBag();
  // Drop without moving until the central stack blocks the next spawn.
  for (let i = 0; i < 25 && !game.gameOver; i++) game.hardDrop();
  assert.ok(game.gameOver);

  const frame = renderFrame(game);
  assert.equal(terminalRows(frame, 80), 24);
  assert.equal(frame[0], `Game over | Score: ${game.score} | Lines: ${game.lines}`);
  assert.equal(frame[21], "|      ########      |");
  assert.equal(frame[23], "Q: quit");
});
