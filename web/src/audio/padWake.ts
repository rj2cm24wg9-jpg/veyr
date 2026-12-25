/** A controller raises no click, key or touch, so on Xbox nothing would ever start the sound (game/engine/audio.ts).
 *  This looks for a newly pressed button while the sound is not running, and tries again with each press. */
type Pads = ArrayLike<{ buttons: ArrayLike<{ pressed: boolean }> } | null>;

export function padWake(running: () => boolean, wake: () => void, pads: () => Pads): () => void {
  let held = false;
  return () => {
    if (running()) return;
    const down = Array.from(pads()).some((p) => p !== null && Array.from(p.buttons).some((b) => b.pressed));
    if (down && !held) wake();
    held = down;
  };
}

export function wakeByPad(running: () => boolean, wake: () => void): void {
  if (!navigator.getGamepads) return;
  const look = padWake(running, wake, () => navigator.getGamepads());
  window.setInterval(() => document.documentElement.dataset.platform === "xbox" && look(), 100);
}
