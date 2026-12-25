/** Hover text and accessible name for one survey-chart pin.
 *  Kind and place share one string, so the tooltip cannot drift from the name.
 *  A blank place name falls back to the kind alone. */
export function mapPinTitle(kind: string, label: string): string {
  const name = label.trim();
  return name ? `${kind}: ${name}` : kind;
}
