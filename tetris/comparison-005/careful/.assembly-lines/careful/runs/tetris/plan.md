# Terminal Tetris implementation plan

- [ ] Set up the TypeScript project with `package.json`, a lockfile, and `tsconfig.json`. Configure `npm start` to compile or execute the `.ts` entry point without a separate build command.
- [ ] Implement Tetris game logic in TypeScript: generate tetrominoes, handle movement and rotation with collision checks, apply gravity and drops, lock pieces, clear lines, update score, and detect top-out.
- [ ] Add a terminal interface with keyboard controls and clean exit. Render the board, borders, score, controls, and game-over status in at most 24 terminal rows; reuse an existing row for status and handle narrow terminals without wrapping.
- [ ] Add focused tests for collisions, rotation, line clearing, scoring, and top-out. Verify startup via `npm start` in a 24-row terminal, including normal play, game over, and quitting.
