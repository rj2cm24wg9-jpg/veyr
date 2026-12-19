/** A device preference, deliberately outside character saves and realm snapshots. */
export type View = { first: boolean; fov: number; sensitivity: number; bob: number };
const key = "veyrmarch.view";
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export function sanitize(v?: Partial<View> | null): View {
  const n = (x: unknown, fallback: number, min: number, max: number) =>
    typeof x === "number" && Number.isFinite(x) ? clamp(x, min, max) : fallback;
  return { first: v?.first === true, fov: n(v?.fov, 73, 55, 95),
    sensitivity: n(v?.sensitivity, 100, 20, 220), bob: n(v?.bob, 35, 0, 100) };
}
export function readView(): View {
  try { return sanitize(JSON.parse(localStorage.getItem(key) ?? "null")); }
  catch { return sanitize(); }
}
export function saveView(v: View) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private browsing */ }
}

export const pitchLimit = (pitch: number, first: boolean) =>
  first ? clamp(pitch, -1.4, 1.51) : clamp(pitch, -0.15, 1.05);

/** Angular miss from an upright target, padded for a thumb. Range and eligibility
 * are still checked by each interaction. Exclude things behind the near plane. */
export function aimScore(dx: number, dz: number, yaw: number, pitch: number,
  eyeAboveBase: number, height: number, radius: number) {
  const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
  if (forward < 0 && Math.hypot(dx, dz) > radius) return Infinity;
  const depth = Math.max(0.01, forward);
  const high = Math.atan2(eyeAboveBase - height, depth);
  const low = Math.atan2(eyeAboveBase + 0.12, depth);
  const vertical = Math.max(0, high - pitch, pitch - low);
  const horizontal = Math.atan2(Math.max(0, side - radius), depth);
  if (horizontal > 0.10 || vertical > 0.14) return Infinity;
  return 5 * (horizontal + vertical) + side + depth * 0.12 + Math.abs(pitch - (high + low) / 2) * 0.18;
}

export function eyeHeight(base: number, floor: number, ceiling: number, height: number,
  seat: number | null, bob: number) {
  return Math.max(floor + 0.16, Math.min(ceiling - 0.16, base + (seat === null ? height - 0.13 : seat + 0.76) + bob));
}
