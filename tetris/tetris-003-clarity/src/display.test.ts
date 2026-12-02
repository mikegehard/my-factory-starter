import assert from "node:assert/strict";
import { test } from "node:test";
import { renderFrame } from "./display";
import { type Cell, type Game, HEIGHT, WIDTH } from "./game";

type Snapshot = ReturnType<Game["snapshot"]>;
const emptyRow = () => Array<Cell>(WIDTH).fill(null);
const inPlaySnapshot: Snapshot = {
  board: [emptyRow(), [null, null, null, "I", "I", "I", "I", null, null, null],
    ...Array.from({ length: HEIGHT - 2 }, emptyRow)],
  score: 0,
  lines: 0,
  gameOver: false,
};
const gameOverSnapshot: Snapshot = {
  board: Array.from({ length: HEIGHT }, () => [null, null, null, "O", "O", null, null, null, null, null]),
  score: 180,
  lines: 1,
  gameOver: true,
};

for (const { state, snapshot, expectedStatus, occupiedRow, expectedRow } of [
  {
    state: "during play",
    snapshot: inPlaySnapshot,
    expectedStatus: "Score: 0 | Lines: 0",
    occupiedRow: 2,
    expectedRow: "|      IIIIIIII      |",
  },
  {
    state: "at game over",
    snapshot: gameOverSnapshot,
    expectedStatus: "Game over | Score: 180 | Lines: 1",
    occupiedRow: 1,
    expectedRow: "|      OOOO          |",
  },
]) {
  test(`frame fits in 24 rows ${state}`, () => {
    const rows = renderFrame(snapshot, 80, 24).split("\r\n");
    assert.equal(rows.length, 24);
    assert.ok(rows.every(row => row.length <= 80));
    assert.equal(rows[0], "+--------------------+");
    assert.equal(rows[21], rows[0]);
    assert.ok(rows.slice(1, 21).every(row => /^\|[ IJLOSTZ]{20}\|$/.test(row)));
    assert.equal(rows[occupiedRow], expectedRow);
    assert.equal(rows[22], expectedStatus);
    assert.match(rows[23], /Left\/Right: move .* Up: rotate .* Down: soft drop .* Space: hard drop .* Q: quit/);
  });
}

test("undersized terminals get a one-line message that will not wrap", () => {
  assert.match(renderFrame(inPlaySnapshot, 80, 23), /^Resize to \d+x24 \| Q: quit$/);
  assert.equal(renderFrame(inPlaySnapshot, 10, 24), "Too small");
  assert.equal(renderFrame(inPlaySnapshot, 9, 24), "Too small");
  assert.equal(renderFrame(inPlaySnapshot, 8, 24), "");
  assert.equal(renderFrame(inPlaySnapshot, 80, 0), "");
});
