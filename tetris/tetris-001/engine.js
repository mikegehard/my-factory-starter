'use strict';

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
const emptyRow = () => Array(WIDTH).fill(null);

function* cells({ shape, x, y }) {
  for (let row = 0; row < shape.length; row++) {
    for (let col = 0; col < shape[row].length; col++) {
      if (shape[row][col] !== '.') yield [x + col, y + row];
    }
  }
}

class Game {
  constructor(random = Math.random) {
    this.board = Array.from({ length: HEIGHT }, emptyRow);
    this.random = random;
    this.bag = [];
    this.score = 0;
    this.gameOver = false;
    this.spawn();
  }

  spawn() {
    if (this.bag.length === 0) {
      this.bag = Object.keys(SHAPES);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const type = this.bag.pop();
    const shape = SHAPES[type];
    const piece = { type, shape, x: Math.floor((WIDTH - shape.length) / 2), y: 0 };
    this.gameOver = !this.fits(piece);
    this.active = this.gameOver ? null : piece;
  }

  fits(piece) {
    for (const [x, y] of cells(piece)) {
      if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || this.board[y][x] !== null) {
        return false;
      }
    }
    return true;
  }

  tryUpdate(changes) {
    if (this.gameOver) return false;
    const piece = { ...this.active, ...changes };
    if (!this.fits(piece)) return false;
    this.active = piece;
    return true;
  }

  move(direction) {
    if (this.gameOver || (direction !== -1 && direction !== 1)) return false;
    return this.tryUpdate({ x: this.active.x + direction });
  }

  rotate() {
    if (this.gameOver) return false;
    const { shape } = this.active;
    const rotated = shape.map((row, y) => [...row]
      .map((_, x) => shape[shape.length - 1 - x][y]).join(''));
    return this.tryUpdate({ shape: rotated });
  }

  tick() {
    if (this.gameOver) return;
    if (!this.tryUpdate({ y: this.active.y + 1 })) this.lock();
  }

  hardDrop() {
    if (this.gameOver) return;
    while (this.tryUpdate({ y: this.active.y + 1 })) {
      // Stop at the last valid row before locking.
    }
    this.lock();
  }

  lock() {
    for (const [x, y] of cells(this.active)) this.board[y][x] = this.active.type;
    const remaining = this.board.filter(row => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    this.score += LINE_POINTS[cleared];
    this.board = [...Array.from({ length: cleared }, emptyRow), ...remaining];
    this.spawn();
  }

  displayBoard() {
    const board = this.board.map(row => row.slice());
    if (this.active) {
      for (const [x, y] of cells(this.active)) board[y][x] = this.active.type;
    }
    return board;
  }
}

module.exports = { Game, WIDTH, HEIGHT };
