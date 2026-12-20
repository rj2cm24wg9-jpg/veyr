export type RoofFootprint = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
export type RoofPosition = Readonly<{ x: number; z: number }>;
export type RoofState =
  | { phase: "ready" }
  | { phase: "warning"; impactAt: number }
  | { phase: "cooldown"; readyAt: number };
export type RoofEvent =
  | { kind: "warn"; impactAt: number }
  | { kind: "impact"; hit: boolean };
export const ROOF_WARNING_MS = 1500;
export const ROOF_COOLDOWN_MS = 8000;

export function stepLooseRoof(
  state: RoofState, now: number, footprint: RoofFootprint, localPlayer: RoofPosition | null,
): { state: RoofState; event?: RoofEvent } {
  const inside = localPlayer !== null
    && localPlayer.x >= footprint.minX && localPlayer.x <= footprint.maxX
    && localPlayer.z >= footprint.minZ && localPlayer.z <= footprint.maxZ;

  switch (state.phase) {
    case "ready": {
      if (!inside) return { state };
      const impactAt = now + ROOF_WARNING_MS;
      return { state: { phase: "warning", impactAt }, event: { kind: "warn", impactAt } };
    }
    case "warning":
      if (now < state.impactAt) return { state };
      return { state: { phase: "cooldown", readyAt: now + ROOF_COOLDOWN_MS }, event: { kind: "impact", hit: inside } };
    case "cooldown":
      return { state: !inside && now >= state.readyAt ? { phase: "ready" } : state };
  }
}
