# Terminal interface

Implemented the first unfinished plan item in `src/index.ts`; the game engine and plan were not edited. Arrow keys move, soft drop, and rotate; Space hard drops. Q or Escape quits, and Ctrl+C restores the terminal before exiting. The 24-row frame uses its controls row for game over. The board switches to single-column cells in a 12–21-column terminal and shows a clipped resize prompt below minimum size.

Verification: `terminal-verification.log` records a successful build, `npm start` PTY smoke runs (normal play, game over, narrow resize, and terminal restoration), and non-TTY exit handling. The PTY smoke script is a run artifact; focused game logic tests belong to the next plan item.

Validator follow-up: `src/index.ts` now keeps `draw()` render-only for startup and resize. Keyboard actions and gravity ticks share `afterAction()`, which clears the gravity timer on top-out before redrawing. `top-out-verification.log` records a passing build and updated PTY smoke check: no gravity redraw after keyboard top-out, but resize still redraws the game-over frame. The finding was already in the plan; it remains unchecked. Nothing was staged or committed.
