/**
 * Visible HUD helper, wire-ready.
 * Provides a human-readable label for the gate state.
 */

const GATE_OPEN_LABEL = "Gate open";
const GATE_CLOSED_LABEL = "Gate closed";

export function gateLabel(open: boolean): string {
  return open ? GATE_OPEN_LABEL : GATE_CLOSED_LABEL;
}
