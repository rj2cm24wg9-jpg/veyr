/** Hover text for the guard bar. The bar is only a width; this joins its name and the reading. No meter, no title. */
export function guardMeterTitle(meter: { name: string; value: string } | null | undefined): string | undefined {
  if (!meter) return undefined;
  return `${meter.name}: ${meter.value}`;
}
