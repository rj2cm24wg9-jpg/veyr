/** Spoken name for the Earthworks Apply button. It disables while a save
 *  is in flight or the plan is not ready, and a disabled control still
 *  has to say which. An empty status is the grid with nothing chosen;
 *  any other status is repeated in the panel's own words. */
export function earthworksApplyLabel(state: {
  work: string;
  valid: boolean;
  busy: boolean;
  status: string;
}): string {
  const name = `Apply ${state.work}`;
  if (state.busy) return `${name}, saving`;
  if (state.valid) return name;
  const reason = state.status.trim();
  return `${name}, ${reason || "choose cells first"}`;
}
