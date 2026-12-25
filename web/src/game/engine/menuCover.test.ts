import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { worldHidden } from "./menuCover.ts";

test("every title screen covers the canvas with opaque art, so the world is not drawn behind it", () => {
  assert.equal(worldHidden("title"), true);
  for (const mode of ["select", "create", "play", "bag", "talk", "dead", "reward", "end", "pause", "shop", "journal", "map"] as const)
    assert.equal(worldHidden(mode), false, mode);
});

test("the frame loop asks before it draws", () => {
  const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
  assert.match(game, /if \(!worldHidden\(mode\)\) draw\(rdt\);/);
});

test("the title screens really are opaque: the menu's painting and the one behind Settings and the character list", () => {
  const css = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
  assert.match(css, /\.vm-title-backdrop \{[^}]*inset: 0;[^}]*background: var\(--bg\);/);
  assert.match(css, /\.vm-keyart \{[^}]*inset: 0;[^}]*background: #120f0d /);
  const app = readFileSync(new URL("../../App.tsx", import.meta.url), "utf8");
  assert.match(app, /mode === "title" && <div className="vm-keyart back"/);
  assert.match(app, /<div className="vm-title">\s*<TitleBackdrop \/>/);
});
