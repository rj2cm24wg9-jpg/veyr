/**
 * Finishers on staggered humanoids (CB-15, CT-06).
 *
 * A humanoid foe that is staggered and under 30% HP can be finished by the next blow: it falls at once,
 * and the player cannot be hurt for the length of the finisher. Never on bosses, never on beasts, never on
 * a foe another client runs (a puppet in a shared world). Pure rules; `Game.ts` applies them behind
 * `veyrmarch.ff.cb15` (off by default: nothing changes with the flag off).
 *
 * Bosses are kept out by an allow-list, not a block-list: only kinds named here can ever be finished, so a
 * new boss, elite or beast is safe by default. The zone bosses are not `Mob`s at all.
 */

/** Foe kinds that stand and fight like people. */
export const HUMANOID_KINDS: ReadonlySet<string> = new Set([
  "bandit", "deserter", "soldier", "redcap", "goblin", "drowned", "black_guard", "keep_knight", "undead_knight", "skeleton", "crypt_dead",
]);

/** HP fraction below which a staggered foe can be finished. */
export const FINISH_BELOW = 0.3;
/** Seconds the player is invulnerable while the finisher plays. */
export const FINISH_IFRAME = 0.9;

export type FinishTarget = { kind: string; state: string; hp: number; max: number; alive: boolean; puppet?: boolean };

export function isHumanoid(kind: string): boolean {
  return HUMANOID_KINDS.has(kind);
}

/** Whether a blow on this foe now is a finisher. */
export function finishable(m: FinishTarget): boolean {
  return m.alive && !m.puppet && isHumanoid(m.kind) && m.state === "stagger" && m.max > 0 && m.hp > 0 && m.hp / m.max < FINISH_BELOW;
}

/** The blow a finisher deals: enough to end the foe, never less than the blow itself. */
export function finishDamage(m: { hp: number }, dmg: number): number {
  return Math.max(dmg, Math.ceil(m.hp));
}

/** The player's invulnerability after a finisher: never shortens one already running. */
export function finishIframe(current: number): number {
  return Math.max(current, FINISH_IFRAME);
}
