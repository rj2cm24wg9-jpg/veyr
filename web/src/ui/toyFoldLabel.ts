/** Tooltip and accessible name for the phone fold button on a side lead.
 *  The button has no visible words, so hover and the name both say the card
 *  and whether its details are showing. */
export function toyFoldLabel(title: string, open: boolean): string {
  return `${title}. ${open ? "Hide" : "Show"} the details`;
}
