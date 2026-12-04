const assert = require('node:assert/strict');
const { Game, BOARD_WIDTH, BOARD_HEIGHT } = require('../../../../dist/game');

const game = new Game(() => 0);
assert.equal(game.activeKind, 'I');
assert.equal(game.board.length, BOARD_HEIGHT);
assert(game.board.every(row => row.length === BOARD_WIDTH && row.every(cell => cell === null)));
const initial = game.activeCells;
game.tick();
assert.deepEqual(game.activeCells, initial.map(({ x, y }) => ({ x, y: y + 1 })));
while (game.move(-1)) {}
const atWall = game.activeCells;
assert.equal(game.move(-1), false);
assert.deepEqual(game.activeCells, atWall);
assert(game.rotate());
while (game.move(-1)) {}
assert(game.rotate());
assert(game.activeCells.every(({ x }) => x >= 0));

const floor = new Game(() => 0);
for (let i = 0; i < BOARD_HEIGHT - 2; i++) floor.tick();
const atFloor = floor.activeCells;
assert(atFloor.every(({ y }) => y === BOARD_HEIGHT - 1));
assert.equal(floor.rotate(), false);
assert.deepEqual(floor.activeCells, atFloor);
floor.tick();
assert.equal(floor.board[BOARD_HEIGHT - 1].filter(Boolean).length, 4);
assert.notEqual(floor.activeKind, 'I');
console.log('Passed: spawning, gravity, wall collision, rotation kick, floor collision and locking');

const clear = new Game(() => 0);
// Set up a four-line well without depending on a sequence of unrelated drops.
clear.board[BOARD_HEIGHT - 5][0] = 'J';
for (let y = BOARD_HEIGHT - 4; y < BOARD_HEIGHT; y++) {
  for (let x = 0; x < BOARD_WIDTH; x++) if (x !== 5) clear.board[y][x] = 'J';
}
assert(clear.rotate());
clear.hardDrop();
assert.equal(clear.linesCleared, 4);
assert.equal(clear.score, 800);
assert.equal(clear.board[BOARD_HEIGHT - 1][0], 'J');
assert.equal(clear.board.flat().filter(Boolean).length, 1);
console.log('Passed: four-line clear, row compaction and scoring');

const stack = new Game(() => 0);
const firstBag = new Set();
for (let i = 0; i < 7; i++) {
  assert(!stack.gameOver);
  firstBag.add(stack.activeKind);
  const occupied = stack.board.flat().filter(Boolean).length;
  stack.hardDrop();
  assert.equal(stack.board.flat().filter(Boolean).length, occupied + 4);
}
assert.equal(firstBag.size, 7);
for (let i = 0; i < BOARD_HEIGHT && !stack.gameOver; i++) stack.hardDrop();
assert(stack.gameOver);
assert.equal(stack.activeKind, null);
assert.deepEqual(stack.activeCells, []);
const board = JSON.stringify(stack.board);
assert.equal(stack.move(1), false);
assert.equal(stack.rotate(), false);
stack.tick();
stack.hardDrop();
assert.equal(JSON.stringify(stack.board), board);
console.log('Passed: seven-piece bag, stack collisions, blocked spawn and no movement after game over');
