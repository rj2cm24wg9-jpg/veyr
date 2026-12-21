/**
 * smoke-label.ts — visible HUD helper, wire-ready.
 *
 * Provides a human-readable label describing
 * whether a chimney is currently smoking.
 */

/**
 * Return a visible smoke status label.
 */
export function smokeLabel(smoking: boolean): string {
  return smoking ? "Chimney smoking" : "Chimney cold";
}
