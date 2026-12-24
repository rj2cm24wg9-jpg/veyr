/** Quantity stepper readout. More than one possible shows how many can be made; one or fewer stays a bare count. */
export function craftQtyLabel(n: number, max: number): { text: string; label: string } {
  if (max > 1) return { text: `${n} / ${max}`, label: `Quantity, ${n} of ${max} possible` };
  return { text: `${n}`, label: "Quantity" };
}
