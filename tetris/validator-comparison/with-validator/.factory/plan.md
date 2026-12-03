# Implementation plan

- [ ] Configure `package.json` and `tsconfig.json` with the dependencies and scripts needed for `npm start` to run the TypeScript game without a manual build.
- [ ] Implement Tetris gameplay in `.ts` files: piece spawning, gravity, movement and rotation with collision checks, locking, line clearing, scoring, and game over.
- [ ] Connect terminal input and rendering, including controls and clean exit; keep the board, borders, score, controls, and game-over message within 24 rows.
- [ ] Verify that `npm start` launches the game, keyboard controls work, and both play and game-over displays fit within 24 rows.
