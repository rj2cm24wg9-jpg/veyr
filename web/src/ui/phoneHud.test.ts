import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the phone HUD sheet loads after styles.css, so its lanes win", () => {
  const main = read("../main.tsx");
  assert.ok(main.indexOf('import "./styles.css"') >= 0);
  assert.ok(main.indexOf('import "./ui/phoneHud.css"') > main.indexOf('import "./styles.css"'));
});

test("every phone HUD rule is limited to small touch screens", () => {
  const css = read("./phoneHud.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const heads = css.split("\n}").map((b) => b.trim().split("{")[0].trim()).filter(Boolean);
  assert.ok(heads.length > 0);
  for (const head of heads) {
    assert.match(head, /^@media /, `rule outside a media query: ${head}`);
    for (const query of head.slice(7).split(",")) {
      assert.match(query, /\(pointer: coarse\)/, query);
      assert.match(query, /\(max-height: (460|360)px\)|\(orientation: portrait\) and \(max-width: 600px\)/, query);
    }
  }
});

test("the quest details start folded only on landscape phones, and a kept choice wins", () => {
  const src = read("./HudParts.tsx");
  assert.match(src, /SHORT_PHONE = "\(orientation: landscape\) and \(max-height: 460px\) and \(pointer: coarse\)"/);
  assert.match(src, /kept === null \? !window\.matchMedia\(SHORT_PHONE\)\.matches : kept !== "0"/);
});

test("a phone's quest cards open for each new step and then fold; larger screens never fold", () => {
  const fold = read("./useFold.ts");
  assert.match(fold, /setTimeout\(\(\) => setOpen\(false\), NEWS_MS\)/);
  assert.match(fold, /open: !phone \|\| open/);
  for (const card of ["./MealCard.tsx", "./ToyLead.tsx"]) assert.match(read(card), /phone && <button type="button" className="vm-fold" aria-expanded=\{open\}/, card);
  assert.match(read("./FirstLoop.tsx"), /const open = fold\.phone \? fold\.open : wide;/);
});

test("a quest card folds for the subtitles on the very screens where they need its room", () => {
  const tight = /const TIGHT = "([^"]+)"/.exec(read("./useFold.ts"))?.[1];
  assert.ok(tight && read("./captions.css").includes(`@media ${tight} {`));
  // and until they are done there is nothing to tap: a tap that could not open it was kept, and opened it for good afterwards
  assert.match(read("./useFold.ts"), /return \{ phone: phone && !talking, /);
});
