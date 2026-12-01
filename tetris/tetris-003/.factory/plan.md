# Terminal Tetris plan

- [x] Implement core game rules: tetromino spawning and movement, rotation, gravity, collision and locking, line clearing, scoring, and game-over detection. Add tests for the core rules.
- [x] Add the terminal interface and wire `npm start` to launch it. Display the board, borders, score, controls, and game-over message within 24 rows in every game state. Support keyboard play and restore terminal settings on exit.
  - [x] Validator (`src/terminal.js:24–86`): Added lifecycle tests with fake terminal streams and a controllable clock to verify keyboard dispatch, gravity stopping at game over, and terminal restoration on quit.
  - [x] Validator (`src/terminal.js:27`): Write the non-TTY diagnostic to the injected `terminal.stderr` and test the diagnostic and exit code together.
- [x] Verify the game from `npm start`: play through movement, rotation, dropping, line clears, and game over; check the display height during play and at game over in a 24-row terminal; confirm that quitting returns to a usable shell.
  - Verification: Played `npm start` in a 24×80 pseudo-terminal with a fixed piece order. Confirmed movement, rotation, gravity, soft/hard drops, a scored line clear, and game over. All 29 frames used exactly 24 rows without wrapping. `Q` exited with status 0, restored terminal settings and the cursor, and returned to a shell that accepted another command. All 18 `npm test` tests passed.
- [x] Add color to the terminal game, including distinct colors for the tetrominoes. Keep the complete display within 24 rows and reset terminal colors cleanly on exit. Add tests for the colored rendering.
  - Verification: All 20 `npm test` tests passed, including distinct tetromino colors, ANSI-safe clipping, the 24-row display, and terminal restoration.
- [x] Show a preview of the next tetromino before it enters the board. Keep the complete display within 24 rows and add tests for the preview.
  - Verification: All 24 `npm test` tests passed. The preview matches the next spawn across bag boundaries, shows a colored shape beside the board or a compact letter in narrow terminals, and keeps the frame at 24 rows.
  - [x] Validator (`src/terminal.js:22,36`, `test/terminal.test.js:51`): The side preview now requires room for both its shape and `Next:` header. Regression coverage confirms a compact preview at 18 columns and a side preview at 19, with no wrapping. All 24 tests pass.
- [x] Play the game and pay close attention to the next-piece area, which does not seem right. Check its appearance and whether the preview matches the piece that spawns next; investigate and fix any issues found, and add regression tests.
  - [x] Playtest finding: The preview floated beside the board and could switch from a shape to a letter when the terminal grew. Added a centered, framed preview that stays visible from 20 columns upward, plus regression tests for both size thresholds.
  - [x] Redraw finding: When the preview shrank or disappeared, the old draw routine left characters from earlier rows on screen. Clear each row before drawing it and test resize and game-over transitions.
  - [x] Validator (`test/terminal.test.js:175`): Bounded hard-drop attempts at 20 and asserted that game over was reached so a dispatch or lifecycle regression fails rather than hanging.
  - [x] Validator (`test/terminal.test.js:177–178`): Checked all five side-preview rows for stale content after the game-over redraw. All 26 tests pass.
  - Verification: `npm start` in a 24-row pseudo-terminal produced 63 frames without wrapping at tested widths from 19 to 80 columns. Eight previews matched the spawned pieces in type and orientation, including across a bag boundary. Game over hid the preview and quitting restored the terminal. All 26 tests pass.
