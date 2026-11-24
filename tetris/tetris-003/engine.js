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

class Tetris {
  constructor({ random = Math.random } = {}) {
    this.width = 10;
    this.height = 20;
    this.random = random;
    this.board = Array.from({ length: this.height }, () => this.emptyRow());
    this.bag = [];
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.spawn();
  }

  emptyRow() {
    return Array(this.width).fill(null);
  }

  spawn() {
    if (!this.bag.length) {
      this.bag = Object.keys(SHAPES);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const type = this.bag.pop();
    const shape = SHAPES[type];
    const piece = { type, shape, x: Math.floor((this.width - shape.length) / 2), y: 0 };
    this.gameOver = this.collides(piece);
    this.active = this.gameOver ? null : piece;
  }

  *cells(piece = this.active) {
    if (!piece) return;
    for (let row = 0; row < piece.shape.length; row++) {
      for (let col = 0; col < piece.shape[row].length; col++) {
        if (piece.shape[row][col] !== '.') {
          yield [piece.x + col, piece.y + row, piece.type];
        }
      }
    }
  }

  collides(piece) {
    for (const [x, y] of this.cells(piece)) {
      if (x < 0 || x >= this.width || y >= this.height || (y >= 0 && this.board[y][x])) {
        return true;
      }
    }
    return false;
  }

  tryMove(dx, dy) {
    if (!this.active) return false;
    const piece = { ...this.active, x: this.active.x + dx, y: this.active.y + dy };
    if (this.collides(piece)) return false;
    this.active = piece;
    return true;
  }

  moveLeft() { return this.tryMove(-1, 0); }
  moveRight() { return this.tryMove(1, 0); }

  rotate() {
    if (!this.active) return false;
    const { shape, x, y } = this.active;
    const size = shape.length;
    const rotated = shape.map((_, row) => shape.map((_, col) => shape[size - 1 - col][row]).join(''));
    for (const [dx, dy] of KICKS) {
      const piece = { ...this.active, shape: rotated, x: x + dx, y: y + dy };
      if (!this.collides(piece)) {
        this.active = piece;
        return true;
      }
    }
    return false;
  }

  tick() {
    if (!this.active) return false;
    if (this.tryMove(0, 1)) return true;
    this.lock();
    return false;
  }

  softDrop() {
    if (!this.tick()) return false;
    this.score++;
    return true;
  }

  hardDrop() {
    if (!this.active) return 0;
    let distance = 0;
    while (this.tryMove(0, 1)) distance++;
    this.score += distance * 2;
    this.lock();
    return distance;
  }

  lock() {
    const cells = [...this.cells()];
    if (cells.some(([, y]) => y < 0)) {
      this.active = null;
      this.gameOver = true;
      return;
    }
    for (const [x, y, type] of cells) this.board[y][x] = type;
    const remaining = this.board.filter(row => !row.every(Boolean));
    const cleared = this.height - remaining.length;
    if (cleared) {
      this.lines += cleared;
      this.score += LINE_POINTS[cleared];
      this.board = [...Array.from({ length: cleared }, () => this.emptyRow()), ...remaining];
    }
    this.spawn();
  }
}

module.exports = { Tetris };
