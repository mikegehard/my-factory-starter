export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 20;

const SHAPES = {
  I: ["....", "####", "....", "...."],
  J: ["#..", "###", "..."],
  L: ["..#", "###", "..."],
  O: ["##", "##"],
  S: [".##", "##.", "..."],
  T: [".#.", "###", "..."],
  Z: ["##.", ".##", "..."],
} as const;

export type PieceKind = keyof typeof SHAPES;
export type Cell = PieceKind | null;
export type Point = Readonly<{ x: number; y: number }>;

type Piece = Readonly<{
  kind: PieceKind;
  x: number;
  y: number;
  shape: readonly string[];
}>;

const LINE_POINTS = [0, 100, 300, 500, 800];
// Try the original position first, then small offsets off walls and stacks.
const ROTATION_OFFSETS: readonly Point[] = [
  { x: 0, y: 0 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -2, y: 0 },
  { x: 2, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: -2 },
];

function emptyRow(): Cell[] {
  return Array<Cell>(BOARD_WIDTH).fill(null);
}

function occupiedCells(piece: Piece): Point[] {
  const cells: Point[] = [];
  piece.shape.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "#") cells.push({ x: piece.x + x, y: piece.y + y });
    }
  });
  return cells;
}

export class TetrisGame {
  private grid: Cell[][] = Array.from({ length: BOARD_HEIGHT }, emptyRow);
  private bag: PieceKind[] = [];
  private active: Piece | null = null;
  private points = 0;
  private clearedLines = 0;

  constructor(private readonly random: () => number = Math.random) {
    this.spawn();
  }

  /**
   * Read-only reference to the current board. A retained reference can reflect
   * cell writes when a piece locks, but stops tracking the board when a line
   * clear replaces the grid. Reread `game.board` after each action when rendering.
   * For a snapshot, copy each row with `game.board.map(row => [...row])`.
   */
  get board(): ReadonlyArray<ReadonlyArray<Cell>> {
    return this.grid;
  }

  get activePiece(): Readonly<{ kind: PieceKind; cells: readonly Point[] }> | null {
    return this.active && { kind: this.active.kind, cells: occupiedCells(this.active) };
  }

  get score(): number {
    return this.points;
  }

  get lines(): number {
    return this.clearedLines;
  }

  get gameOver(): boolean {
    return this.active === null;
  }

  move(direction: -1 | 1): boolean {
    return this.translate(direction, 0);
  }

  /**
   * Rotate clockwise with `1` (the default) or counterclockwise with `-1`.
   * Returns `true` if the request was accepted, including for an unchanged O piece.
   */
  rotate(direction: -1 | 1 = 1): boolean {
    const piece = this.active;
    if (!piece) return false;
    if (piece.kind === "O") return true;

    const size = piece.shape.length;
    const shape = piece.shape.map((row, y) =>
      Array.from(row, (_, x) => direction === 1
        ? piece.shape[size - 1 - x][y]
        : piece.shape[x][size - 1 - y]).join(""),
    );
    for (const offset of ROTATION_OFFSETS) {
      if (this.trySetActivePiece({ ...piece, shape, x: piece.x + offset.x, y: piece.y + offset.y })) {
        return true;
      }
    }
    return false;
  }

  // The caller schedules gravity; each tick advances one row or locks the piece.
  tick(): void {
    this.stepDown(0);
  }

  softDrop(): void {
    this.stepDown(1);
  }

  hardDrop(): void {
    if (!this.active) return;
    while (this.translate(0, 1)) this.points += 2;
    this.lockClearAndSpawn();
  }

  private stepDown(pointsPerRow: number): void {
    if (!this.active) return;
    if (this.translate(0, 1)) this.points += pointsPerRow;
    else this.lockClearAndSpawn();
  }

  private translate(dx: number, dy: number): boolean {
    const piece = this.active;
    return piece !== null && this.trySetActivePiece({ ...piece, x: piece.x + dx, y: piece.y + dy });
  }

  private fits(piece: Piece): boolean {
    return occupiedCells(piece).every(({ x, y }) =>
      x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT && this.grid[y][x] === null,
    );
  }

  private trySetActivePiece(piece: Piece): boolean {
    if (!this.fits(piece)) return false;
    this.active = piece;
    return true;
  }

  private spawn(): void {
    if (this.bag.length === 0) {
      this.bag = Object.keys(SHAPES) as PieceKind[];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const kind = this.bag.shift()!;
    const shape = SHAPES[kind];
    const piece = { kind, shape, x: Math.floor((BOARD_WIDTH - shape.length) / 2), y: 0 };
    this.active = this.fits(piece) ? piece : null;
  }

  // Clear and score completed rows before spawning; a blocked spawn ends the game.
  private lockClearAndSpawn(): void {
    const piece = this.active;
    if (!piece) return;
    for (const { x, y } of occupiedCells(piece)) this.grid[y][x] = piece.kind;

    const remaining = this.grid.filter(row => row.includes(null));
    const count = BOARD_HEIGHT - remaining.length;
    if (count > 0) {
      this.grid = [...Array.from({ length: count }, emptyRow), ...remaining];
      this.clearedLines += count;
      this.points += LINE_POINTS[count];
    }
    this.spawn();
  }
}
