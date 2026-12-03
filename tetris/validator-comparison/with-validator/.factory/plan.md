# Implementation plan

- [ ] Configure `package.json` and `tsconfig.json` with the dependencies and scripts needed for `npm start` to run the TypeScript game without a manual build.
  - [ ] `package.json:8` and `tsconfig.json:12` — `npm start` compiles `src/**/*.ts` before launching `dist/index.js`, but no source files are supplied. The compiler stops with TS18003, so the launch workflow cannot be verified. Add a minimal `src/index.ts` entry point to verify the wiring without implementing gameplay yet.
- [ ] Implement Tetris gameplay in `.ts` files: piece spawning, gravity, movement and rotation with collision checks, locking, line clearing, scoring, and game over.
- [ ] Connect terminal input and rendering, including controls and clean exit; keep the board, borders, score, controls, and game-over message within 24 rows.
- [ ] Verify that `npm start` launches the game, keyboard controls work, and both play and game-over displays fit within 24 rows.
