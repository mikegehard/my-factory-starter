# Terminal Tetris plan

- [x] Set up the TypeScript project with `tsconfig.json`, dependencies, and an `npm start` script that launches the game without a separate build step.
- [x] Implement the Tetris game logic in TypeScript: piece spawning, movement and rotation, gravity, collision and locking, line clearing, scoring, and game-over detection.
  - [x] Derive the snapshot's `gameOver` from `active === null` so the reported state cannot diverge from the state that stops movement (`src/game.ts:32-37,140-143`).
  - [x] Rename `lock()` to `lockAndAdvance()` and update the gravity and drop handlers to reflect that locking also clears rows, awards points, and spawns the next piece or ends the game (`src/game.ts:70-82,123-137`).
  - [x] Document that `rotate()` returning `true` means the request succeeded, not necessarily that the piece changed, including the O-piece no-op (`src/game.ts:58-65`).
- [x] Implement the terminal interface with keyboard controls and clean exit handling. Keep the board, borders, score, controls, and game-over message within 24 rows in every state.
  - [x] Move the game-over check and gravity timer shutdown out of `render()` and into the post-action path shared by keyboard input and gravity ticks. Start the timer only if the initial state is playable, and keep resize redraws free of timer changes (`src/index.ts:31`).
  - [x] Use `rows.length` from `frame()` for both the terminal fit check and the resize message instead of counting frame height separately (`src/index.ts:5,34–37`).
  - [x] Rename `fits` to `frameFitsTerminal` and document that the resize warning pauses gameplay (keyboard movement and gravity) while still allowing quitting (`src/index.ts:27–36,52,98–101`).
  - [x] Separate cleanup from exit-status selection. Register cleanup directly for `exit` and `end`, and have quit and signal handlers explicitly choose any needed exit status before cleanup (`src/index.ts:64–88`).
  - [x] Rename `render()` to `updateTerminalFitAndRender()` and update its callers, including the resize listener, to make clear that it also updates the flag that pauses keyboard movement and gravity. Preserve behavior (`src/index.ts:27-39,57,102,111-112`).
- [ ] Verify `npm start` after dependency installation, test core gameplay and game-over behavior, and confirm the display stays within 24 rows during play and at game over.
  - [ ] Require a snapshot in `updateTerminalFitAndRender()` and register a named `onResize` handler that explicitly passes `game.state`. Preserve behavior and leave the gravity timer unchanged (`src/index.ts:31,76,103`).
