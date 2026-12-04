Added `npm test` and seven focused rule tests for wall/floor/stack collisions, gravity and locking, one- through four-line clears and score awards, and blocked spawning with input ignored after game over.

`check-terminal.py` launched `npm start` in real 80×24 and 23×24 PTYs, sent Space until game over, and checked all frames for exactly 24 rows and no wrapping. It also checked that Q restored the cursor, alternate screen, and original terminal input settings. At minimum width, the renderer now omits the line count instead of cutting its label off mid-word. Logs: `verification-tests.log`, `verification-terminal.log`; raw captures: `terminal-80x24.ansi`, `terminal-23x24.ansi`.

No validator findings were supplied. The plan checkbox was left unchanged.
