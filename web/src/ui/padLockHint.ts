/** The lock line on the television button strip.
 *
 * One press takes the foe in view. Another press lets go. Releasing the
 * button does not. "Hold in view" and "Let go" sit beside "Hold: block"
 * and read as hold the button, then release it. */
export function padLockHint(locked: boolean, button: string): { text: string; label: string } {
  const name = button.trim() || "the button";
  if (locked) {
    return {
      text: "Press again to let go",
      label: `Press ${name} again to let the foe go`,
    };
  }
  return {
    text: "Press to hold in view",
    label: `Press ${name} to hold the foe in view`,
  };
}
