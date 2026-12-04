import assert from "node:assert/strict";
import { test } from "node:test";
import { BOARD_HEIGHT, BOARD_WIDTH, TetrisGame } from "./game";

// Keep the unshuffled bag; pieces spawn in reverse order: Z, T, S, O, L, J, I.
const orderedGame = () => new TetrisGame(() => 0.999);

function shift(game: TetrisGame, distance: number): void {
  for (let i = 0; i < Math.abs(distance); i++) {
    assert.equal(game.move(distance < 0 ? -1 : 1), true);
  }
}

test("movement stops at both side walls without changing the piece", () => {
  const game = orderedGame();
  shift(game, -3);
  const left = game.activePiece!;
  assert.equal(Math.min(...left.cells.map(({ x }) => x)), 0);
  assert.equal(game.move(-1), false);
  assert.deepEqual(game.activePiece, left);

  shift(game, BOARD_WIDTH - 3);
  const right = game.activePiece!;
  assert.equal(Math.max(...right.cells.map(({ x }) => x)), BOARD_WIDTH - 1);
  assert.equal(game.move(1), false);
  assert.deepEqual(game.activePiece, right);
});

test("rotation turns in both directions and kicks an I piece away from a wall", () => {
  const game = new TetrisGame(() => 0); // Forces I first.
  const spawn = game.activePiece!;
  assert.equal(spawn.kind, "I");
  assert.equal(game.rotate(), true);
  assert.deepEqual(game.activePiece!.cells, [0, 1, 2, 3].map(y => ({ x: 5, y })));
  assert.equal(game.rotate(-1), true);
  assert.deepEqual(game.activePiece, spawn);

  assert.equal(game.rotate(), true);
  shift(game, 4);
  assert.equal(game.rotate(-1), true);
  assert.deepEqual(game.activePiece!.cells, [6, 7, 8, 9].map(x => ({ x, y: 1 })));
});

test("gravity locks at the floor and a hard drop stops on the stack", () => {
  const game = orderedGame();
  game.softDrop();
  assert.equal(game.score, 1);
  for (let i = 0; i < BOARD_HEIGHT - 3; i++) game.tick();
  assert.equal(game.score, 1, "gravity does not award drop points");
  assert.equal(Math.max(...game.activePiece!.cells.map(({ y }) => y)), BOARD_HEIGHT - 1);
  assert.ok(game.board.every(row => row.every(cell => cell === null)));

  game.tick();
  assert.equal(game.activePiece!.kind, "T");
  game.hardDrop();
  // T descends 16 rows before its base would collide with the locked Z.
  assert.equal(game.score, 1 + 2 * 16);
  assert.deepEqual(game.board.slice(-4).map(row => row.map(cell => cell ?? ".").join("")), [
    "....T.....",
    "...TTT....",
    "...ZZ.....",
    "....ZZ....",
  ]);
});

test("completing a row clears it, shifts the stack down, and awards a line bonus", () => {
  const game = orderedGame();
  const placements = [
    { kind: "Z", turns: 2, move: -3 },
    { kind: "T", turns: 0, move: 0 },
    { kind: "S", turns: -1, move: 2 },
    { kind: "O", turns: 0, move: -2 },
  ];
  for (const { kind, turns, move } of placements) {
    assert.equal(game.activePiece!.kind, kind);
    for (let i = 0; i < Math.abs(turns); i++) assert.equal(game.rotate(turns < 0 ? -1 : 1), true);
    shift(game, move);
    game.hardDrop();
  }
  assert.equal(game.lines, 0);
  assert.equal(game.activePiece!.kind, "L");
  assert.equal(game.rotate(), true);
  assert.equal(game.rotate(), true);
  shift(game, 4);
  const before = game.score;
  game.hardDrop(); // L fills the last three gaps in the second-to-last row.
  assert.equal(game.lines, 1);
  assert.equal(game.score - before, 100 + 2 * 17);
  assert.equal(game.board.length, BOARD_HEIGHT);
  assert.ok(game.board.slice(0, -2).every(row => row.every(cell => cell === null)));
  assert.deepEqual(game.board.slice(-2).map(row => row.map(cell => cell ?? ".").join("")), [
    "..OO.S....",
    ".ZZTTTSL..",
  ]);
});

test("stacking in the spawn area causes top-out and freezes game state", () => {
  const game = orderedGame();
  for (let i = 0; i < 24 && !game.gameOver; i++) game.hardDrop();
  assert.equal(game.gameOver, true);
  assert.equal(game.activePiece, null);
  assert.ok(game.board.slice(0, 2).some(row => row.some(cell => cell !== null)));

  const board = game.board.map(row => [...row]);
  const { score, lines } = game;
  assert.equal(game.move(-1), false);
  assert.equal(game.rotate(), false);
  game.tick();
  game.softDrop();
  game.hardDrop();
  assert.deepEqual(game.board, board);
  assert.equal(game.score, score);
  assert.equal(game.lines, lines);
  assert.equal(game.gameOver, true);
});
