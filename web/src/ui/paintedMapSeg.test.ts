import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./PaintedMap.tsx", import.meta.url), "utf8");

test("map mark order is keyed by Kind so a new mark kind cannot sort first or miss the legend", () => {
  assert.ok(src.includes("Record<Kind, number>"), "mark rank must be Record<Kind, number>");
  assert.ok(!src.includes("order.indexOf"), "sort must not use indexOf on a copied list");
});

test("map legend label carries a role so it is announced", () => {
  // The legend div carried aria-label with no role, so screen readers
  // ignored "Map legend" (same class as slice 107's readouts).
  assert.ok(src.includes('<div className="vm-chart-key" role="group" aria-label="Map legend">'), "legend label has no role");
});

test("lands list is named", () => {
  // The land chips were an unlabelled list, so a screen reader read a
  // bare run of place names (and "Not yet reached" repeats) with no
  // saying what the list is; the legend beside it is named.
  assert.ok(src.includes('<ol className="vm-lands" aria-label="Lands">'), "lands list is unlabelled");
});

test("legend kinds are gathered in one pass over the marks", () => {
  // The legend filter rescanned every mark for each of the six kinds
  // on every render; now one present-set is built from the marks.
  assert.ok(!src.includes("marks.some"), "legend filter must not rescan marks per kind");
  assert.ok(src.includes("const present = new Set<Kind>();"), "present kinds set missing");
  assert.ok(src.includes("present.add(k);"), "present kinds not gathered in one pass");
});

test("chart fields are resolved once, not walked per readout", () => {
  // name/goalElsewhere were read twice and marks three times per
  // render (goal find, legend set, canvas label); now destructured.
  assert.ok(src.includes("const { zone, survey, name, marks, explored, goalElsewhere, alliesElsewhere, lands, me } = chart;"), "chart fields not resolved once");
  assert.equal(src.split("chart.").length - 1, 0, "chart still walked after destructuring");
});

test("goal, legend kinds and canvas notes are gathered in one pass over the marks", () => {
  // PaintedMap walked marks three times per render: find for the
  // goal, map for the legend kinds, map again for the canvas label.
  assert.ok(!src.includes("marks.find"), "goal still found by rescanning marks");
  assert.ok(!src.includes("marks.map"), "marks still mapped per readout");
  assert.ok(src.includes("for (const { k, label } of marks)"), "marks not gathered in one pass");
  assert.ok(src.includes("present.add(k);"), "legend kinds not gathered in the pass");
  assert.ok(src.includes("notes.push(pinLabel(k, label));"), "canvas notes not gathered in the pass");
});

test("inspected pin and leader lines are gathered in one pass over the pins", () => {
  // PaintedMap walked pins three times per render: find for the
  // inspected pin, filter for the displaced-pin leader lines, then
  // the button map. The first two now share one pass.
  assert.ok(!src.includes("pins.find"), "inspected pin still found by rescanning pins");
  assert.ok(!src.includes("pins.filter"), "leader lines still filtered by rescanning pins");
  assert.ok(src.includes("for (const pin of pins)"), "pins not gathered in one pass");
  assert.ok(src.includes("leaders.push(pin);"), "leader pins not gathered in the pass");
});

test("pin rows resolve their fields once", () => {
  // Each pin button walked pin.id five times (key, pressed, hover,
  // focus, click) plus pin.k/pin.label/pin.x/pin.y inline.
  assert.ok(src.includes("const pinRows = pins.map(({ id, k, label, x, y }) => ({"), "pin fields not destructured once");
  assert.equal(src.split("pin.").length - 1, 5, "pin still walked outside the gather pass");
});

test("land, ally and leader rows resolve their fields once", () => {
  // Land rows walked l.id twice (key, data-zone), l.here twice and
  // l.visited twice; ally rows walked a.name twice; leader lines
  // walked p.id/p.ax/p.ay/p.x/p.y inline.
  assert.ok(src.includes("const landRows = lands.map(({ id, here, visited, name: landName }) => ({"), "land fields not destructured once");
  assert.ok(src.includes("alliesElsewhere.map(({ name: allyName, land }) =>"), "ally fields not destructured once");
  assert.ok(src.includes("const leaderRows = leaders.map(({ id, ax, ay, x, y }) =>"), "leader fields not destructured once");
  const rows = src.slice(src.indexOf("vm-chart-leaders"));
  for (const walk of ["l.id", "l.here", "l.visited", "l.name", "a.name", "a.land", "p.id", "p.ax", "p.ay", "p.x", "p.y"]) {
    assert.equal(rows.split(walk).length - 1, 0, `${walk} still walked in rows`);
  }
});

test("marks gather resolves kind and label once", () => {
  // The marks pass walked m.k three times (goal gate, present set,
  // note) plus m.label, and the objective note walked goal.label.
  assert.ok(src.includes("for (const { k, label } of marks)"), "mark fields not destructured once");
  assert.ok(!src.includes("m.k"), "m.k still walked");
  assert.ok(!src.includes("goal.label"), "goal.label still walked");
});

test("inspected pin readout resolves its fields once", () => {
  // The inspect line walked inspected.k/inspected.label inline in a
  // ternary; heading and text now resolve once before render.
  assert.ok(src.includes("const inspectHead = inspected ? labels[inspected.k] : \"Survey notes\";"), "inspect heading not resolved once");
  assert.ok(src.includes("const inspectText = inspected ? inspected.label :"), "inspect text not resolved once");
  assert.equal(src.split("inspected.").length - 1, 2, "inspected still walked in render");
});

test("layOut resolves mark fields and bounds once", () => {
  // layOut walked mark.x/mark.z/mark.k/mark.label inline and
  // recomputed size.w - 21 / size.h - 21 per spiral candidate.
  assert.ok(src.includes("const { k, label, x: markX, z: markZ } = mark;"), "mark fields not destructured once");
  assert.ok(src.includes("const maxX = size.w - 21;"), "x bound not resolved once");
  assert.ok(src.includes("const maxY = size.h - 21;"), "y bound not resolved once");
  for (const walk of ["mark.x", "mark.z", "mark.k", "mark.label"]) {
    assert.equal(src.split(walk).length - 1, 0, `${walk} still walked`);
  }
});

test("painted map resolves its size once", () => {
  // Paint effect and pin layout each rebuilt { w, h, dpr } and
  // re-derived w && h; one size/sized pair feeds both.
  assert.ok(src.includes("const size = { w, h, dpr };"), "size not resolved once");
  assert.ok(src.includes("const sized = w && h;"), "sized not resolved once");
  assert.ok(src.includes("if (sized && canvas.current) paintMap(canvas.current, zone, survey, size);"), "paint effect does not read size");
  assert.ok(src.includes("const pins = sized ? layOut(chart, size) : [];"), "pin layout does not read size");
  // Twice total: the state destructure and the size const.
  assert.equal(src.split("{ w, h, dpr }").length - 1, 2, "size object still rebuilt");
});

test("land rows resolve land class once", () => {
  // Land rows built the here/unseen class inline in JSX; resolve
  // the land class once per row.
  assert.ok(src.includes('landClass: [here && "here", !visited && "unseen"].filter(Boolean).join(" "),'), "land class not resolved once");
  assert.ok(src.includes("className={landClass}"), "land row does not read landClass");
  assert.equal(src.split('here ? "here"').length - 1, 0, "here still branched in land class");
});

test("map pin label format is owned once", () => {
  // Canvas notes and pin aria-labels each built "Kind: label"
  // from their own copy of the format; one pinLabel feeds both.
  assert.ok(src.includes("const pinLabel = (k: Kind, label: string) => `${labels[k]}: ${label}`;"), "pin label format not owned once");
  assert.ok(src.includes("notes.push(pinLabel(k, label));"), "canvas notes do not read pinLabel");
  assert.ok(src.includes("ariaLabel: pinLabel(k, label)"), "pin does not read pinLabel");
  assert.equal(src.split("${labels[k]}: ${label}").length - 1, 1, "pin label format still duplicated");
});

test("chart canvas resolves map label once", () => {
  // Canvas built its aria-label inline in JSX beside resolved
  // name/notes; resolve the label once.
  assert.ok(src.includes('const mapLabel = `Map of ${name}. You are marked with an arrow. ${notes.join(". ")}`;'), "map label not resolved once");
  assert.ok(src.includes("aria-label={mapLabel}"), "canvas does not read mapLabel");
  assert.equal(src.split("aria-label={`Map of").length - 1, 0, "map label still built in JSX");
});

test("chart caption resolves explored note once", () => {
  // Caption built the explored-% line inline in JSX beside resolved
  // explored; resolve the note once.
  assert.ok(src.includes("const exploredNote = `${explored}% explored`;"), "explored note not resolved once");
  assert.ok(src.includes('<span className="vm-chart-progress">{exploredNote}</span>'), "caption does not read exploredNote");
  assert.equal(src.split(">{explored}% explored").length - 1, 0, "explored note still built in JSX");
});

test("map pin class format is owned once", () => {
  // Pin buttons built their class inline in JSX beside resolved k;
  // one pinClass owns the format.
  assert.ok(src.includes("const pinClass = (k: Kind) => `vm-chart-pin ${k}`;"), "pin class format not owned once");
  assert.ok(src.includes("className: pinClass(k)"), "pin does not read pinClass");
  assert.equal(src.split("className={`vm-chart-pin").length - 1, 0, "pin class still built in JSX");
});

test("seal resolves rotation style once", () => {
  // Seal built its rotation style inline in JSX beside resolved yaw;
  // resolve the style once.
  assert.ok(src.includes("const sealStyle = yaw ? { transform: `rotate(${yaw}rad)` } : undefined;"), "seal style not resolved once");
  assert.ok(src.includes("style={sealStyle}"), "seal does not read sealStyle");
  assert.equal(src.split("style={yaw ?").length - 1, 0, "seal style still built in JSX");
});

test("map pin position style format is owned once", () => {
  // Pin buttons built their position style inline in JSX beside
  // resolved x/y; one pinStyle owns the format.
  assert.ok(src.includes("const pinStyle = (x: number, y: number) => ({ left: x, top: y });"), "pin style format not owned once");
  assert.ok(src.includes("style: pinStyle(x, y)"), "pin does not read pinStyle");
  assert.equal(src.split("style={{ left: x, top: y }}").length - 1, 0, "pin style still built in JSX");
});

test("chart resolves ally elsewhere notes once", () => {
  // Ally notes built their "in <land>" line inline in JSX beside
  // resolved alliesElsewhere; resolve allyNotes once.
  assert.ok(src.includes("const allyNotes = alliesElsewhere.map(({ name: allyName, land }) => ({ allyName, note: `in ${land}` }));"), "ally notes not resolved once");
  assert.ok(src.includes("{allyNotes.map(({ allyName, note }) => <p className=\"vm-chart-note\" key={allyName}><b>{allyName}:</b> {note}</p>)}"), "ally row does not read allyNotes");
  assert.equal(src.split("in {land}").length - 1, 0, "ally note still built in JSX");
});

test("chart resolves legend rows once", () => {
  // Legend rows walked labels[k] inline in JSX beside resolved
  // kinds; resolve legend rows once.
  assert.ok(src.includes("const legend = kinds.map((k) => ({ k, label: labels[k] }));"), "legend rows not resolved once");
  assert.ok(src.includes("{legend.map(({ k, label }) => <span key={k}><i className={k}><Seal kind={k} /></i>{label}</span>)}"), "legend row does not read legend");
  assert.equal(src.split("{kinds.map((k) => <span").length - 1, 0, "legend row still built from kinds in JSX");
});

test("chart resolves objective elsewhere note once", () => {
  // Objective elsewhere line built "in <land>" inline in JSX beside
  // resolved goalElsewhere; resolve goalElseNote once.
  assert.ok(src.includes("const goalElseNote = goalElsewhere ? `in ${goalElsewhere}` : undefined;"), "objective elsewhere note not resolved once");
  assert.ok(src.includes("{goalElseNote && <p className=\"vm-chart-note\"><b>Objective:</b> {goalElseNote}</p>}"), "objective elsewhere row does not read goalElseNote");
  assert.equal(src.split("in {goalElsewhere}").length - 1, 0, "objective elsewhere note still built in JSX");
});

test("chart resolves land rows once", () => {
  // Land rows built class/current/label inline in JSX beside resolved
  // lands; resolve landRows once.
  assert.ok(src.includes("const landRows = lands.map(({ id, here, visited, name: landName }) => ({"), "land rows not resolved once");
  assert.ok(src.includes("{landRows.map(({ id, landClass, current, label }) => ("), "land row does not read landRows");
  assert.equal(src.split("aria-current={here ?").length - 1, 0, "land current still built in JSX");
});

test("chart resolves leader lines once", () => {
  // Leader lines mapped ax/ay/x/y to line attrs inline in JSX beside
  // resolved leaders; resolve leaderRows once.
  assert.ok(src.includes("const leaderRows = leaders.map(({ id, ax, ay, x, y }) => ({ id, x1: ax, y1: ay, x2: x, y2: y }));"), "leader lines not resolved once");
  assert.ok(src.includes("{leaderRows.map(({ id, x1, y1, x2, y2 }) => <line key={id} x1={x1} y1={y1} x2={x2} y2={y2} />)}"), "leader line does not read leaderRows");
  assert.equal(src.split("x1={ax}").length - 1, 0, "leader attrs still built in JSX");
});

test("chart resolves pin rows once", () => {
  // Pin buttons built pressed/yaw/class/style/label inline in JSX
  // beside resolved pins; resolve pinRows once.
  assert.ok(src.includes("const pinRows = pins.map(({ id, k, label, x, y }) => ({"), "pin rows not resolved once");
  assert.ok(src.includes("{pinRows.map(({ id, k, className, style, ariaLabel, pressed, yaw }) => ("), "pin row does not read pinRows");
  assert.equal(src.split("aria-pressed={selection === id}").length - 1, 0, "pin pressed still built in JSX");
  assert.equal(src.split('yaw={k === "me" ? me.yaw : undefined}').length - 1, 0, "pin yaw still built in JSX");
});
