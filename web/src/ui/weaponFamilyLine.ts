/**
 * One line for the item detail: how this weapon family fights.
 *
 * Reach is metres added to the weapon's own range, the light time is the
 * swing the game already times, and arc is that swing's half-angle. Dagger,
 * axe and greatsword use their own moveset only when that flag is on;
 * otherwise they use the shared moveset. A bow has no light-swing time in
 * its family data, so the line states the shot's arc and the full draw's
 * reach. Families with no moveset say nothing. No number is introduced here.
 */
import { AXE, axeDuration } from "../game/systems/combat/axe.ts";
import { BOW } from "../game/systems/combat/bow.ts";
import { DAGGER, daggerDuration } from "../game/systems/combat/dagger.ts";
import { GREATSWORD, gsDuration } from "../game/systems/combat/greatsword.ts";
import { attackDuration, attackOf } from "../game/systems/combat/movesets.ts";

/** Which family moveset is the one the swing uses. Same flags as `Game.ts`. */
export type FamilyFightFlags = {
  dagger: boolean;
  axe: boolean;
  greatsword: boolean;
  movesets: boolean;
};

function shown(n: number): string {
  return (Math.round(n * 1000) / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

function lightLine(reach: number, seconds: number, arc: number | undefined): string | null {
  if (arc == null) return null;
  return `Fights: reach +${shown(reach)} m, light ${shown(seconds)} s, arc ${shown(arc)}`;
}

export function weaponFamilyLine(family: string, on: FamilyFightFlags): string | null {
  if (family === "bow") {
    const arc = BOW.light[0].arc;
    if (arc == null) return null;
    return `Fights: arc ${shown(arc)}, full draw reach +${shown(BOW.heavy.reach)} m`;
  }
  if (family === "dagger" && on.dagger) return lightLine(DAGGER.light[0].reach, daggerDuration("light1"), DAGGER.light[0].arc);
  if (family === "axe" && on.axe) return lightLine(AXE.light[0].reach, axeDuration("light1"), AXE.light[0].arc);
  if (family === "greatsword" && on.greatsword) return lightLine(GREATSWORD.light[0].reach, gsDuration("light1"), GREATSWORD.light[0].arc);
  if (!on.movesets) return null;
  const blow = attackOf(family, "light1");
  if (!blow) return null;
  return lightLine(blow.reach, attackDuration(family, "light1"), blow.arc);
}
