/** Hover text and accessible name for the quest tracker head.
 * The button shows the quest title; this says whether a tap shows or hides the details. */
export function trackerHeadTitle(title: string, open: boolean): string {
  return `${title}. ${open ? "Hide" : "Show"} the quest details`;
}
