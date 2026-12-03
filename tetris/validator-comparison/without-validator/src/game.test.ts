import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import { BOARD_HEIGHT, BOARD_WIDTH, Game, pieceCells } from "./game.js";

const orderedBag = () => 0.99;

function moveTo(game: Game, x: number): void {
  while (game.active && game.active.x !== x) {
    ok(game.move(game.active.x < x ? 1 : -1));
  }
}

function dropByGravity(game: Game): void {
  const kind = game.active?.kind;
  for (let i = 0; i < BOARD_HEIGHT && game.active?.kind === kind; i++) game.tick();
  ok(game.active?.kind !== kind);
}

test("gravity moves without scoring; manual drops score and lock", () => {
  const game = new Game(orderedBag);
  equal(game.active?.kind, "I");
  game.tick();
  equal(game.active?.y, 1);
  equal(game.score, 0);
  game.softDrop();
  equal(game.active?.y, 2);
  equal(game.score, 1);
  game.hardDrop();
  equal(game.score, 33);
  deepStrictEqual(game.board[19].slice(3, 7), ["I", "I", "I", "I"]);
  equal(game.active?.kind, "J");
});

test("walls block movement and a wall kick permits rotation", () => {
  const game = new Game(orderedBag);
  moveTo(game, 0);
  equal(game.move(-1), false);
  equal(game.rotate(), true);
  moveTo(game, -2);
  equal(game.move(-1), false);
  equal(game.rotate(), true);
  ok(game.active);
  for (const { x, y } of pieceCells(game.active)) {
    ok(x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT);
  }
});

test("a filled line clears and cells above it shift down", () => {
  const game = new Game(orderedBag);
  for (const x of [0, 4, 7]) {
    moveTo(game, x);
    dropByGravity(game);
  }
  equal(game.lines, 1);
  equal(game.score, 100);
  equal(game.board.length, BOARD_HEIGHT);
  equal(game.board[0].every((cell) => cell === null), true);
  deepStrictEqual(game.board[19], [null, null, null, null, "J", null, null, null, null, "L"]);
});

test("stacking at spawn ends the game and further inputs do nothing", () => {
  const game = new Game(orderedBag);
  for (let i = 0; i < BOARD_HEIGHT && !game.gameOver; i++) game.hardDrop();
  equal(game.gameOver, true);
  equal(game.active, null);
  const board = game.board.map((row) => [...row]);
  const score = game.score;
  equal(game.move(1), false);
  equal(game.rotate(), false);
  game.tick();
  game.softDrop();
  game.hardDrop();
  equal(game.score, score);
  deepStrictEqual(game.board, board);
});
