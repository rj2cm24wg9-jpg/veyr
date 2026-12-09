/**
 * The tamed-dog companion: trust rules only, no rendering. A stray dog is fed, warms to the
 * hero, and then follows; it can be told to stay or to follow again.
 *
 * Pure on purpose: the rendering code (`../play/companion.ts`, the procedural-animals
 * adapter, `engine/rig.ts`) uses TypeScript parameter properties and cannot load under
 * `node --experimental-strip-types`, so the rules live here where the tests can reach them
 * — the same split as the steed (`data/steed.ts` rules + `play/steed.ts` body).
 * The saved shape is plain JSON: `{ species: "dog", seed, trust, mode }`.
 */

export type CompanionMode = "stay" | "follow";
export type CompanionSave = { species: "dog"; seed: number; trust: number; mode: CompanionMode };
export type TrustState = "stray" | "warming" | "trusted";

/** Feeds needed before the dog follows the hero. */
export const DOG_TRUST_THRESHOLD = 3;

export function trustState(trust: number): TrustState {
  return trust >= DOG_TRUST_THRESHOLD ? "trusted" : trust > 0 ? "warming" : "stray";
}

/** Whether the dog follows the hero (trusted, whatever it was last told). */
export const canFollow = (save: CompanionSave) => trustState(save.trust) === "trusted";

/** Read a saved companion back, forgiving anything malformed (a stray dog, not a crash). */
export function readCompanion(value: unknown): CompanionSave {
  if (!value || typeof value !== "object") return { species: "dog", seed: 17, trust: 0, mode: "stay" };
  const v = value as Partial<CompanionSave>;
  return {
    species: "dog",
    seed: Number.isFinite(v.seed) ? Number(v.seed) : 17,
    trust: Number.isFinite(v.trust) ? Math.max(0, Number(v.trust)) : 0,
    mode: v.mode === "follow" ? "follow" : "stay",
  };
}

/** Feed the dog once: +1 trust, capped at the threshold. Returns the new save. */
export function feedCompanion(save: CompanionSave): CompanionSave {
  return { ...save, trust: Math.min(DOG_TRUST_THRESHOLD, save.trust + 1) };
}

/**
 * Stay/follow commands. Following is refused until the dog is trusted (the mode stays
 * whatever it was); staying is always allowed. Returns the new save.
 */
export function commandCompanion(save: CompanionSave, mode: CompanionMode): CompanionSave {
  if (mode === "follow" && !canFollow(save)) return save;
  return { ...save, mode };
}
