/** Hover text for an Earthworks control.
 *  Close matches its aria-label. Entry, fill and rotate match the
 *  visible action. A work-mode button also says whether it is selected:
 *  the button text is only the mode, and aria-pressed is not a tooltip.
 *  Apply stays on earthworksApplyLabel, which already says why it is off. */
export function earthworksControlTitle(action: "entry" | "close"): string;
export function earthworksControlTitle(action: "mode", mode: string, selected: boolean): string;
export function earthworksControlTitle(action: "fill", fill: string): string;
export function earthworksControlTitle(action: "rotate", facing: string): string;
export function earthworksControlTitle(
  action: "entry" | "close" | "mode" | "fill" | "rotate",
  detail = "",
  selected = false,
): string {
  if (action === "entry") return "Earthworks";
  if (action === "close") return "Close earthworks";
  if (action === "mode") return `${detail}, ${selected ? "selected" : "not selected"}`;
  if (action === "fill") return `Fill · ${detail}`;
  return `Rotate · ${detail}`;
}
