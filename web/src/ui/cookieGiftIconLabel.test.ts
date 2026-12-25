import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAY_ITEMS } from "../game/data/items.ts";
import { cookieGiftIconLabel } from "./cookieGiftIconLabel.ts";

// Cookie's Blade and Cookie's Pickaxe are drawn as bare groups. The
// shapes do not say which gift is which, so the hover title and the
// accessible name do.
test("each cookie gift drawing is named for its item", () => {
  assert.equal(cookieGiftIconLabel("blade"), "Cookie's Blade");
  assert.equal(cookieGiftIconLabel("pick"), "Cookie's Pickaxe");
  assert.equal(cookieGiftIconLabel("blade"), PLAY_ITEMS.wpn_cookie_blade.name);
  assert.equal(cookieGiftIconLabel("pick"), PLAY_ITEMS.wpn_cookie_pick.name);
  assert.notEqual(cookieGiftIconLabel("blade"), cookieGiftIconLabel("pick"));
});

test("blade and pick drawings share the helper for the name and the hover title", () => {
  const src = readFileSync(new URL("./CookieGiftIcons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { cookieGiftIconLabel } from "./cookieGiftIconLabel";'), "drawings do not use the label helper");
  assert.equal(src.split("cookieGiftIconLabel(").length - 1, 2, "label computed more or less than once per gift");
  assert.ok(src.includes('const name = cookieGiftIconLabel("blade");'), "blade name is not the helper");
  assert.ok(src.includes('const name = cookieGiftIconLabel("pick");'), "pick name is not the helper");
  assert.equal(src.split('role="img" aria-label={name}').length - 1, 2, "a gift drawing has no accessible name");
  assert.equal(src.split("<title>{name}</title>").length - 1, 2, "a gift drawing has no hover title");
  assert.equal(src.includes("aria-hidden"), false, "a named gift drawing is hidden from assistive tech");
  assert.ok(src.includes('d="M16.5 26 L13.5 23.5 L16 20.8 L18.4 22.8 L20 21 L17.6 18.8 L20.2 16 L22.6 18 L24.4 16 L22 14 L24.6 11.2 L27 13.2 L34.5 7 L44 4 L41.5 13.5 L22 32 Z"'), "blade shape changed");
  assert.ok(src.includes('d="M9 43 L33 12"'), "pick haft changed");
  assert.ok(src.includes("<Clock x={19} y={29.4} r={5.4} />"), "blade keyhole moved");
  assert.ok(src.includes("<Clock x={32.6} y={14} r={5.4} />"), "pick keyhole moved");
});
