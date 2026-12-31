// Where ranked books hang on the wall (docs/REDESIGN.md): rows of cover widths, best first. The
// rows get fuller and the covers smaller over the first dozen or so, then hold at one size. A
// higher rank is never smaller than a lower one, and full rows fill the width exactly.

export const WALL_GAP = 14;

// No cover narrower than this, so every one can be tapped (44pt) and fits its rank and score.
const HOLD_WIDTH = 56;
const MAX_PER_ROW = 10;
// The top row's covers stay under this on average, so a wide wall starts with more of them. A
// desktop wall has room for bigger ones.
const topWidth = (width: number) => (width >= 800 ? 290 : 200);
// Within a shrinking row, the first cover is this much wider than average and the last narrower.
const TAPER = 0.1;

const rowAverage = (width: number, perRow: number) => (width - WALL_GAP * (perRow - 1)) / perRow;

export function wallRows(count: number, width: number): number[][] {
  if (count <= 0 || width <= 0) return [];
  const hold = Math.min(
    MAX_PER_ROW,
    Math.max(1, Math.floor((width + WALL_GAP) / (HOLD_WIDTH + WALL_GAP))),
  );
  let perRow = Math.min(2, hold);
  while (perRow < hold && rowAverage(width, perRow) > topWidth(width)) perRow++;
  const grow = Math.max(1, Math.ceil((hold - perRow) / 3));

  const rows: number[][] = [];
  for (let left = count; left > 0; perRow = Math.min(hold, perRow + grow)) {
    const average = rowAverage(width, perRow);
    const taper = perRow < hold ? TAPER : 0;
    const row = Array.from({ length: Math.min(perRow, left) }, (_, i) =>
      Math.floor(average * (1 + taper - (2 * taper * i) / Math.max(1, perRow - 1))),
    );
    rows.push(row);
    left -= row.length;
  }
  return rows;
}
