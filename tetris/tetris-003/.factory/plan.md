# Terminal Tetris plan

- [x] Implement core game rules: tetromino spawning and movement, rotation, gravity, collision and locking, line clearing, scoring, and game-over detection. Add tests for the core rules.
- [x] Add the terminal interface and wire `npm start` to launch it. Display the board, borders, score, controls, and game-over message within 24 rows in every game state. Support keyboard play and restore terminal settings on exit.
  - [x] Validator (`src/terminal.js:24–86`): Added lifecycle tests with fake terminal streams and a controllable clock to verify keyboard dispatch, gravity stopping at game over, and terminal restoration on quit.
  - [x] Validator (`src/terminal.js:27`): Write the non-TTY diagnostic to the injected `terminal.stderr` and test the diagnostic and exit code together.
- [ ] Verify the game from `npm start`: play through movement, rotation, dropping, line clears, and game over; check the display height during play and at game over in a 24-row terminal; confirm that quitting returns to a usable shell.
