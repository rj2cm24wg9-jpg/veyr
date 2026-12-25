/**
 * Visible reason Reset to defaults cannot be used.
 * The button is disabled when no key was rebound. Its accessible name
 * already says why. The face of the control does not, unlike the
 * "custom" mark on a rebound key beside it.
 * When something is custom there is nothing to explain, so the line is empty.
 * Only a strict true counts: a missing flag must not claim the keys are stock.
 */
export function bindingDefaultsReason(noCustoms: boolean): string {
  return noCustoms === true ? "No custom bindings to reset." : "";
}
