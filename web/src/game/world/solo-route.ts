import { ZONES, type ZoneId } from "../data/zones.ts";

/** A landing in the current zone, in world coordinates. The game determines floor height. */
export type MovePlayerTarget = { zone: ZoneId; x: number; z: number };
export type MovePlayerResult =
  | { ok: true; at: MovePlayerTarget }
  | { ok: false; reason: "solo-only" | "not-ready" | "invalid-target" | "blocked" | "save-failed" };
export type MovePlayer = (target: MovePlayerTarget) => Promise<MovePlayerResult>;

export function soloRouteMove(context: {
  session: () => { solo: boolean; zone: ZoneId; ready: boolean } | null;
  blocked: (at: MovePlayerTarget) => boolean;
  move: (at: MovePlayerTarget) => Promise<boolean>;
}): MovePlayer {
  return async (target) => {
    const session = context.session();
    if (!session?.solo) return { ok: false, reason: "solo-only" };
    if (!session.ready) return { ok: false, reason: "not-ready" };
    if (!target || typeof target !== "object") return { ok: false, reason: "invalid-target" };
    const { zone, x, z } = target;
    if (zone !== session.zone || !Number.isFinite(x) || !Number.isFinite(z))
      return { ok: false, reason: "invalid-target" };
    const { ox, bounds: b, indoor } = ZONES[zone];
    const pad = indoor ? 0.5 : 6;
    if (x - ox < b.minX + pad || x - ox > b.maxX - pad || z < b.minZ + pad || z > b.maxZ - pad)
      return { ok: false, reason: "invalid-target" };
    const at = { zone, x, z };
    if (context.blocked(at)) return { ok: false, reason: "blocked" };
    try {
      return await context.move(at) ? { ok: true, at } : { ok: false, reason: "not-ready" };
    } catch {
      return { ok: false, reason: "save-failed" };
    }
  };
}
