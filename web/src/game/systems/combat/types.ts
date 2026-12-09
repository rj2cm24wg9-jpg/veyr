/**
 * Combat contract (CB-00). The shapes every combat consumer shares: the moveset data a weapon
 * family attacks with (gameplay design §13.3 schema) and the `HitEvent` one connecting blow
 * produces, read by damage, effects, audio and multiplayer (MP-07 validates it as a payload).
 *
 * Rules:
 * - Timing never lives here. When a blow lands, when the trail draws and when a sound plays come
 *   from `engine/anim/markers.ts` (`hitWindow`, `trail`, `sfxAt`), keyed by `AttackDef.clip`.
 * - `dmg` in a `HitEvent` is before armour; the target's side applies `armourCut` (`rules.ts`).
 * - An attack id is `<family>.<slot>`, e.g. `sword.light2`, `mace.heavy` (`attackId`).
 * - Additive for now: `Game.ts` still resolves swings itself (T-02 has not moved combat into
 *   `systems/combat/`); CB-01..CB-04 switch the consumers to these types.
 */
import type { Family } from "../../data/items.ts";

/** One attack of a moveset (§13.3). `clip` is a markers key (`engine/anim/markers.ts` `CLIPS`). */
export type AttackDef = {
  clip: string;
  stamina: number;
  dmgMul: number;
  poise: number;
  reach: number;
  arc?: number;
  /** hyper-armour from this fraction of the action */
  hyperFrom?: number;
};

export type MoveSpecial = "riposte" | "quickstep" | "cleave" | "slam" | "brace" | "hyperArmour";

/** A weapon family's attacks (§13.3); `MOVESETS` keyed by family arrive with CB-02. */
export type Moveset = {
  light: AttackDef[];
  heavy: AttackDef;
  charged?: AttackDef;
  run?: AttackDef;
  special?: MoveSpecial;
};

export type AttackSlot = "light1" | "light2" | "light3" | "heavy" | "charged" | "run";
export type AttackId = `${string}.${AttackSlot}`;

export const attackId = (family: Family | string, slot: AttackSlot): AttackId => `${family || "fists"}.${slot}`;

/** The attack a moveset makes for a slot (light combo steps clamp to the last light). */
export function attackFor(m: Moveset, slot: AttackSlot): AttackDef | undefined {
  if (slot === "heavy") return m.heavy;
  if (slot === "charged") return m.charged;
  if (slot === "run") return m.run;
  const i = Number(slot.slice(5)) - 1;
  return m.light[Math.min(i, m.light.length - 1)];
}

export type Vec3 = { x: number; y: number; z: number };

/** One blow that connected. */
export type HitEvent = {
  /** who struck: a character id, or a foe's key */
  attacker: string;
  /** who was struck: a foe's key, a boss id, or a character id */
  target: string;
  attack: AttackId;
  /** game clock, seconds */
  t: number;
  /** contact point in world space */
  at: Vec3;
  poise: number;
  /** damage before armour */
  dmg: number;
};

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;

/** Shape check for a `HitEvent` received from elsewhere (the basis of MP-07's checks; not a rate or reach check). */
export function isHitEvent(v: unknown): v is HitEvent {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  const at = e.at as Record<string, unknown> | undefined;
  return (
    str(e.attacker) && str(e.target) && typeof e.attack === "string" && /^[a-z]*\.(light[123]|heavy|charged|run)$/.test(e.attack) &&
    num(e.t) && e.t >= 0 && !!at && num(at.x) && num(at.y) && num(at.z) && num(e.poise) && e.poise >= 0 && num(e.dmg) && e.dmg >= 0
  );
}
