import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Technique buttons showed "In focus" only as inner text/class with
// no pressed state, and talent buttons never said clicking spends a
// point to learn the next rank. App.tsx is JSX, pin labels in source.
test("technique and talent buttons announce focus state and learn action", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("aria-pressed={focused}"), "technique focus state not announced");
  assert.ok(src.includes('const focusLabel = focused ? `Take ${name} out of focus` : `Put ${name} in focus`;'), "technique label does not name action");
  assert.ok(src.includes(': `${verb} ${rank}`;'), "talent label does not name learn action and rank");
  assert.ok(src.includes("aria-label={learnLabel}"), "talent aria-label does not read learnLabel");
});

// The talents tab hard-coded "up to 25" while data/talents.ts owns
// TALENT_LEVEL_CAP; retuning the cap would leave the tab lying.
test("talents tab derives the level cap from TALENT_LEVEL_CAP", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes("each level up to 25"), "talents tab still hard-codes the level cap");
  assert.ok(src.includes("each level up to ${TALENT_LEVEL_CAP}"), "talents tab does not derive the level cap");
});

// A maxed talent (or no free points) still announced "Learn X" while
// the button was disabled — the label promised an action it can't do.
test("talent button label matches disabled state", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('maxed ? `${rank}, maxed`'), "maxed talent still announces Learn");
  assert.ok(src.includes('noPoints ? `${verb} ${rank}, no points to spend`'), "talent with no points does not say so");
});

// A closed technique, or one blocked by full focus slots, still
// announced "Put X in focus" while disabled.
test("technique button label matches disabled state", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('closed ? `${name}, closed. Needs: ${needs}`'), "closed technique still announces Put in focus");
  assert.ok(src.includes('blocked ? `Put ${name} in focus, every slot is full`'), "slot-blocked technique does not say slots are full");
});

// A talent already at rank 1+ still announced "Learn X" — you can't
// learn what you know; spending the point raises its rank.
test("talent button verb matches whether the talent is known", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('`${verb} ${rank}, no points to spend`'),
    "no-points talent verb does not match known state",
  );
  assert.ok(
    src.includes(': `${verb} ${rank}`'),
    "talent verb does not match known state",
  );
});

// Each talent button rebuilt its "name, rank n of m" phrase three
// times and its Raise/Learn verb twice inside one aria-label.
test("talent rank phrase and verb are computed once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const rank = "`${name}, rank ${r} of ${max}`";
  assert.ok(src.includes(`const rank = ${rank};`), "talent rank phrase not computed once");
  assert.equal(src.split(rank).length - 1, 1, "talent rank phrase still built more than once");
  const verb = 'known ? "Raise" : "Learn"';
  assert.ok(src.includes(`const verb = ${verb};`), "talent verb not computed once");
  assert.equal(src.split(verb).length - 1, 1, "talent verb still chosen more than once");
});

// Each technique row walked t.focused/t.open/t.name repeatedly and
// re-derived dis.used >= dis.slots three times; resolve the row
// fields and the full-slots flag once.
test("technique row resolves its fields and full flag once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("used >= slots").length - 1, 1, "full-slots check still re-derived per row");
  assert.ok(src.includes("const focusFull = dis ? used >= slots : false;"), "focusFull const missing");
  assert.equal(src.split("t.focused").length - 1, 0, "technique row still walks t.focused");
  assert.equal(src.split("t.open").length - 1, 0, "technique row still walks t.open");
});

// Talent rows walked d.rank/d.max and tal.free repeatedly per render;
// resolve the row fields and free points once.
test("talent row resolves rank, max and free points once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split(" d.rank >").length - 1, 0, "talent row still walks d.rank");
  assert.equal(src.split("tal.free").length - 1, 0, "free points still walked per row");
  assert.ok(src.includes("const free = tal?.free ?? 0;"), "free const missing");
});

// Disciplines header walked dis.slots three times and dis.used /
// dis.nextSlot twice per render; resolve them once.
test("disciplines header resolves slots, used and next slot once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("dis.slots").length - 1, 0, "dis.slots still walked per render");
  assert.equal(src.split("dis.used").length - 1, 0, "dis.used still walked per render");
  assert.equal(src.split("dis.nextSlot").length - 1, 0, "dis.nextSlot still walked per render");
});

// Technique/talent rows destructured their fields but still walked
// t.id/d.id twice each (key + focus/learn call).
test("technique and talent rows resolve id once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { id, name, focused, open, needs, text } = t;"), "technique id not resolved once");
  assert.ok(src.includes("const { id, name, rank: r, max, text, next } = d;"), "talent id not resolved once");
  assert.equal(src.split("api.focus(t.id)").length - 1, 0, "technique row still walks t.id");
  assert.equal(src.split("api.learn(d.id)").length - 1, 0, "talent row still walks d.id");
});

// Discipline/talent tree headers walked d./t. id/name/sub plus
// open/techniques/list inline; fields destructured once.
test("tree headers resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const disStart = src.indexOf("{dis.list.map");
  const dis = src.slice(disStart, src.indexOf("{onTalents", disStart));
  assert.ok(dis.includes("const { id: treeId, name: treeName, sub: treeSub, open: treeOpen, techniques } = d;"), "discipline header not resolved once");
  for (const field of ["d.id", "d.name", "d.sub", "d.open", "d.techniques"]) {
    assert.equal(dis.split(field).length - 1, 0, `${field} still walked in discipline headers`);
  }
  const talStart = src.indexOf("{tal.trees.map");
  const tal = src.slice(talStart, src.indexOf("{onMarks", talStart));
  assert.ok(tal.includes("const { id: treeId, name: treeName, sub: treeSub, list } = t;"), "talent header not resolved once");
  for (const field of ["t.id", "t.name", "t.sub", "t.list"]) {
    assert.equal(tal.split(field).length - 1, 0, `${field} still walked in talent headers`);
  }
});

// Technique rows re-derived !open and !focused && focusFull for
// disabled, label and hint lines; talent rows re-derived r > 0,
// r >= max and free <= 0 for class, disabled, label and next line.
test("technique and talent row gates resolve once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const closed = !open;"), "technique closed gate not resolved once");
  assert.ok(src.includes("const blocked = !focused && focusFull;"), "technique blocked gate not resolved once");
  assert.equal(src.split("!focused && focusFull").length - 1, 1, "technique blocked gate still re-derived");
  assert.ok(src.includes("disabled={closed || blocked}"), "technique disabled does not read the gates");
  assert.ok(src.includes("const known = r > 0;"), "talent known gate not resolved once");
  assert.ok(src.includes("const maxed = r >= max;"), "talent maxed gate not resolved once");
  assert.ok(src.includes("const noPoints = free <= 0;"), "talent no-points gate not resolved once");
  assert.equal(src.split("r >= max").length - 1, 1, "talent maxed gate still re-derived");
  assert.equal(src.split("free <= 0").length - 1, 1, "talent no-points gate still re-derived");
  assert.ok(src.includes("disabled={noPoints || maxed}"), "talent disabled does not read the gates");
});

// Technique rows derived the focus action twice inside one label
// (Take/Put verb, out of/in direction); resolve the label once.
test("technique focus label resolves once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const focusLabel = focused ? `Take ${name} out of focus` : `Put ${name} in focus`;'), "focus label not resolved once");
  assert.equal(src.split('focused ? "Take"').length - 1, 0, "focus verb still derived inline");
  assert.equal(src.split('focused ? "out of"').length - 1, 0, "focus direction still derived inline");
  assert.ok(src.includes(": focusLabel;"), "technique label does not read the focus label");
  assert.ok(src.includes("aria-label={techniqueLabel}"), "technique aria-label does not read techniqueLabel");
});

// Technique rows derived their state text inline from focused/open
// while the class read the closed const; resolve the state once.
test("technique rows resolve state label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const state = focused ? "In focus" : open ? "Open" : "Closed";'), "technique state not resolved once");
  assert.ok(src.includes("<em>{state}</em>"), "technique state text does not read state");
  assert.equal(src.split('"In focus"').length - 1, 1, "state text built more than once");
});

// Technique rows built their has/locked class inline in JSX while
// the state text was resolved once; resolve the row class once.
test("technique rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const rowClass = ["vm-talent", "vm-technique", focused && "has", closed && "locked"].filter(Boolean).join(" ");'), "technique row class not resolved once");
  assert.ok(src.includes("className={rowClass}"), "technique class does not read rowClass");
  assert.equal(src.split('focused ? "has"').length - 1, 0, "focused still branched in technique class");
  assert.equal(src.split('closed ? "locked"').length - 1, 0, "closed still branched in technique class");
});

// Talent rows built their has class inline in JSX while the known
// gate was resolved once; resolve the row class once.
test("talent rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const talents = journal.slice(journal.indexOf("{onTalents &&"), journal.indexOf("{onMarks &&"));
  assert.ok(talents.includes('const rowClass = ["vm-talent", known && "has"].filter(Boolean).join(" ");'), "talent row class not resolved once");
  assert.ok(talents.includes("className={rowClass}"), "talent class does not read rowClass");
  assert.equal(talents.split('known ? "has"').length - 1, 0, "known still branched in talent class");
});

// Discipline trees built their shut class inline in JSX while the
// open gate was resolved once; resolve the tree class once.
test("discipline trees resolve tree class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const disciplines = journal.slice(journal.indexOf("{onDisciplines &&"), journal.indexOf("{onTalents &&"));
  assert.ok(disciplines.includes('const treeClass = ["vm-tree", !treeOpen && "shut"].filter(Boolean).join(" ");'), "tree class not resolved once");
  assert.ok(disciplines.includes("<div key={treeId} className={treeClass}>"), "tree does not read treeClass");
  assert.equal(disciplines.split('vm-tree ${treeOpen').length - 1, 0, "treeOpen still branched in tree class");
});

// Technique rows built the full accessible label inline in JSX beside
// the resolved closed/blocked gates and focusLabel; resolve it once.
test("technique rows resolve technique label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const disciplines = journal.slice(journal.indexOf("{onDisciplines &&"), journal.indexOf("{onTalents &&"));
  assert.ok(disciplines.includes('const techniqueLabel = closed ? `${name}, closed. Needs: ${needs}` : blocked ? `Put ${name} in focus, every slot is full` : focusLabel;'), "technique label not resolved once");
  assert.ok(disciplines.includes("aria-label={techniqueLabel}"), "technique aria-label does not read techniqueLabel");
});

// Talent rows built the full accessible label inline in JSX beside the
// resolved maxed/noPoints gates, verb and rank; resolve it once.
test("talent rows resolve learn label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const talents = journal.slice(journal.indexOf("{onTalents &&"), journal.indexOf("{onMarks &&"));
  assert.ok(talents.includes('const learnLabel = maxed ? `${rank}, maxed` : noPoints ? `${verb} ${rank}, no points to spend` : `${verb} ${rank}`;'), "learn label not resolved once");
  assert.ok(talents.includes("aria-label={learnLabel}"), "talent aria-label does not read learnLabel");
});

// Technique rows built the needs and slots-full notes inline in JSX
// beside resolved closed/open/blocked; resolve each note once.
test("technique rows resolve needs and full notes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const disciplines = journal.slice(journal.indexOf("{onDisciplines &&"), journal.indexOf("{onTalents &&"));
  assert.ok(disciplines.includes('const needsNote = closed ? `Needs: ${needs}` : "";'), "needs note not resolved once");
  assert.ok(disciplines.includes('const fullNote = open && blocked ? "Every slot is full. Take one out of focus first." : "";'), "full note not resolved once");
  assert.ok(disciplines.includes("{closed && <small>{needsNote}</small>}"), "technique row does not read needsNote");
  assert.ok(disciplines.includes("{open && blocked && <small>{fullNote}</small>}"), "technique row does not read fullNote");
  assert.equal(disciplines.split("<small>Needs: {needs}</small>").length - 1, 0, "needs note still built in JSX");
});

// Talent rows built the next-rank note inline in JSX beside resolved
// next/noPoints; resolve the note once.
test("talent rows resolve next note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const talents = journal.slice(journal.indexOf("{onTalents &&"), journal.indexOf("{onMarks &&"));
  assert.ok(talents.includes('const nextNote = next ? `Next: ${next}` : "";'), "next note not resolved once");
  assert.ok(talents.includes("{next && !noPoints && <small>{nextNote}</small>}"), "talent row does not read nextNote");
  assert.equal(talents.split("<small>Next: {next}</small>").length - 1, 0, "next note still built in JSX");
});
