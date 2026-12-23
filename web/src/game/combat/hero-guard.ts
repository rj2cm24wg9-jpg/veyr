/**
 * What the game already knows of your own guard, gathered for the things that show it: the third-person hero and the
 * foe's wind-up (stagger.ts, parry-cue.ts) and the plaque under the fight (ui/GuardRead.tsx). It decides nothing.
 * No imports, so the menus stay light.
 */

/** The parry window before Still Hand widens it (s): `hurtPlayer` in Game.ts. */
export const PARRY_WINDOW = 0.22;
/** How long the plaque names a landed riposte, and how long after a parry it shows the Mark (s). */
const LANDED = 1.8, TOLD = 2.4;

export const heroGuard = {
  /** game seconds, counted by the hero's own pose, so a held frame or a pause holds these too */
  clock: 0,
  /** stamina as a share of its most, 0 to 1: from each HUD snapshot (ten a second, and at once after a blow) */
  stamina: 1,
  /** blows turned aside: guardFeedback (systems/combat/impact.ts) counts each as it lands */
  parries: 0,
  parryAt: -99,
  /** the multiplier riposteFor gave the swing now being resolved (1: no riposte), and the last one that landed */
  swing: 1,
  landed: 1,
  landAt: -99,
  /** Still Hand as markBonuses (data/marks.ts) last read it: parries so far, the next rank's count, ranks held */
  mark: { have: 0, need: 8, rank: 0, wider: 0 },
};

export function noteParry() {
  heroGuard.parries++;
  heroGuard.parryAt = heroGuard.clock;
}

/** A blow of yours connected; true if it was the riposte. */
export function noteLanded(): boolean {
  if (heroGuard.swing <= 1) return false;
  heroGuard.landed = heroGuard.swing;
  heroGuard.landAt = heroGuard.clock;
  return true;
}

export type GuardLine = { tone: "open" | "won" | "mark"; title: string; note: string; fill: number };

/** What the plaque says now: strike, what the riposte did, and how far the parries have brought Still Hand. */
export function guardLine(g: typeof heroGuard, window: number): GuardLine | null {
  const parried = g.clock - g.parryAt, won = g.clock - g.landAt;
  const m = g.mark, held = m.rank ? ` ${"I".repeat(m.rank)}` : "";
  const top = m.rank >= 3;
  const note = top ? `Still Hand${held} · widest parry` : `Still Hand${held} · ${Math.min(m.have, m.need)} of ${m.need} parries to a wider window`;
  const fill = top ? 1 : Math.min(1, m.have / m.need);
  if (g.landAt >= g.parryAt && g.landAt > 0) return won >= LANDED ? null : { tone: "won", title: `Riposte ×${g.landed}`, note, fill };
  if (parried < window) return { tone: "open", title: "Strike now", note: "Parried: your next light blow hits harder", fill: 1 - parried / window };
  if (parried < TOLD) return { tone: "mark", title: "Parried", note, fill };
  return null;
}
