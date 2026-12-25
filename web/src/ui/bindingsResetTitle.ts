/** Tooltip for a row's Reset. Same sentence as its accessible name. */
export function bindingResetTitle(name: string, defaultLabels: readonly string[]): string {
  return `Reset ${name} to ${defaultLabels.join(" or ")}`;
}

/** Tooltip for Cancel while a row is waiting for a key. */
export function bindingCancelTitle(name: string): string {
  return `Cancel changing ${name}`;
}

/** Tooltip for Reset to defaults. A disabled button says there is nothing custom. */
export function bindingDefaultsTitle(noCustoms: boolean): string {
  return noCustoms ? "Reset to defaults, no custom bindings" : "Reset to defaults";
}
