import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { smackoIconDecor } from "./smackoIconLabel.ts";

// The chewed blade, red collar and bell are the weapon's picture.
// The bag, the hotbar and the reward card already say "Smacko", so the
// drawing is decorative: hidden, and not a tab stop. A title here would
// name it a second time.

test("Smacko's drawing is hidden and not focusable", () => {
  assert.deepEqual(smackoIconDecor(), { ariaHidden: "true", focusable: "false" });
});

test("the decorative mark does not invent a second name", () => {
  const decor = smackoIconDecor();
  assert.equal("aria-label" in decor, false);
  assert.equal("title" in decor, false);
  assert.equal(Object.keys(decor).length, 2);
});

test("SmackoArt applies that mark on the drawing and keeps the picture", () => {
  const src = readFileSync(new URL("./SmackoIcon.tsx", import.meta.url), "utf8");
  assert.match(src, /import \{ smackoIconDecor \} from "\.\/smackoIconLabel";/);
  assert.match(src, /const decor = smackoIconDecor\(\);/);
  assert.match(
    src,
    /<g aria-hidden=\{decor\.ariaHidden\} focusable=\{decor\.focusable\} fill="none" stroke="#17110c" strokeWidth=\{1\.8\} strokeLinejoin="round" strokeLinecap="round">/,
  );
  assert.equal(src.includes("<title"), false, "drawing grew a hover title");
  assert.equal(src.includes("aria-label"), false, "drawing grew its own name");
  assert.equal(src.includes('role="img"'), false, "drawing is exposed as an image");
  assert.ok(src.includes('d="M15.5 26 L20.5 21 L22.8 22 L23 18.6 L27 14.6 L29.4 15.6 L29.4 12.2 L36 6.4 L44 4 L42.6 12.6 L22 33 Z"'), "blade path changed");
  assert.ok(src.includes('stroke="#9a2a22"'), "red collar changed");
  assert.ok(src.includes('<circle cx={29.6} cy={39.6} r={5} fill="#b5893a" />'), "bell changed");
});
