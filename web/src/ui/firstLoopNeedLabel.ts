/** Spoken state for one objective need chip. The chip prints "name have/n" and paints is-got once the count is in; this says the shortfall, or that it is ready. */
export function firstLoopNeedLabel(need: { name: string; have: number; n: number }): string {
  if (need.have >= need.n) return `${need.name}: ${need.have} of ${need.n}, ready`;
  return `${need.name}: ${need.have} of ${need.n}, still need ${need.n - need.have}`;
}
