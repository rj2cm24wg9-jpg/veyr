import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardReadLabel } from "./guardReadLabel.ts";

// The spoils, count, and fight plaques announce their words and show them,
// but a hover had no title. The title is those same words.

test("a plaque title is the title line and the note, in that order", () => {
  assert.equal(
    guardReadLabel("Strike now", "Parried: your next light blow hits harder"),
    "Strike now Parried: your next light blow hits harder",
  );
  assert.equal(
    guardReadLabel("Dodge", "This blow cannot be parried"),
    "Dodge This blow cannot be parried",
  );
  assert.equal(
    guardReadLabel("Dodge", "It falls where the ring is: roll or step out"),
    "Dodge It falls where the ring is: roll or step out",
  );
  assert.equal(
    guardReadLabel("Too early", "Raise your shield as the star closes"),
    "Too early Raise your shield as the star closes",
  );
  assert.equal(
    guardReadLabel("Struck", "A star can be parried: raise as it closes"),
    "Struck A star can be parried: raise as it closes",
  );
  assert.equal(
    guardReadLabel("Struck", "A red cross cannot be parried: roll through it"),
    "Struck A red cross cannot be parried: roll through it",
  );
  assert.equal(
    guardReadLabel("Dodged", "Ghoststep · 2 of 5 clean rolls to a lighter roll"),
    "Dodged Ghoststep · 2 of 5 clean rolls to a lighter roll",
  );
  assert.equal(
    guardReadLabel("Dodged", "Ghoststep III · lightest roll"),
    "Dodged Ghoststep III · lightest roll",
  );
  assert.equal(
    guardReadLabel("Riposte ×3", "Still Hand II · 4 of 6 parries to a wider window"),
    "Riposte ×3 Still Hand II · 4 of 6 parries to a wider window",
  );
  assert.equal(
    guardReadLabel("Parried", "Still Hand · 0 of 3 parries to a wider window"),
    "Parried Still Hand · 0 of 3 parries to a wider window",
  );
  assert.equal(
    guardReadLabel("Parried", "Still Hand III · widest parry"),
    "Parried Still Hand III · widest parry",
  );
});

test("spoils title the headline and the goods, and a count is only the count", () => {
  assert.equal(
    guardReadLabel("Spoils", "+2 Bone · +1 Hide · +12 XP · Thin the Pack 2/5"),
    "Spoils +2 Bone · +1 Hide · +12 XP · Thin the Pack 2/5",
  );
  assert.equal(guardReadLabel("Foes felled", "Thin the Pack complete"), "Foes felled Thin the Pack complete");
  assert.equal(guardReadLabel("+2 Bone · Thin the Pack 2/5"), "+2 Bone · Thin the Pack 2/5");
  assert.equal(guardReadLabel("Parried", "+2 Bone · Thin the Pack 2/5"), "Parried +2 Bone · Thin the Pack 2/5");
});

test("an empty part adds no extra word", () => {
  assert.equal(guardReadLabel("Blocked", ""), "Blocked");
  assert.equal(
    guardReadLabel("Blocked", "A red cross cannot be parried: roll through it"),
    "Blocked A red cross cannot be parried: roll through it",
  );
  assert.equal(guardReadLabel("", "A red cross cannot be parried: roll through it"), "A red cross cannot be parried: roll through it");
  assert.equal(guardReadLabel("", ""), "");
  assert.equal(guardReadLabel("Spoils", ""), "Spoils");
});

test("each guard status plaque titles the words it shows", () => {
  const src = readFileSync(new URL("./GuardRead.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { guardReadLabel } from "./guardReadLabel";'), "plaques do not use the title helper");
  assert.ok(
    src.includes('role="status" title={guardReadLabel(spoils.title, spoils.note)}><strong>{spoils.title}</strong><span>{spoils.note}</span>'),
    "spoils plaque does not title the headline and the note",
  );
  assert.ok(
    src.includes('className="vm-guard-read is-count" role="status" title={guardReadLabel(said.text)}>{won}</div>'),
    "count plaque does not title the count",
  );
  assert.ok(
    src.includes('role="status" title={guardReadLabel(line.title, won ? said.text : line.note)}>'),
    "fight line does not title the words it shows",
  );
  assert.equal(src.split("guardReadLabel(").length - 1, 3, "guard status title is not set once on each plaque");
  assert.ok(src.includes("<strong>{line.title}</strong>"), "fight title changed");
  assert.ok(src.includes("{won || <span>{line.note}</span>}"), "the note is no longer replaced by the count");
});
