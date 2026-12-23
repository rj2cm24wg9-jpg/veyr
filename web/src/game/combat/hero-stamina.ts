/**
 * What the third-person hero needs to know of your guard; combat/stagger.ts reads both. No imports, so the menus stay light.
 */

/** Your own stamina as a share of its most, 0 to 1. The controls write it from each HUD snapshot (ten a second, and at once after a blow). */
export const heroStamina = { share: 1 };

/** How many blows you have turned aside. guardFeedback (systems/combat/impact.ts) counts each as it lands. */
export const heroParries = { n: 0 };
