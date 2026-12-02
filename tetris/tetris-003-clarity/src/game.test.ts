import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, HEIGHT, WIDTH, type Cell } from "./game";

const ordered = () => 0.99;
const emptyBoard = () => Array.from({ length: HEIGHT }, () => Array<Cell>(WIDTH).fill(null));

function occupied(board: Cell[][], kind: Cell): [number, number][] {
  const positions: [number, number][] = [];
  board.forEach((row, y) => row.forEach((cell, x) => {
    if (cell === kind) positions.push([x, y]);
  }));
  return positions;
}

test("spawns tetrominoes in unshuffled order and starts over when the bag refills", () => {
  const game = new Game({ random: ordered });
  const expected = ["I", "J", "L", "O", "S", "T", "Z"];
  for (const kind of expected) {
    const top = game.snapshot().board.slice(0, 2).flat().filter(cell => cell !== null);
    assert.deepEqual(top, Array(4).fill(kind));
    game.hardDrop();
  }
  assert.deepEqual(game.snapshot().board[1].slice(3, 7), ["I", "I", "I", "I"]);
});

test("gravity advances one row per tick and locks when the next descent is blocked", () => {
  const game = new Game({ random: ordered });
  assert.deepEqual(occupied(game.snapshot().board, "I"), [[3, 1], [4, 1], [5, 1], [6, 1]]);
  game.tick();
  assert.deepEqual(occupied(game.snapshot().board, "I"), [[3, 2], [4, 2], [5, 2], [6, 2]]);
  for (let i = 0; i < HEIGHT - 3; i++) game.tick();
  assert.equal(occupied(game.snapshot().board, "J").length, 0);
  game.tick();
  const { board, score } = game.snapshot();
  assert.deepEqual(board[HEIGHT - 1].slice(3, 7), ["I", "I", "I", "I"]);
  assert.equal(occupied(board, "J").length, 4);
  assert.equal(score, 0);
});

test("movement stops at walls and settled blocks", () => {
  const board = emptyBoard();
  board[1][7] = "T";
  const game = new Game({ random: ordered, board });
  assert.equal(game.move(1), false);
  for (let i = 0; i < 3; i++) assert.equal(game.move(-1), true);
  assert.equal(game.move(-1), false);
  assert.deepEqual(occupied(game.snapshot().board, "I"), [[0, 1], [1, 1], [2, 1], [3, 1]]);
});

test("rotation kicks away from a wall but fails when no candidate fits", () => {
  const game = new Game({ random: ordered });
  assert.equal(game.rotate(), true);
  assert.deepEqual(occupied(game.snapshot().board, "I"), [[5, 0], [5, 1], [5, 2], [5, 3]]);
  for (let i = 0; i < 5; i++) assert.equal(game.move(-1), true);
  assert.equal(game.rotate(), true);
  assert.deepEqual(occupied(game.snapshot().board, "I"), [[0, 2], [1, 2], [2, 2], [3, 2]]);

  const board = emptyBoard();
  board[2].fill("T", 3, 8);
  const blocked = new Game({ random: ordered, board });
  const before = blocked.snapshot();
  assert.equal(blocked.rotate(), false);
  assert.deepEqual(blocked.snapshot(), before);
});

test("a soft drop scores one point, then locks when the next descent is blocked", () => {
  const board = emptyBoard();
  board[3][3] = "T";
  const game = new Game({ random: ordered, board });
  game.softDrop();
  const afterFirstDrop = game.snapshot();
  assert.equal(afterFirstDrop.score, 1);
  assert.equal(occupied(afterFirstDrop.board, "J").length, 0);
  game.softDrop();
  const state = game.snapshot();
  assert.equal(state.score, 1);
  assert.deepEqual(state.board[2].slice(3, 7), ["I", "I", "I", "I"]);
  assert.equal(occupied(state.board, "J").length, 4);
});

test("clears four lines in one lock, shifts surviving rows, and awards points", () => {
  const board = emptyBoard();
  board[HEIGHT - 5][0] = "T";
  for (const row of board.slice(-4)) {
    row.fill("Z");
    row[5] = null;
  }
  const game = new Game({ random: ordered, board });
  game.rotate();
  game.hardDrop();
  const state = game.snapshot();
  assert.equal(state.lines, 4);
  assert.equal(state.score, 800 + 2 * (HEIGHT - 4));
  assert.deepEqual(occupied(state.board, "T"), [[0, HEIGHT - 1]]);
  assert.deepEqual(occupied(state.board, "Z"), []);
  assert.deepEqual(occupied(state.board, "I"), []);
});

test("a blocked spawn after locking ends the game and ignores further inputs", () => {
  const board = emptyBoard();
  board[2][3] = "T";
  const game = new Game({ random: ordered, board });
  assert.equal(game.gameOver, false);
  game.tick();
  assert.equal(game.gameOver, true);
  const ended = game.snapshot();
  assert.equal(ended.gameOver, true);
  assert.equal(occupied(ended.board, "I").length, 4);
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(), false);
  game.tick();
  game.softDrop();
  game.hardDrop();
  assert.deepEqual(game.snapshot(), ended);
});
