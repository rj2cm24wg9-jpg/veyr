/**
 * Hover text for the per-row Reset button.
 * Bindings sets both `title` and `aria-label` from this one string.
 */
export function bindingResetTitle(name: string, defaults: readonly string[]): string {
  return `Reset ${name} to ${defaults.join(" or ")}`;
}

/**
 * Hover text for the per-row Cancel button.
 * Bindings sets `title` from this, and the accessible name is the same words.
 */
export function bindingCancelTitle(name: string): string {
  return `Cancel changing ${name}`;
}
