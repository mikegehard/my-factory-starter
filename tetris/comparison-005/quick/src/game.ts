export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 20;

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
export type Point = Readonly<{ x: number; y: number }>;

type Piece = Readonly<{
  kind: Tetromino;
  origin: Point;
  rotation: number;
}>;

const KINDS = Object.keys(SHAPES) as Tetromino[];
const LINE_POINTS = [0, 100, 300, 500, 800];

function emptyRow(): Cell[] {
  return Array<Cell>(BOARD_WIDTH).fill(null);
}

function cellsOf({ kind, origin, rotation }: Piece): Point[] {
  const shape = SHAPES[kind];
  const cells: Point[] = [];
  for (let row = 0; row < shape.length; row++) {
    for (let column = 0; column < shape.length; column++) {
      if (shape[row][column] === ".") continue;
      let x = column;
      let y = row;
      for (let turn = 0; turn < rotation; turn++) {
        [x, y] = [shape.length - 1 - y, x];
      }
      cells.push({ x: origin.x + x, y: origin.y + y });
    }
  }
  return cells;
}

export class Game {
  private rows = Array.from({ length: BOARD_HEIGHT }, emptyRow);
  private piece: Piece | null = null;
  private bag: Tetromino[] = [];
  private points = 0;
  private lines = 0;

  constructor(private readonly random: () => number = Math.random) {
    this.spawn();
  }

  /** Locked cells only; layer activeCells over this board to render it. */
  get board(): readonly (readonly Cell[])[] {
    return this.rows;
  }

  get activeKind(): Tetromino | null {
    return this.piece?.kind ?? null;
  }

  get activeCells(): readonly Point[] {
    return this.piece ? cellsOf(this.piece) : [];
  }

  get score(): number {
    return this.points;
  }

  get linesCleared(): number {
    return this.lines;
  }

  get gameOver(): boolean {
    return this.piece === null;
  }

  move(direction: -1 | 1): boolean {
    if (!this.piece) return false;
    const { x, y } = this.piece.origin;
    return this.tryPlace({ ...this.piece, origin: { x: x + direction, y } });
  }

  rotate(direction: -1 | 1 = 1): boolean {
    if (!this.piece) return false;
    const { kind, origin, rotation } = this.piece;
    if (kind === "O") return true;
    const nextRotation = (rotation + direction + 4) % 4;
    // Try small horizontal adjustments when rotating against a wall or stack.
    for (const dx of [0, -1, 1, -2, 2]) {
      if (this.tryPlace({ kind, rotation: nextRotation, origin: { x: origin.x + dx, y: origin.y } })) {
        return true;
      }
    }
    return false;
  }

  /** Advance gravity one step; the UI can also use this for a soft drop. */
  tick(): void {
    if (this.piece && !this.stepDown()) this.lock(this.piece);
  }

  hardDrop(): void {
    if (!this.piece) return;
    while (this.stepDown()) { /* descend to the first obstruction */ }
    this.lock(this.piece);
  }

  private stepDown(): boolean {
    if (!this.piece) return false;
    const { x, y } = this.piece.origin;
    return this.tryPlace({ ...this.piece, origin: { x, y: y + 1 } });
  }

  private fits(piece: Piece): boolean {
    return cellsOf(piece).every(({ x, y }) =>
      x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT && this.rows[y][x] === null,
    );
  }

  private tryPlace(piece: Piece): boolean {
    if (!this.fits(piece)) return false;
    this.piece = piece;
    return true;
  }

  private lock(piece: Piece): void {
    for (const { x, y } of cellsOf(piece)) this.rows[y][x] = piece.kind;
    const remaining = this.rows.filter(row => row.includes(null));
    const cleared = BOARD_HEIGHT - remaining.length;
    if (cleared > 0) {
      this.rows = [...Array.from({ length: cleared }, emptyRow), ...remaining];
      this.lines += cleared;
      this.points += LINE_POINTS[cleared];
    }
    this.spawn();
  }

  private spawn(): void {
    if (this.bag.length === 0) {
      this.bag = [...KINDS];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const kind = this.bag.pop()!;
    const piece: Piece = {
      kind,
      rotation: 0,
      origin: { x: Math.floor((BOARD_WIDTH - SHAPES[kind].length) / 2), y: 0 },
    };
    this.piece = this.fits(piece) ? piece : null;
  }
}
