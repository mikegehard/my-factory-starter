Added `src/game.test.ts` and `npm test` using Node's built-in test runner. The tests seed the bag through the public constructor and exercise movement, rotation and wall kicks, floor and stack collisions, line clearing, drop and line scoring, and top-out without editing internal state.

Ran `npm test` (5 passing tests) and `python3 .assembly-lines/careful/runs/tetris/terminal-smoke.py` from the project root. The smoke check launches `npm start` in a 24-row PTY, validates frames and gravity, plays through game over, and checks quitting and terminal restoration during and after play. It also verifies narrow rendering, resize recovery, and Ctrl+C. Output is in `test-verification.log`.

No validator findings were supplied. The plan was left unchanged, and nothing was staged or committed.
