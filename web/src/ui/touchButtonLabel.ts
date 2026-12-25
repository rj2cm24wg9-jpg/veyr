/** Spoken name for the Ember touch button. The dim class is visual only. */
export function emberLabel(ready: boolean): string {
  return ready ? "Ember, ready" : "Ember, not ready";
}

/** Spoken name for the Block touch button. A shield keeps the plain name. */
export function blockLabel(shield: boolean): string {
  return shield ? "Block" : "Block, no shield";
}
