import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PropertyBinding } from "three";
import { stowedWeaponId } from "../systems/hotbar.ts";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

test("a weapon put away lies on another player's back where it lies on your own", () => {
  const at = (src: string) => /STOW = \{ at: (\[[^\]]+\])[^,]*, rot: (\[[^\]]+\])/.exec(src)?.slice(1).join(" ");
  assert.ok(at(read("../Game.ts")));
  assert.equal(at(read("./held.ts")), at(read("../Game.ts")));
});

test("other players' hands are never looked up by the name in the model file, which the loader changes", () => {
  // three drops the colon, so a search for the file's own name finds nothing and the weapon hangs in a hand nobody sees
  assert.equal(PropertyBinding.sanitizeNodeName("mixamorig:RightHand"), "mixamorigRightHand");
  assert.doesNotMatch(read("./remote.ts"), /makeMeshyPlayer|mixamorig:/);
});

test("the back carries what was put away last: a weapon before a tool, never what is in the hand", () => {
  assert.equal(stowedWeaponId(["wpn_iron_pick", "wpn_iron_sword"], "wpn_hunting_bow"), "wpn_iron_sword");
  assert.equal(stowedWeaponId(["wpn_iron_pick"], "wpn_iron_sword"), "wpn_iron_pick");
  assert.equal(stowedWeaponId(["wpn_iron_sword", "wpn_fists"], "wpn_iron_sword"), null);
  assert.equal(stowedWeaponId(["no_such_thing"], "wpn_fists"), null);
});
