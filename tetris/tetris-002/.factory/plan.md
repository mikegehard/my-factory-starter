# Tetris plan

- [x] Set up a Node.js terminal application with an `npm start` entry point, keyboard input, and clean exit.
  - [x] Validator finding (`terminal.js:3–15,31–41`): Importing the module starts a session on the real process, so testing raw-mode restoration on quit or interrupt requires a pseudo-terminal or preinstalled process-global mocks. Resolved by guarding CLI startup and injecting session streams and signals; covered by regression tests.
- [x] Implement Tetris gameplay: falling pieces, movement and rotation, collision and locking, line clearing, scoring, and game over.
- [x] Render the board, borders, score, controls, and game-over message within 24 terminal rows. Verify the row limit during play and at game over, and smoke-test gameplay via `npm start`.
  - [x] Validator finding (`terminal.test.js:28–30`): A failed first-frame assertion bypasses session cleanup and can leave the real gravity interval running. Resolved by registering the test teardown before reading the first frame. A deliberately failing first-frame assertion exited with failure rather than hanging.
