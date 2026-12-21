/** "1 recipe" / "2 recipes" — count with its noun agreeing in number. */
export function countLabel(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
