import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

function levelUpBannerLevel(prev: number | null, next: number): number | null {
  const src = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  const found = src.match(/export function levelUpBannerLevel\(prev: number \| null, next: number\): number \| null \{[\s\S]*?\n\}/);
  if (!found) throw new Error("levelUpBannerLevel is not exported from HudParts");
  const js = stripTypeScriptTypes(found[0].replace(/^export /, ""));
  const fn = new Function(`${js}\nreturn levelUpBannerLevel;`)() as (prev: number | null, next: number) => number | null;
  return fn(prev, next);
}

test("level-up banner stays quiet on mount, including first load and character select", () => {
  assert.equal(levelUpBannerLevel(null, 1), null);
  assert.equal(levelUpBannerLevel(null, 12), null);
});

test("level-up banner stays quiet when the level is unchanged", () => {
  assert.equal(levelUpBannerLevel(4, 4), null);
  assert.equal(levelUpBannerLevel(1, 1), null);
});

test("level-up banner stays quiet when the level falls", () => {
  assert.equal(levelUpBannerLevel(8, 3), null);
  assert.equal(levelUpBannerLevel(2, 1), null);
});

test("level-up banner names the new level only when it rises", () => {
  assert.equal(levelUpBannerLevel(4, 5), 5);
  assert.equal(levelUpBannerLevel(1, 2), 2);
  assert.equal(levelUpBannerLevel(3, 9), 9);
});

test("a session announces a rise and nothing else", () => {
  let prev: number | null = null;
  const see = (level: number) => {
    const shown = levelUpBannerLevel(prev, level);
    prev = level;
    return shown;
  };
  assert.equal(see(1), null);
  assert.equal(see(1), null);
  assert.equal(see(2), 2);
  assert.equal(see(2), null);
  assert.equal(see(1), null);
  assert.equal(see(4), 4);
});

test("the HUD banner reads the live level through that rule", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const hud = readFileSync(new URL("./HudParts.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(app, /<LevelUpBanner level=\{hud\.level\} \/>/);
  assert.match(hud, /levelUpBannerLevel\(seen\.current, level\)/);
  assert.match(hud, /Level \{announce\}/);
  const plate = /\.vm-levelup \{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
  assert.match(plate, /color:\s*var\(--bone\)/);
  assert.match(plate, /var\(--ink\)/);
  assert.match(plate, /var\(--gold\)/);
  assert.match(plate, /border-radius:\s*var\(--r-3xl\)/);
  assert.match(plate, /animation:\s*vm-levelup 4\.2s/);
});
