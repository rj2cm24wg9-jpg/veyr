import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compassTurn, lineCount, needShort } from "./trackerCount.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the count at the end of a quest's detail line is read; places, single foes and other numbers are not", () => {
  assert.deepEqual(lineCount("The forest north of Hearthfen · 2/5"), { have: 2, n: 5 });
  assert.deepEqual(lineCount("Creek banks, north of the palisade · 0/12"), { have: 0, n: 12 });
  assert.deepEqual(lineCount("0/4"), { have: 0, n: 4 });
  for (const none of ["", "North-east of Harrenvale", "Dodge the bow · 0/1", "Waystone 2/5 stands by the road"]) assert.equal(lineCount(none), null, none);
});

test("a folded card counts the first thing it is short of, and nothing once all is gathered", () => {
  const needs = [{ id: "a", have: 5, n: 5 }, { id: "b", have: 0, n: 1 }, { id: "c", have: 0, n: 2 }];
  assert.equal(needShort(needs)?.id, "b");
  assert.equal(needShort([{ have: 1, n: 1 }]), null);
  assert.equal(needShort([]), null);
});

test("an objective off the compass strip says which way to turn", () => {
  const span = Math.PI * 0.9;
  assert.equal(compassTurn(0, span), null);
  assert.equal(compassTurn(span / 2, span), null);
  assert.equal(compassTurn(span / 2 + 0.01, span), "right");
  assert.equal(compassTurn(-2, span), "left");
});

test("a card's step is never shown beside its title while something is still to be counted", () => {
  const src = read("./FirstLoop.tsx");
  assert.match(src, /!done && !short && <small className="vm-loop-of">/);
  assert.match(src, /short && !open && <small className="vm-tracker-count">/);
});

test("on a phone only a new objective opens the quest card; a new count is read on the folded line", () => {
  assert.match(read("./FirstLoop.tsx"), /useFold\(card \? card\.title : null, SHORT_PHONE\)/);
  const parts = read("./HudParts.tsx");
  assert.match(parts, /setTimeout\(\(\) => setOpen\(false\), NEWS_MS\)/);
  assert.match(parts, /\}, \[phone, title\]\);/);
});
