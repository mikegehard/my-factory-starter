# Terminal Tetris plan

- [x] Set up the TypeScript project with `tsconfig.json`, dependencies, and an `npm start` script that launches the game without a separate build step.
- [ ] Implement the Tetris game logic in TypeScript: piece spawning, movement and rotation, gravity, collision and locking, line clearing, scoring, and game-over detection.
  - [ ] Derive the snapshot's `gameOver` from `active === null` so the reported state cannot diverge from the state that stops movement (`src/game.ts:32-37,140-143`).
  - [ ] Rename `lock()` to `lockAndAdvance()` and update the gravity and drop handlers to reflect that locking also clears rows, awards points, and spawns the next piece or ends the game (`src/game.ts:70-82,123-137`).
  - [ ] Document that `rotate()` returning `true` means the request succeeded, not necessarily that the piece changed, including the O-piece no-op (`src/game.ts:58-65`).
- [ ] Implement the terminal interface with keyboard controls and clean exit handling. Keep the board, borders, score, controls, and game-over message within 24 rows in every state.
- [ ] Verify `npm start` after dependency installation, test core gameplay and game-over behavior, and confirm the display stays within 24 rows during play and at game over.
