/** Plain words for the stick dead-zone sliders.
 *
 * The label is the term "dead zone" and the readout is only a percent.
 * Neither says that leans up to that percent are ignored, which stick
 * walks or turns the view, or that a higher number stops a resting stick
 * from moving you. The narrow readout stays the percent. */
export const padDeadZoneHint =
  "Dead zone is how far the stick can lean and still do nothing. Raise it if the character walks or the view turns while the stick is resting.";

export function padDeadZoneValueText(stick: "left" | "right", percent: number): string {
  const rest = stick === "left"
    ? "Leans of the left stick up to this do nothing. Past it, you walk."
    : "Leans of the right stick up to this do nothing. Past it, the view turns.";
  return `${percent}%. ${rest}`;
}
