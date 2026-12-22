/**
 * Techniques at play: the small amount of state the focused Techniques keep during a fight.
 * No rendering and no world access, so every rule here is tested without the game running.
 * Game.ts tells it what happened (a kill, a parry, a roll, a cast) and asks what follows.
 * Times are the game's play clock, in seconds.
 */
import { TECH, type TechniqueId } from "../data/disciplines.ts";

export type Techniques = ReturnType<typeof createTechniques>;

export function createTechniques() {
  let focus = new Set<TechniqueId>();
  let rushUntil = -1;
  let kindledUntil = -1;
  let slipUntil = -1;
  let standAt = -Infinity;
  let nockUntil = -1;

  const has = (id: TechniqueId) => focus.has(id);

  return {
    has,
    /** Replace what is in focus. A Technique taken out of focus forgets what it had primed. */
    setFocus(ids: readonly TechniqueId[]) {
      focus = new Set(ids);
      if (!has("bloodrush")) rushUntil = -1;
      if (!has("kindled")) kindledUntil = -1;
      if (!has("slipstream")) slipUntil = -1;
      if (!has("quicknock")) nockUntil = -1;
    },
    /** A new life: nothing primed carries over. The Last Stand cooldown does (it is the cost of the last one). */
    reset() {
      rushUntil = kindledUntil = slipUntil = nockUntil = -1;
    },

    // ---- Melee
    /** A foe fell to this character. True when Bloodrush is now primed. */
    kill(t: number): boolean {
      if (!has("bloodrush")) return false;
      rushUntil = t + TECH.rushWindow;
      return true;
    },
    /** Is the next blow a certain critical? */
    rush: (t: number) => has("bloodrush") && t <= rushUntil,
    /** The primed blow landed. */
    spendRush() {
      rushUntil = -1;
    },
    /** How much wider this swing sweeps (1 = as the weapon swings). */
    arcMul: (slot: string) => (has("reaping") && slot === "light3" ? TECH.reapArc : 1),
    /** How much further this swing reaches, in metres. */
    reachAdd: (slot: string) => (has("reaping") && slot === "light3" ? TECH.reapReach : 0),

    // ---- Guard
    /** Metres around a parry in which other foes reel too (0 = only the one parried). */
    shockRadius: () => (has("shockguard") ? TECH.shockRadius : 0),
    /** Seconds until Last Stand can save this character again (0 = ready, or not in focus). */
    standWait: (t: number) => (has("laststand") ? Math.max(0, standAt + TECH.standCooldown - t) : 0),
    /**
     * A blow of `dmg` is about to land on a character with `hp` left. Returns the damage to apply:
     * unchanged, or one short of a killing blow when Last Stand answers (and its cooldown starts).
     */
    lastStand(t: number, hp: number, dmg: number): { dmg: number; saved: boolean } {
      if (!has("laststand") || hp <= 1 || dmg < hp || t < standAt + TECH.standCooldown) return { dmg, saved: false };
      standAt = t;
      return { dmg: hp - 1, saved: true };
    },

    // ---- Ember
    /** A cast left the hand. True when the weapon is now kindled. */
    cast(t: number): boolean {
      if (!has("kindled")) return false;
      kindledUntil = t + TECH.kindleWindow;
      return true;
    },
    kindled: (t: number) => has("kindled") && t <= kindledUntil,
    spendKindled() {
      kindledUntil = -1;
    },

    // ---- A clean roll (an attack rolled through) feeds three Techniques
    /**
     * What a roll through an attack sets off. `cinder`: scatter fire. `slip`: stamina back and a burst of speed.
     * `nock`: the next arrow is readied (Quick Nock).
     */
    dodge(t: number): { cinder: boolean; slip: boolean; nock: boolean } {
      const slip = has("slipstream");
      if (slip) slipUntil = t + TECH.slipWindow;
      const nock = has("quicknock");
      if (nock) nockUntil = t + TECH.nockWindow;
      return { cinder: has("cinderstep"), slip, nock };
    },
    /** Movement speed multiplier right now. */
    speedMul: (t: number) => (has("slipstream") && t <= slipUntil ? TECH.slipSpeed : 1),

    // ---- Archer
    /** Metres a shot from this slot carries past the bow's own line (Steady Draw: a full draw only). */
    drawReach: (slot: string) => (has("steadydraw") && slot === "heavy" ? TECH.drawReach : 0),
    /** How much harder a shot from this slot lands (1 = as the bow looses). */
    drawMul: (slot: string) => (has("steadydraw") && slot === "heavy" ? TECH.drawDmg : 1),
    /** Is the next arrow a certain critical? */
    nocked: (t: number) => has("quicknock") && t <= nockUntil,
    /** The readied arrow was loosed (it is spent whether or not it lands). */
    spendNock() {
      nockUntil = -1;
    },

    // ---- Wayfarer
    /** Metres at which unfound caches and stones show on the minimap (0 = they do not). */
    glintRange: () => (has("glint") ? TECH.glintRange : 0),
  };
}
