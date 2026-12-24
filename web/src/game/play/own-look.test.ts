import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { PLAY_ITEMS } from "../data/items.ts";
import { FLIPPER_URL, LONGSWORD_URL } from "./boss-arms.ts";
import { COOKIE_BLADE_URL, COOKIE_PICK_URL } from "./cookie-gifts.ts";
import { HEARTWOOD_HATCHET_URL } from "./heartwood-hatchet.ts";
import { CROWNBREAKER_URL } from "./king-arms.ts";
import { SMACKO_URL } from "./smacko.ts";
import { THORN_MAUL_URL } from "./thorn-maul.ts";
import { weaponModel } from "./weapons.ts";

const read = (path: string) => readFileSync(new URL("../../../" + path, import.meta.url), "utf8");
const icons = read("src/ui/icons.tsx"), game = read("src/game/Game.ts"), register = readFileSync(new URL("../../../../Docs/art/ASSET_REGISTER.csv", import.meta.url), "utf8");

// These once merged with nothing asking for them, and the game went on drawing the plain shapes.
for (const [id, look, url] of [
  ["wpn_cookie_blade", "cookie-blade", COOKIE_BLADE_URL],
  ["wpn_cookie_pick", "cookie-pick", COOKIE_PICK_URL],
  ["wpn_bram_maul", "thorn-maul", THORN_MAUL_URL],
  ["wpn_heartwood_axe", "heartwood-hatchet", HEARTWOOD_HATCHET_URL],
  ["wpn_smacko", "smacko", SMACKO_URL],
  ["wpn_stevie_flipper", "flipper", FLIPPER_URL],
  ["wpn_finlay_longsword", "longsword", LONGSWORD_URL],
  ["wpn_crownbreaker_axe", "crownbreaker", CROWNBREAKER_URL],
] as const) test(`${id} is drawn in its own look, with its own icon and a registered model`, () => {
  assert.ok(PLAY_ITEMS[id], "a player can have it");
  assert.ok(weaponModel(id).getObjectByName(look), `drawn as ${look}`);
  assert.ok(existsSync(new URL("../../../public" + url, import.meta.url)), url);
  assert.equal(register.split("\n").filter((r) => r.startsWith(url.slice(1) + ",")).length, 1, "one register row");
  assert.ok(icons.includes(`if (id === "${id}") return <`), "icon");
});

test("the game dresses the hero in the worn trinket after the skin takes its pose", () => {
  assert.equal(game.split("trinketWear.update(").length, 2);
  assert.match(game, /playerSkin\?\.sync\(\);\s*trinketWear\.update\(items, playerRig, playerSkin, dt, /);
});

test("each weapon handed out is its own object", () => assert.notEqual(weaponModel("wpn_smacko"), weaponModel("wpn_smacko") as THREE.Object3D));
