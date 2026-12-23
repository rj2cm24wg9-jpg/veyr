/**
 * Your own stamina as a share of its most, 0 to 1. The controls write it from each HUD snapshot (ten a second, and at
 * once after a blow); combat/stagger.ts reads it to show a guard about to go. Kept free of imports so the menus stay light.
 */
export const heroStamina = { share: 1 };
