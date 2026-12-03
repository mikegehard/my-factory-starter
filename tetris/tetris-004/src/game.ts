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

export type PieceKind = keyof typeof SHAPES;
type Cell = PieceKind | null;
type Point = Readonly<{ x: number; y: number }>;
type Piece = Readonly<{ kind: PieceKind; x: number; y: number; blocks: readonly Point[] }>;

export interface GameState {
  readonly board: ReadonlyArray<ReadonlyArray<Cell>>;
  readonly score: number;
  readonly lines: number;
  readonly gameOver: boolean;
}

const KINDS = Object.keys(SHAPES) as PieceKind[];
const LINE_POINTS = [0, 100, 300, 500, 800];
// Try the in-place rotation first, then small wall and floor adjustments.
const KICKS = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2]] as const;

export class TetrisGame {
  private board: Cell[][] = Array.from({ length: HEIGHT }, () => this.emptyRow());
  private active: Piece | null = null;
  private bag: PieceKind[] = [];
  private score = 0;
  private lines = 0;

  constructor(private readonly random: () => number = Math.random) {
    this.spawn();
  }

  /** Copy the board with the falling piece overlaid for rendering. */
  get state(): GameState {
    const board = this.board.map(row => row.slice());
    if (this.active) {
      for (const { x, y } of this.cells(this.active)) {
        if (y >= 0) board[y][x] = this.active.kind;
      }
    }
    return { board, score: this.score, lines: this.lines, gameOver: this.active === null };
  }

  move(direction: -1 | 1): boolean {
    return this.shift(direction, 0);
  }

  /** Returns true if the rotation request succeeds, including the O-piece no-op. */
  rotate(): boolean {
    if (!this.active) return false;
    if (this.active.kind === "O") return true;
    const edge = SHAPES[this.active.kind].length - 1;
    const blocks = this.active.blocks.map(({ x, y }) => ({ x: edge - y, y: x }));
    for (const [dx, dy] of KICKS) {
      const candidate = { ...this.active, x: this.active.x + dx, y: this.active.y + dy, blocks };
      if (this.place(candidate)) return true;
    }
    return false;
  }

  /** Advance gravity one row, or lock and advance the game if the piece is grounded. */
  tick(): void {
    if (!this.shift(0, 1)) this.lockAndAdvance();
  }

  softDrop(): void {
    if (this.shift(0, 1)) this.score++;
    else this.lockAndAdvance();
  }

  hardDrop(): void {
    while (this.shift(0, 1)) this.score += 2;
    this.lockAndAdvance();
  }

  private emptyRow(): Cell[] {
    return Array<Cell>(WIDTH).fill(null);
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
    const shape = SHAPES[kind];
    const blocks = shape.flatMap((row, y) =>
      [...row].flatMap((cell, x) => cell === "." ? [] : [{ x, y }]),
    );
    const piece = { kind, x: Math.floor((WIDTH - shape.length) / 2), y: 0, blocks };
    if (!this.place(piece)) this.endGame();
  }

  private cells(piece: Piece): Point[] {
    return piece.blocks.map(({ x, y }) => ({ x: piece.x + x, y: piece.y + y }));
  }

  private place(piece: Piece): boolean {
    if (this.cells(piece).some(({ x, y }) =>
      x < 0 || x >= WIDTH || y >= HEIGHT || (y >= 0 && this.board[y][x] !== null),
    )) return false;
    this.active = piece;
    return true;
  }

  private shift(dx: number, dy: number): boolean {
    if (!this.active) return false;
    return this.place({ ...this.active, x: this.active.x + dx, y: this.active.y + dy });
  }

  private lockAndAdvance(): void {
    if (!this.active) return;
    const cells = this.cells(this.active);
    if (cells.some(({ y }) => y < 0)) {
      this.endGame();
      return;
    }
    for (const { x, y } of cells) this.board[y][x] = this.active.kind;

    const remaining = this.board.filter(row => row.includes(null));
    const cleared = HEIGHT - remaining.length;
    this.board = [...Array.from({ length: cleared }, () => this.emptyRow()), ...remaining];
    this.lines += cleared;
    this.score += LINE_POINTS[cleared];
    this.spawn();
  }

  private endGame(): void {
    this.active = null;
  }
}
