/**
 * How far a craft is from its materials.
 * Each input needs n times quantity, the same multiple the Needs list uses.
 * `kinds` counts inputs that fall short. `units` adds the gaps that list prints as −missing.
 * The line under Required materials says that total, or that every material is ready.
 */
export function craftMissing(
  inputs: readonly { n: number; have: number }[],
  quantity = 1,
): { kinds: number; units: number; label: string } {
  const times = Number.isFinite(quantity) ? Math.max(0, quantity) : 1;
  let kinds = 0;
  let units = 0;
  for (const input of inputs) {
    const need = input.n * times;
    if (!(input.have < need)) continue;
    kinds += 1;
    units += need - input.have;
  }
  if (kinds === 0) return { kinds, units, label: "All materials ready" };
  const noun = units === 1 ? "material" : "materials";
  return { kinds, units, label: `Still missing ${units} ${noun}` };
}
