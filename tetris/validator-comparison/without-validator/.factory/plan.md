# Tetris implementation plan

- [x] Configure the TypeScript project with `tsconfig.json`, required dependencies, and an `npm start` script that compiles or runs the game without a separate build command.
- [x] Implement Tetris gameplay in `.ts` files: piece spawning, movement and rotation, gravity, collision and locking, line clears, scoring, and game over.
- [ ] Add terminal rendering and keyboard controls, with clean terminal restoration on exit. Keep the board, borders, score, controls, and game-over message within 24 rows in every game state.
- [ ] Verify that `npm start` launches from a fresh dependency install, that the controls and gameplay work through game over, and that both active and game-over displays fit within 24 rows.
