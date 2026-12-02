import { type Game, WIDTH } from "./game";

const controls = "Left/Right: move | Up: rotate | Down: soft drop | Space: hard drop | Q: quit";

export function renderFrame(
  { board, score, lines, gameOver }: ReturnType<Game["snapshot"]>,
  columns: number,
  rows: number,
): string {
  const border = `+${"--".repeat(WIDTH)}+`;
  const frame = [
    border,
    ...board.map(row => `|${row.map(cell => cell ? cell.repeat(2) : "  ").join("")}|`),
    border,
    `${gameOver ? "Game over | " : ""}Score: ${score} | Lines: ${lines}`,
    controls,
  ];
  const width = Math.max(...frame.map(line => line.length));
  if (rows < frame.length || columns < width) {
    if (rows < 1) return "";
    const detailedNotice = `Resize to ${width}x${frame.length} | Q: quit`;
    const shortNotice = "Too small";
    if (columns >= detailedNotice.length) return detailedNotice;
    return columns >= shortNotice.length ? shortNotice : "";
  }
  return frame.join("\r\n");
}
