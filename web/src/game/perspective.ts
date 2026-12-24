/** A device preference, deliberately outside character saves and realm snapshots. */
export type View = { first: boolean; fov: number; sensitivity: number; bob: number };
const key = "veyrmarch.view";
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** Slider bounds in Settings derive from these clamps; retune here only. */
export const VIEW_RANGES = { fov: [55, 95], sensitivity: [20, 220], bob: [0, 100] } as const;
export function sanitize(v?: Partial<View> | null): View {
  const n = (x: unknown, fallback: number, range: readonly [number, number]) =>
    typeof x === "number" && Number.isFinite(x) ? clamp(x, range[0], range[1]) : fallback;
  return { first: v?.first === true, fov: n(v?.fov, 73, VIEW_RANGES.fov),
    sensitivity: n(v?.sensitivity, 100, VIEW_RANGES.sensitivity), bob: n(v?.bob, 35, VIEW_RANGES.bob) };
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

/** Where a tilt of the camera behind the shoulder has the player looking: past half a radian the look is steeper than the tilt. */
export const shoulderLook = (tilt: number) => tilt + Math.max(0, tilt - 0.55) * 0.92;
/** The shoulder camera's tilt for a look, so that changing cameras never changes what is looked at. */
export const shoulderTilt = (look: number) => (look <= 0.55 ? look : (look + 0.55 * 0.92) / 1.92);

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
