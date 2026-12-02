# Tetris implementation plan

- [x] Set up the TypeScript project with `tsconfig.json`, required npm dependencies, and an `npm start` script that compiles or runs the game without a separate build step.
- [ ] Implement the game engine in `.ts` files: tetromino spawning, gravity, movement and rotation with collision checks, locking, line clearing, scoring, and game-over detection. Add tests for the core rules.
- [ ] Implement the interactive terminal display and wire it to the engine. Show the board, borders, score, controls, and game-over message within 24 rows in every display state. Restore terminal settings on exit. Verify `npm start`, gameplay controls, and the row limit during play and at game over.
