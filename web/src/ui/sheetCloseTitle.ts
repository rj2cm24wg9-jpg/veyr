/** Hover text for a sheet close button. The accessible name is already
 *  "Close". When the sheet already names the panel, the tooltip names it too. */
export function sheetCloseTitle(panel = ""): string {
  const name = panel.trim();
  return name ? `Close ${name}` : "Close";
}
