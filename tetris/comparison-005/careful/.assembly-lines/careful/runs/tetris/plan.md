# Terminal Tetris implementation plan

- [x] Set up the TypeScript project with `package.json`, a lockfile, and `tsconfig.json`. Configure `npm start` to compile or execute the `.ts` entry point without a separate build command.
- [x] Implement Tetris game logic in TypeScript: generate tetrominoes, handle movement and rotation with collision checks, apply gravity and drops, lock pieces, clear lines, update score, and detect top-out.
- [x] Add a terminal interface with keyboard controls and clean exit. Render the board, borders, score, controls, and game-over status in at most 24 terminal rows; reuse an existing row for status and handle narrow terminals without wrapping.
  - [x] `src/index.ts:48–53, 91–107`: `draw()` also stops gravity on game over. That hides the top-out transition in a renderer used by startup and resize, neither of which advances the game. Keep `draw()` render-only and have keyboard actions and gravity ticks share a post-action step that stops gravity on game over and redraws.
- [x] Add focused tests for collisions, rotation, line clearing, scoring, and top-out. Verify startup via `npm start` in a 24-row terminal, including normal play, game over, and quitting.
