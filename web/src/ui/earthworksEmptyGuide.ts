/**
 * Visible reading of the earth grid.
 * A and B are drawn as letters, and You replaces both the letter and the
 * depth, so the layer count the tools compare is not on those cells.
 * An uncut patch is only dots. This line says what the marks are hiding.
 * Any work other than Backfill, Flatten, or Terrace says nothing.
 */
export function earthworksEmptyGuide(
  cells: readonly { depth: number; index: number; actor?: boolean }[],
  work: string,
): string {
  const mode = work.trim();
  if (mode !== "Backfill" && mode !== "Flatten" && mode !== "Terrace") return "";
  if (cells.length === 0) return "No ground in view.";

  // First cell with that mark. Undefined: the mark is not on the grid.
  // Null: a depth that is not a layer count.
  const reading = (index: number): number | null | undefined => {
    const cell = cells.find((c) => c.index === index);
    if (!cell) return undefined;
    if (!Number.isFinite(cell.depth) || cell.depth < 0) return null;
    return cell.depth;
  };

  const named = (n: number): string => {
    if (n === 0) return "level";
    if (n === 1) return "1 layer down";
    return `${n} layers down`;
  };

  // You is already named when that cell is A or B. A level cell stays "You".
  const withYou = (base: string): string => {
    const you = cells.find((c) => c.actor === true);
    if (!you || you.index === 0 || you.index === 1) return base;
    if (!Number.isFinite(you.depth) || you.depth <= 0) return base;
    return `${base} You are ${named(you.depth)}.`;
  };

  const dug = cells.some((c) => Number.isFinite(c.depth) && c.depth > 0);
  const a = reading(0);

  if (mode === "Backfill") {
    if (a === undefined) return "A is off this grid.";
    if (a === null) return "A has no readable depth.";
    if (!dug) return "Nothing dug in view. A is level.";
    return withYou(`A is ${named(a)}.`);
  }

  const b = reading(1);
  if (a === undefined && b === undefined) return "A and B are off this grid.";
  if (a === undefined) return "A is off this grid.";
  if (b === undefined) return "B is off this grid.";
  if (a === null && b === null) return "A and B have no readable depth.";
  if (a === null) return "A has no readable depth.";
  if (b === null) return "B has no readable depth.";
  if (!dug) return "Nothing dug in view. A and B are level.";
  return withYou(`A is ${named(a)}. B is ${named(b)}.`);
}
