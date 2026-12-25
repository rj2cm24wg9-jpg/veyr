/** A stored override code means the player rebound this action. An empty code is not a binding. */
export function bindingIsCustom(override: string | undefined): boolean {
  return typeof override === "string" && override.length > 0;
}

/** Visible status under the key. Empty while the binding is still the default. */
export function bindingCustomMark(custom: boolean): "custom" | "" {
  return custom ? "custom" : "";
}

/** Accessible name of the change button when it is not waiting for a key. */
export function bindingChangeLabel(name: string, keyLabels: readonly string[], custom: boolean): string {
  const spoken = keyLabels.join(" or ");
  const base = spoken ? `Change ${name}: ${spoken}` : `Change ${name}`;
  return custom ? `${base}, custom` : base;
}

/** Tooltip. A custom binding names the default it replaced. */
export function bindingKeyTitle(defaultLabels: readonly string[], custom: boolean): string {
  if (!custom) return "Default binding.";
  const defaults = defaultLabels.join(" / ");
  return defaults ? `Custom binding. Default is ${defaults}.` : "Custom binding.";
}
