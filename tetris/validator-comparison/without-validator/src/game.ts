export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 20;

const KINDS = ["I", "J", "L", "O", "S", "T", "Z"] as const;
export type PieceKind = (typeof KINDS)[number];
export type Cell = PieceKind | null;

type Shape = readonly string[];
const SHAPES: Record<PieceKind, Shape> = {
  I: ["....", "####", "....", "...."],
  J: ["#..", "###", "..."],
  L: ["..#", "###", "..."],
  O: ["##", "##"],
  S: [".##", "##.", "..."],
  T: [".#.", "###", "..."],
  Z: ["##.", ".##", "..."],
};

export interface Piece {
  readonly kind: PieceKind;
  readonly shape: Shape;
  readonly x: number;
  readonly y: number;
}

export function* pieceCells(piece: Piece): Generator<{ x: number; y: number }> {
  for (const [row, line] of piece.shape.entries()) {
    for (let col = 0; col < line.length; col++) {
      if (line[col] === "#") yield { x: piece.x + col, y: piece.y + row };
    }
  }
}

export class Game {
  private grid: Cell[][] = Array.from({ length: BOARD_HEIGHT }, emptyRow);
  private current: Piece | null = null;
  private bag: PieceKind[] = [];
  private points = 0;
  private cleared = 0;

  constructor(private readonly random: () => number = Math.random) {
    this.spawn();
  }

  get board(): readonly (readonly Cell[])[] { return this.grid; }
  get active(): Piece | null { return this.current; }
  get score(): number { return this.points; }
  get lines(): number { return this.cleared; }
  get gameOver(): boolean { return this.current === null; }

  move(direction: -1 | 1): boolean {
    if (!this.current) return false;
    return this.tryMove({ ...this.current, x: this.current.x + direction });
  }

  rotate(): boolean {
    const piece = this.current;
    if (!piece || piece.kind === "O") return false;
    const shape = piece.shape.map((row, y) =>
      Array.from(row, (_, x) => piece.shape[row.length - 1 - x][y]).join(""),
    );
    // Try the rotation in place first, then give pieces room at walls and floors.
    for (const dy of [0, -1, -2]) {
      for (const dx of [0, -1, 1, -2, 2]) {
        if (this.tryMove({ ...piece, shape, x: piece.x + dx, y: piece.y + dy })) return true;
      }
    }
    return false;
  }

  // The terminal loop supplies the timing; one tick advances gravity by one row.
  tick(): void {
    this.stepDown();
  }

  softDrop(): void {
    if (this.stepDown()) this.points++;
  }

  hardDrop(): void {
    while (this.stepDown()) this.points += 2;
  }

  private stepDown(): boolean {
    const piece = this.current;
    if (!piece) return false;
    if (this.tryMove({ ...piece, y: piece.y + 1 })) return true;
    this.lock(piece);
    return false;
  }

  private fits(piece: Piece): boolean {
    for (const { x, y } of pieceCells(piece)) {
      if (x < 0 || x >= BOARD_WIDTH || y < 0 || y >= BOARD_HEIGHT || this.grid[y][x]) return false;
    }
    return true;
  }

  private tryMove(piece: Piece): boolean {
    if (!this.fits(piece)) return false;
    this.current = piece;
    return true;
  }

  private lock(piece: Piece): void {
    for (const { x, y } of pieceCells(piece)) this.grid[y][x] = piece.kind;
    const remaining = this.grid.filter((row) => row.some((cell) => cell === null));
    const count = BOARD_HEIGHT - remaining.length;
    if (count > 0) {
      this.grid = [...Array.from({ length: count }, emptyRow), ...remaining];
      this.cleared += count;
      this.points += [0, 100, 300, 500, 800][count];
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
    const kind = this.bag.shift()!;
    const shape = SHAPES[kind];
    const piece = { kind, shape, x: Math.floor((BOARD_WIDTH - shape.length) / 2), y: 0 };
    this.current = this.fits(piece) ? piece : null;
  }
}

function emptyRow(): Cell[] {
  return Array<Cell>(BOARD_WIDTH).fill(null);
}
