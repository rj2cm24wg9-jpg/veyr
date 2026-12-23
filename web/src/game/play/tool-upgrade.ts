/**
 * Some tool recipes are an upgrade: the Copper Pick is made from the Stone Pick. Crafting never puts a
 * pick in your hand by itself (it would push a sword out of it), so using up the one you held left you
 * bare-handed. This answers only that case: which new stack to put back in the hand, if any.
 */
export type Held = { uid: string; id: string; equipped: boolean; slot: string };
export type ToolUpgrade = { before: readonly Held[]; made: string; inputs: readonly string[] };

const inHand = (s: Held) => s.equipped && s.slot === "main";

export function handBackAfterUpgrade({ before, made, inputs }: ToolUpgrade, after: readonly Held[]): string | null {
  const held = before.find(inHand);
  if (!held || !inputs.includes(held.id) || after.some(inHand)) return null;
  return after.find((s) => s.id === made && s.slot === "main")?.uid ?? null;
}
