const WIDTH = 10;
const HEIGHT = 20;
const SHAPES = {
  I: ['....', 'IIII', '....', '....'],
  J: ['J..', 'JJJ', '...'],
  L: ['..L', 'LLL', '...'],
  O: ['OO', 'OO'],
  S: ['.SS', 'SS.', '...'],
  T: ['.T.', 'TTT', '...'],
  Z: ['ZZ.', '.ZZ', '...'],
};
const LINE_POINTS = [0, 100, 300, 500, 800];

function emptyRow() {
  return Array(WIDTH).fill(null);
}

function* occupiedCells({ shape, x, y }) {
  for (let row = 0; row < shape.length; row++) {
    for (let col = 0; col < shape[row].length; col++) {
      if (shape[row][col] !== '.') yield [x + col, y + row];
    }
  }
}

function createGame({ random = Math.random } = {}) {
  const game = {
    board: Array.from({ length: HEIGHT }, emptyRow),
    active: null,
    score: 0,
    lines: 0,
    gameOver: false,
  };
  let bag = [];

  function fits(piece) {
    for (const [x, y] of occupiedCells(piece)) {
      if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || game.board[y][x]) return false;
    }
    return true;
  }

  function spawn() {
    if (!bag.length) {
      bag = Object.keys(SHAPES);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    const type = bag.pop();
    const shape = SHAPES[type];
    const piece = { type, shape, x: Math.floor((WIDTH - shape.length) / 2), y: 0 };
    if (fits(piece)) game.active = piece;
    else {
      game.active = null;
      game.gameOver = true;
    }
  }

  function place(piece) {
    if (!fits(piece)) return false;
    game.active = piece;
    return true;
  }

  function lock() {
    for (const [x, y] of occupiedCells(game.active)) game.board[y][x] = game.active.type;
    const remaining = game.board.filter((row) => row.some((cell) => cell === null));
    const cleared = HEIGHT - remaining.length;
    game.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
    game.score += LINE_POINTS[cleared];
    game.lines += cleared;
    spawn();
  }

  game.dispatch = (action) => {
    if (game.gameOver) return false;
    const piece = game.active;
    switch (action) {
      case 'left':
        return place({ ...piece, x: piece.x - 1 });
      case 'right':
        return place({ ...piece, x: piece.x + 1 });
      case 'rotate': {
        const n = piece.shape.length;
        const shape = piece.shape.map((row, y) => [...row].map((_, x) => piece.shape[n - 1 - x][y]).join(''));
        return [0, -1, 1, -2, 2].some((offset) => place({ ...piece, x: piece.x + offset, shape }));
      }
      case 'tick':
      case 'down':
        if (!place({ ...piece, y: piece.y + 1 })) lock();
        else if (action === 'down') game.score++;
        return true;
      case 'drop':
        while (place({ ...game.active, y: game.active.y + 1 })) game.score += 2;
        lock();
        return true;
      default:
        return false;
    }
  };

  spawn();
  return game;
}

module.exports = { createGame, occupiedCells, WIDTH, HEIGHT };
