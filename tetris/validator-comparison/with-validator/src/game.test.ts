import { deepStrictEqual, strictEqual } from "node:assert";
import { test } from "node:test";
import { BOARD_HEIGHT, BOARD_WIDTH, TetrisGame } from "./game";

// The fixed RNG makes every shuffle swap a no-op, so the bag starts I → J → L → O.
const newGame = () => new TetrisGame(() => 0.999);

function moveToWall(game: TetrisGame, direction: -1 | 1): void {
  while (game.move(direction)) {
    // Move until the next step would collide.
  }
}

test("gravity moves without scoring; a blocked tick locks and spawns", () => {
  const game = newGame();
  strictEqual(game.board.length, BOARD_HEIGHT);
  strictEqual(game.board[0].length, BOARD_WIDTH);
  game.tick();
  deepStrictEqual(game.activePiece?.cells.map(cell => cell.y), [2, 2, 2, 2]);
  strictEqual(game.score, 0);
  const remainingTicksToFloor = 17;
  for (let i = 0; i < remainingTicksToFloor; i++) game.tick();
  strictEqual(game.activePiece?.kind, "I");
  deepStrictEqual(game.activePiece?.cells.map(cell => cell.y), [19, 19, 19, 19]);
  strictEqual(game.board[19][3], null);
  game.tick();
  strictEqual(game.activePiece?.kind, "J");
  deepStrictEqual(game.board[19].slice(3, 7), ["I", "I", "I", "I"]);
  strictEqual(game.score, 0);
});

test("soft drop scores only rows moved, not the step that locks", () => {
  const game = newGame();
  for (let i = 0; i < 18; i++) game.softDrop();
  strictEqual(game.score, 18);
  strictEqual(game.activePiece?.kind, "I");
  game.softDrop();
  strictEqual(game.score, 18);
  strictEqual(game.activePiece?.kind, "J");
});

test("rotations and moves respect walls, with a kick when space is available", () => {
  const game = newGame();
  const original = game.activePiece;
  strictEqual(game.rotate(), true);
  strictEqual(game.rotate(-1), true);
  deepStrictEqual(game.activePiece, original);

  game.rotate();
  moveToWall(game, 1);
  strictEqual(game.move(1), false);
  deepStrictEqual(game.activePiece?.cells.map(cell => cell.x), [9, 9, 9, 9]);
  strictEqual(game.rotate(-1), true);
  deepStrictEqual(game.activePiece?.cells.map(cell => cell.x), [6, 7, 8, 9]);
});

test("hard drops score two points per row and stop at locked cells", () => {
  const stacked = newGame();
  stacked.hardDrop();
  strictEqual(stacked.score, 18 * 2, "I drops 18 rows to the floor");
  const scoreAfterI = stacked.score;
  stacked.hardDrop();
  strictEqual(stacked.score - scoreAfterI, 17 * 2, "J drops 17 rows to the stack");
  strictEqual(stacked.lines, 0);
  deepStrictEqual(stacked.board[19].slice(3, 7), ["I", "I", "I", "I"]);
  deepStrictEqual(stacked.board[18].slice(3, 6), ["J", "J", "J"]);
});

test("completed rows clear and award points", () => {
  const game = newGame();
  moveToWall(game, -1); // I: columns 0–3
  game.hardDrop();
  game.move(1); // J: columns 4–6
  game.hardDrop();
  moveToWall(game, 1); // L: columns 7–9
  game.hardDrop();
  strictEqual(game.lines, 1);
  const hardDropPoints = 3 * 18 * 2;
  const lineClearPoints = 100;
  strictEqual(game.score, hardDropPoints + lineClearPoints);
  strictEqual(game.board.length, BOARD_HEIGHT);
  deepStrictEqual(game.board[19], [null, null, null, null, "J", null, null, null, null, "L"]);
});

test("the O piece accepts rotation in both directions without changing", () => {
  const game = newGame();
  for (let i = 0; i < 3; i++) game.hardDrop(); // Lock I, J, and L to spawn O.
  const square = game.activePiece;
  strictEqual(square?.kind, "O");
  for (const direction of [1, -1] as const) {
    strictEqual(game.rotate(direction), true);
    deepStrictEqual(game.activePiece, square);
  }
});

test("a blocked spawn ends the game without allowing further changes", () => {
  const game = newGame();
  for (let i = 0; i < BOARD_HEIGHT && !game.gameOver; i++) game.hardDrop();
  strictEqual(game.gameOver, true);
  strictEqual(game.activePiece, null);
  const finalBoard = game.board.map(row => [...row]);
  const finalScore = game.score;
  strictEqual(game.move(-1), false);
  strictEqual(game.rotate(), false);
  game.tick();
  game.softDrop();
  game.hardDrop();
  deepStrictEqual(game.board, finalBoard);
  strictEqual(game.score, finalScore);
});
