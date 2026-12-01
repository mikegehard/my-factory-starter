const WIDTH = 10;
const HEIGHT = 20;

// Square matrices keep a fixed rotation center. The O piece never changes shape.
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
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]];

function emptyRow() {
  return Array(WIDTH).fill(null);
}

function* cells({ shape, x, y }) {
  for (let row = 0; row < shape.length; row++) {
    for (let col = 0; col < shape.length; col++) {
      if (shape[row][col] !== '.') yield [x + col, y + row];
    }
  }
}

class Game {
  constructor({ random = Math.random } = {}) {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.active = null;
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this._random = random;
    this._bag = [];
    this._spawn();
  }

  // The renderer can overlay these coordinates on the settled board.
  activeCells() {
    return this.active ? [...cells(this.active)] : [];
  }

  get nextPiece() {
    if (this.gameOver) return null;
    const type = this._bag.at(-1);
    return { type, shape: SHAPES[type].slice() };
  }

  moveLeft() {
    return this._move(-1, 0);
  }

  moveRight() {
    return this._move(1, 0);
  }

  rotate() {
    if (!this.active || this.active.type === 'O') return false;
    const { shape, x, y } = this.active;
    const rotated = shape.map((row, i) =>
      [...row].map((_, j) => shape[shape.length - 1 - j][i]).join(''),
    );
    return KICKS.some(([dx, dy]) =>
      this._tryPiece({ ...this.active, shape: rotated, x: x + dx, y: y + dy }),
    );
  }

  // Call once per gravity interval. A blocked downward step locks the piece.
  tick() {
    return this._step(0);
  }

  softDrop() {
    return this._step(1);
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this._move(0, 1)) distance++;
    this.score += 2 * distance;
    this._lock();
    return distance;
  }

  _step(points) {
    if (!this.active) return false;
    if (this._move(0, 1)) {
      this.score += points;
      return true;
    }
    this._lock();
    return false;
  }

  _move(dx, dy) {
    if (!this.active) return false;
    const { x, y } = this.active;
    return this._tryPiece({ ...this.active, x: x + dx, y: y + dy });
  }

  _tryPiece(piece) {
    for (const [x, y] of cells(piece)) {
      if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || this.board[y][x]) {
        return false;
      }
    }
    this.active = piece;
    return true;
  }

  _lock() {
    for (const [x, y] of cells(this.active)) this.board[y][x] = this.active.type;
    const remaining = this.board.filter(row => row.some(cell => cell === null));
    const cleared = HEIGHT - remaining.length;
    if (cleared) {
      this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
      this.lines += cleared;
      this.score += LINE_POINTS[cleared];
    }
    this._spawn();
  }

  _fillBag() {
    if (this._bag.length) return;
    this._bag = Object.keys(SHAPES);
    for (let i = this._bag.length - 1; i > 0; i--) {
      const j = Math.floor(this._random() * (i + 1));
      [this._bag[i], this._bag[j]] = [this._bag[j], this._bag[i]];
    }
  }

  _spawn() {
    this._fillBag();
    const type = this._bag.pop();
    const shape = SHAPES[type];
    const x = Math.floor((WIDTH - shape.length) / 2);
    this.active = null;
    this.gameOver = !this._tryPiece({ type, shape, x, y: 0 });
    // Prepare the preview even when the last piece in a bag just spawned.
    if (!this.gameOver) this._fillBag();
  }
}

module.exports = { Game, WIDTH, HEIGHT };
