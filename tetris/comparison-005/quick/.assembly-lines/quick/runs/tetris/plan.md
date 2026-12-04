# Terminal Tetris plan

- [x] Set up the TypeScript project with `package.json`, `tsconfig.json`, and the required dependencies. Wire `npm start` to compile and launch the game or run it directly from TypeScript, with no manual build step.
- [x] Implement the game rules in `.ts` files: tetromino spawning, gravity, movement and rotation with collision checks, locking, line clearing, scoring, and game over when a new piece cannot spawn.
- [x] Implement the interactive terminal interface: keyboard controls, in-place rendering, and terminal cleanup on exit. Use a 20-row board and reserve the remaining four rows for borders, score/status, and controls. Replace status text at game over rather than adding a row.
- [x] Verify gameplay with focused tests for collisions, line clearing, scoring, and game over. Smoke-test `npm start` in a 24-row terminal and confirm the complete display fits both during play and at game over.
