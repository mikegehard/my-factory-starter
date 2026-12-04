export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 20;

const KINDS = ["I", "J", "L", "O", "S", "T", "Z"] as const;
export type Tetromino = (typeof KINDS)[number];
export type Cell = Tetromino | null;
export type Point = Readonly<{ x: number; y: number }>;

// Spawn orientations. I uses a 4×4 rotation box; J/L/S/T/Z use 3×3.
const SHAPES: Record<Tetromino, readonly Point[]> = {
  I: [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }],
  J: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  L: [{ x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  O: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  S: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
  T: [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
  Z: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
};

const LINE_POINTS = [0, 100, 300, 500, 800];
const KICKS: readonly Point[] = [
  { x: 0, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 },
  { x: -2, y: 0 }, { x: 2, y: 0 }, { x: 0, y: -1 }, { x: 0, y: -2 },
];

type Piece = {
  kind: Tetromino;
  x: number;
  y: number;
  blocks: readonly Point[];
};

function absoluteCells(piece: Piece): Point[] {
  return piece.blocks.map(({ x, y }) => ({ x: x + piece.x, y: y + piece.y }));
}

function emptyRow(): Cell[] {
  return Array<Cell>(BOARD_WIDTH).fill(null);
}

/** Terminal-independent game state. The caller schedules gravity via tick(). */
export class TetrisGame {
  private grid = Array.from({ length: BOARD_HEIGHT }, emptyRow);
  private bag: Tetromino[] = [];
  private active: Piece | null;
  private points = 0;
  private cleared = 0;

  /** random must return a value in [0, 1), like Math.random. */
  constructor(private readonly random: () => number = Math.random) {
    this.active = this.spawn();
  }

  get board(): readonly (readonly Cell[])[] { return this.grid; }
  get score(): number { return this.points; }
  get lines(): number { return this.cleared; }
  get gameOver(): boolean { return this.active === null; }
  get activePiece(): { kind: Tetromino; cells: readonly Point[] } | null {
    return this.active && { kind: this.active.kind, cells: absoluteCells(this.active) };
  }

  private spawn(): Piece | null {
    if (this.bag.length === 0) {
      this.bag = [...KINDS];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const kind = this.bag.pop()!;
    const piece = { kind, x: 3, y: 0, blocks: SHAPES[kind] };
    return this.fits(piece) ? piece : null;
  }

  private fits(piece: Piece): boolean {
    return absoluteCells(piece).every(({ x, y }) =>
      x >= 0 && x < BOARD_WIDTH && y < BOARD_HEIGHT && (y < 0 || this.grid[y][x] === null),
    );
  }

  private shift(dx: number, dy: number): boolean {
    if (!this.active) return false;
    const candidate = { ...this.active, x: this.active.x + dx, y: this.active.y + dy };
    if (!this.fits(candidate)) return false;
    this.active = candidate;
    return true;
  }

  move(direction: -1 | 1): boolean {
    return this.shift(direction, 0);
  }

  rotate(direction: -1 | 1 = 1): boolean {
    const piece = this.active;
    if (!piece || piece.kind === "O") return false;
    const edge = piece.kind === "I" ? 3 : 2;
    const blocks = piece.blocks.map(({ x, y }) =>
      direction === 1 ? { x: edge - y, y: x } : { x: y, y: edge - x },
    );
    for (const { x, y } of KICKS) {
      const candidate = { ...piece, blocks, x: piece.x + x, y: piece.y + y };
      if (this.fits(candidate)) {
        this.active = candidate;
        return true;
      }
    }
    return false;
  }

  /** Apply one gravity step, locking immediately if the piece cannot descend. */
  tick(): void {
    if (!this.shift(0, 1)) this.lock();
  }

  softDrop(): void {
    if (this.shift(0, 1)) this.points++;
    else this.lock();
  }

  hardDrop(): void {
    while (this.shift(0, 1)) this.points += 2;
    this.lock();
  }

  private lock(): void {
    if (!this.active) return;
    const cells = absoluteCells(this.active);
    if (cells.some(({ y }) => y < 0)) {
      this.active = null;
      return;
    }
    for (const { x, y } of cells) this.grid[y][x] = this.active.kind;

    const remaining = this.grid.filter(row => row.includes(null));
    const count = BOARD_HEIGHT - remaining.length;
    if (count > 0) {
      this.grid = [...Array.from({ length: count }, emptyRow), ...remaining];
      this.cleared += count;
      this.points += LINE_POINTS[count];
    }
    this.active = this.spawn();
  }
}
