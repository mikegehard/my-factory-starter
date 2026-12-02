export const WIDTH = 10;
export const HEIGHT = 20;

const SHAPES = {
  I: ["....", "IIII", "....", "...."],
  J: ["J..", "JJJ", "..."],
  L: ["..L", "LLL", "..."],
  O: ["OO", "OO"],
  S: [".SS", "SS.", "..."],
  T: [".T.", "TTT", "..."],
  Z: ["ZZ.", ".ZZ", "..."],
} as const;

export type Tetromino = keyof typeof SHAPES;
export type Cell = Tetromino | null;

type Piece = {
  kind: Tetromino;
  shape: readonly string[];
  x: number;
  y: number;
};

type Options = {
  random?: () => number;
  board?: readonly (readonly Cell[])[];
};

const LINE_POINTS = [0, 100, 300, 500, 800];
const emptyRow = (): Cell[] => Array<Cell>(WIDTH).fill(null);

function cells({ shape, x, y }: Piece): [number, number][] {
  return shape.flatMap((row, dy) =>
    Array.from(row).flatMap((cell, dx): [number, number][] =>
      cell === "." ? [] : [[x + dx, y + dy]],
    ),
  );
}

export class Game {
  private settledBoard: Cell[][];
  private active: Piece | null = null;
  private bag: Tetromino[] = [];
  private readonly random: () => number;
  private score = 0;
  private lines = 0;

  constructor({ random = Math.random, board }: Options = {}) {
    if (board && (board.length !== HEIGHT || board.some(row => row.length !== WIDTH))) {
      throw new RangeError(`Expected a ${WIDTH}×${HEIGHT} board`);
    }
    if (board?.some(row => row.every(cell => cell !== null))) {
      throw new RangeError("Starting board cannot contain a complete row");
    }
    this.settledBoard = board ? board.map(row => [...row]) : Array.from({ length: HEIGHT }, emptyRow);
    this.random = random;
    this.spawn();
  }

  get gameOver(): boolean {
    return this.active === null;
  }

  /** The returned board is a copy of the settled board with the active piece overlaid, if present. */
  snapshot() {
    const board = this.settledBoard.map(row => [...row]);
    if (this.active) {
      for (const [x, y] of cells(this.active)) board[y][x] = this.active.kind;
    }
    return { board, score: this.score, lines: this.lines, gameOver: this.gameOver };
  }

  move(direction: -1 | 1): boolean {
    return this.active !== null && this.tryPlace({ ...this.active, x: this.active.x + direction });
  }

  rotate(): boolean {
    if (!this.active) return false;
    const { shape, x, y } = this.active;
    const rotated = shape.map((_, row) => shape.map(line => line[row]).reverse().join(""));
    // If rotation at the original position hits a boundary or settled blocks, try nearby positions.
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]]) {
      if (this.tryPlace({ ...this.active, shape: rotated, x: x + dx, y: y + dy })) return true;
    }
    return false;
  }

  tick(): void {
    if (this.active && !this.tryPlace({ ...this.active, y: this.active.y + 1 })) {
      this.lockAndAdvance();
    }
  }

  softDrop(): void {
    if (!this.active) return;
    if (this.tryPlace({ ...this.active, y: this.active.y + 1 })) this.score++;
    else this.lockAndAdvance();
  }

  hardDrop(): void {
    if (!this.active) return;
    while (this.tryPlace({ ...this.active, y: this.active.y + 1 })) this.score += 2;
    this.lockAndAdvance();
  }

  private tryPlace(piece: Piece): boolean {
    if (!this.fits(piece)) return false;
    this.active = piece;
    return true;
  }

  private fits(piece: Piece): boolean {
    return cells(piece).every(([x, y]) =>
      x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && this.settledBoard[y][x] === null,
    );
  }

  private lockAndAdvance(): void {
    if (!this.active) return;
    for (const [x, y] of cells(this.active)) this.settledBoard[y][x] = this.active.kind;
    this.settledBoard = this.settledBoard.filter(row => row.some(cell => cell === null));
    const cleared = HEIGHT - this.settledBoard.length;
    this.settledBoard.unshift(...Array.from({ length: cleared }, emptyRow));
    this.lines += cleared;
    this.score += LINE_POINTS[cleared];
    this.spawn();
  }

  private spawn(): void {
    if (this.bag.length === 0) {
      this.bag = Object.keys(SHAPES) as Tetromino[];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const kind = this.bag.shift()!;
    const shape = SHAPES[kind];
    const piece = { kind, shape, x: Math.floor((WIDTH - shape.length) / 2), y: 0 };
    this.active = this.fits(piece) ? piece : null;
  }
}
