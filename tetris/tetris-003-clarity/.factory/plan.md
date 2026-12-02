# Tetris implementation plan

- [x] Set up the TypeScript project with `tsconfig.json`, required npm dependencies, and an `npm start` script that compiles or runs the game without a separate build step.
- [ ] Implement the game engine in `.ts` files: tetromino spawning, gravity, movement and rotation with collision checks, locking, line clearing, scoring, and game-over detection. Add tests for the core rules.
  - [ ] `src/game.ts:41,60` — Rename the internal `board` backing field to `settledBoard` and document that `snapshot().board` overlays the active piece, without changing the returned API.
  - [ ] `src/game.ts:87–101,113–121` — Rename `lock()` and update its callers to use `lockAndAdvance()`, making the full turn transition visible: locking, clearing rows, awarding points, and attempting the next spawn, which can end the game.
  - [ ] `src/game.test.ts:27,67–78` — Replace “locks on contact” with “locks when the next descent is blocked,” and assert that J has not spawned after the first soft drop to verify the lock timing.
  - [ ] `src/game.test.ts:51` — Rename the test to say rotation fails when no candidate fits. The two-row upward kick misses the settled blocks but extends above the board. Leave behavior unchanged.
  - [ ] `src/game.ts:77` — Clarify that rotation tries nearby positions whenever the rotated piece does not fit at its original position, including when settled blocks obstruct it.
  - [ ] `src/game.test.ts:16` — Rename the bag test to describe the unshuffled order and refill: the fixed random source leaves the bag unshuffled, and the test checks that sequence and the first piece of the next bag.
- [ ] Implement the interactive terminal display and wire it to the engine. Show the board, borders, score, controls, and game-over message within 24 rows in every display state. Restore terminal settings on exit. Verify `npm start`, gameplay controls, and the row limit during play and at game over.
