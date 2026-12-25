/** Hover text and accessible name for one craft-quantity step.
 *  A step that can move says "One fewer" or "One more". A step that
 *  cannot says why: already at 1, already at max, or busy. Busy wins
 *  when the count is also at a stop. */
export function craftQtyStepLabel(
  direction: "fewer" | "more",
  n: number,
  max: number,
  busy: boolean,
): { ariaLabel: string; title: string } {
  const action = direction === "fewer" ? "One fewer" : "One more";
  let reason = "";
  if (busy) reason = "busy";
  else if (direction === "fewer" && n <= 1) reason = "already at 1";
  else if (direction === "more" && n >= max) reason = "already at max";
  const spoken = reason ? `${action}, ${reason}` : action;
  return { ariaLabel: spoken, title: spoken };
}
