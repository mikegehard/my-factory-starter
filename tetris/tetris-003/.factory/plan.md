# Terminal Tetris plan

- [x] Implement core game rules: tetromino spawning and movement, rotation, gravity, collision and locking, line clearing, scoring, and game-over detection. Add tests for the core rules.
- [ ] Add the terminal interface and wire `npm start` to launch it. Display the board, borders, score, controls, and game-over message within 24 rows in every game state. Support keyboard play and restore terminal settings on exit.
- [ ] Verify the game from `npm start`: play through movement, rotation, dropping, line clears, and game over; check the display height during play and at game over in a 24-row terminal; confirm that quitting returns to a usable shell.
