/**
 * Hover text for the zone loading bar.
 * `label` is the accessible name ("Loading …"). `valueText` is the spoken
 * percent from loadingMeter, the same words as aria-valuetext. Boot and
 * travel have no number, so the title is the name alone.
 */
export function zoneLoadingTitle(label: string, valueText?: string): string {
  return valueText ? `${label}: ${valueText}` : label;
}
