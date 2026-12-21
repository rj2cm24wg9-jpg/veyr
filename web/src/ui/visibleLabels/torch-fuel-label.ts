/**
 * Visible HUD helper – formats torch fuel remaining for on-screen display.
 * Wire-ready: pure function, no side-effects.
 */

export function torchFuelLabel(seconds: number): string {
  if (seconds <= 0) {
    return "Torch out";
  }

  if (seconds < 60) {
    return `Torch ${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remaining = seconds - minutes * 60;
  return `Torch ${minutes}m ${remaining}s`;
}
