import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Travel / bounty Claim / quest Follow rows were bare verbs, so
// tabbing never said which shrine, bounty or quest they act on.
// App.tsx is JSX, so pin the labels in source.
test("travel, claim and follow buttons name their row", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const travelLabel = here ?"), "travel label does not name shrine and zone");
  assert.ok(src.includes(": `Travel to ${place}`;"), "travel label does not name shrine and zone");
  assert.ok(src.includes("const place = `${name}, ${zoneName}`;"), "shrine place does not carry name and zone");
  assert.ok(src.includes("const claimLabel = `Claim ${name}: pays ${reward}`;"), "claim label does not name bounty and reward");
  assert.ok(src.includes("aria-label={claimLabel}"), "claim label does not name bounty and reward");
  assert.ok(src.includes("const followLabel = `${followVerb} ${name}`;"), "follow label does not name quest");
  assert.ok(src.includes("aria-label={followLabel}"), "follow label does not name quest");
  assert.ok(src.includes('const followVerb = tracked ? "Stop following" : "Follow";'), "follow verb does not carry both states");
});

test("disabled travel button says why it cannot travel", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("you are here`"), "travel label does not say you are already here");
  assert.ok(src.includes("not found yet`"), "travel label does not say shrine not found");
  assert.ok(src.includes("rest at a shrine to travel`"), "travel label does not say rest at a shrine first");
});

test("copy code button names the code it copies", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('aria-label={copied ? `Copied world code ${o.code}` : `Copy world code ${o.code}`}'),
    "copy code label does not name the code",
  );
});

test("party rows announce health, not just a bar", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('aria-label={`${name}, ${where}, health ${hp} of ${max}`}') &&
      src.includes('const where = away ? "away" : dead ? "down" : zone;'),
    "party row health is bar-only",
  );
});

test("labelled readouts carry a role so the label is announced", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('className={`vm-party-row ${dead ? "down" : ""} ${away ? "away" : ""}`} role="img"'), "party row label has no role");
  assert.ok(src.includes('<div className="vm-xp-row" role="img"'), "xp row label has no role");
  // Crown readouts share the Crowns component, which carries the
  // role; HUD, bag and shop all render it.
  assert.ok(src.includes('<span className={crownClass} role="img"'), "crown readout lacks role");
  assert.ok(src.includes('const crownClass = ["vm-crowns", big && "big"].filter(Boolean).join(" ");'), "crown class not resolved once");
  assert.equal((src.match(/<Crowns n=\{(hudCrowns|crowns)\}/g) ?? []).length, 3, "crown readouts missing");
});

test("toast and hint tip are live regions", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<div className="vm-tip" key={tip.at} role="status">'), "hint tip is not announced");
  assert.ok(src.includes('key={toastId} role="status">'), "toast is not announced");
});

test("banner is a live region like toast, tip and place title", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<div className="vm-banner" key={banner.at} role="status">'), "banner appears and vanishes unannounced");
});

test("WebGL failure is announced as an alert", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<div className="vm-error" role="alert">'), "WebGL error appears unannounced");
});

test("minimap button names the place and clock it shows", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const buttonLabel = `Minimap${place ? `, ${place}` : ""}, ${clock}. Open the map`;') && src.includes("aria-label={buttonLabel}"),
    "minimap place/clock are aria-hidden with a static label",
  );
  assert.ok(src.includes('<span className="vm-mini-clock" aria-hidden="true">{clock}</span>'), "clock span does not share the label's value");
});

// The vital bars' visible tags are abbreviations (HP/ST/EM) and the
// meter label fell back to the tag, so a screen reader heard "HP"
// while hunger beside it spells out "Hunger: ...". Pass full names
// through the same aria prop hunger uses.
test("vital bars announce full names, not tag abbreviations", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('<Bar v={hp} max={maxHp} kind="hp" label="HP" aria="Health" />'), "health bar announces HP");
  assert.ok(src.includes('<Bar v={stam} max={maxStam} kind="stam" label="ST" aria="Stamina" />'), "stamina bar announces ST");
  assert.ok(src.includes('<Bar v={mana} max={maxMana} kind="mana" label="EM" aria="Ember" />'), "ember bar announces EM");
});

// The bar shows Math.ceil(v) ("1/100" while barely alive) but the
// meter announced Math.round(v), so a screen reader heard health 0
// for a living character. Announce the number on screen.
test("vital bar meter value matches the displayed number", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const shown = Math.max(0, Math.min(max, Math.ceil(v)));"), "meter value rounds while display ceils");
  assert.ok(src.includes("aria-valuenow={shown}"), "meter value does not read the ceiled const");
  assert.ok(src.includes('<span className="vm-vbar-num">{shown}/{max}</span>'), "displayed number changed");
});

// The bar fill clamps to 0..100% but the number and aria-valuenow did
// not: applyTalents recomputes maxStam/maxMana without clamping the
// current value (hp is clamped there, stam/mana are not), so a shrunk
// max read "120/100" beside a full bar, valuenow above valuemax.
test("vital bar number clamps to the bar like the fill", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes("const shown = Math.max(0, Math.min(max, Math.ceil(v)));"),
    "bar number can read past its max beside a full fill",
  );
  assert.ok(
    src.includes("`Stamina ${Math.max(0, Math.min(maxStam, Math.ceil(stam)))}/${maxStam}`"),
    "bag stamina stat can read past its max",
  );
});

// The Wake button's key hint ("E / Enter", pad "A") sat inside the button
// with no aria-label to override it, so the button announced as
// "Wake E / Enter". The interact prompt's key hint is aria-hidden and the
// homestead buttons' hints sit under aria-labels; hide this one too.
test("wake button key hint does not pollute its name", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('<kbd className={keyClass} aria-hidden="true">') &&
      src.includes('const keyClass = ["vm-dead-key", pad && "pad"].filter(Boolean).join(" ");'),
    "wake key hint is announced as part of the button name",
  );
});

// The hunger meter's label embeds its value ("Hunger: Hungry
// (42/100)") while the meter also carries aria-valuenow, so the
// number is announced twice. Health, stamina and ember beside it
// name only and let the meter value speak; hunger keeps its state
// word and drops the embedded count.
test("hunger meter label does not embed its value", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    src.includes('const hungerAria = `Hunger: ${HUNGER_LABEL[hungerState]}`;'),
    "hunger label still embeds the count the meter announces",
  );
});

// Bar's label is a required string and every caller passes one
// (HP/ST/FD/EM), so the `label ? {meter props} : {}` spread has a
// dead branch; the meter props belong on the element directly.
test("vital bar meter props are not behind a dead label conditional", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes('...(label ? { role: "meter"'), "bar meter props still behind the dead label conditional");
  assert.ok(
    src.includes('<div className={barClass} role="meter" aria-label={name} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={max} title={name}>'),
    "bar meter props not on the element directly",
  );
});

// Bar computed Math.ceil(v) for both aria-valuenow and the visible
// number, and resolved aria ?? label for both aria-label and title;
// each belongs in one const both sides read.
test("vital bar computes its value and name once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("Math.ceil(v)").length - 1, 1, "bar ceils its value more than once");
  assert.equal(src.split("aria ?? label").length - 1, 1, "bar resolves its name more than once");
  assert.ok(src.includes("aria-valuenow={shown}"), "meter value does not read the shared const");
  assert.ok(src.includes('<span className="vm-vbar-num">{shown}/{max}</span>'), "displayed number does not read the shared const");
});

// The minimap read hud.place three times per render (label gate,
// label text, visible span); now one place const, the only hud.place
// read left (Play's title effect destructures its place fields).
test("minimap resolves the place once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal([...src.matchAll(/\bhud\.place\b/g)].length, 1, "minimap still walks hud.place");
  assert.ok(src.includes("const place = hud.place;"), "place const missing");
  assert.ok(src.includes('<span className="vm-mini-place" aria-hidden="true">{place}</span>'), "place span does not read the shared const");
});

// Play's hunger bar and Bag's hunger stat each walked
// hud.hungerState twice per render (class + label lookup).
test("hunger state resolved once in Play and Bag", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("const hungerState = hud.hungerState;").length - 1, 2, "hungerState not resolved once per component");
  assert.equal(src.split("hud.hungerState").length - 1, 2, "hud.hungerState still walked outside the consts");
});

// Play derived showControls from hud.mode === "play" but the tip,
// toast and hint gates each re-derived the same check.
test("play gates reuse showControls", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const showControls = mode === "play";'), "showControls not derived from resolved mode");
  assert.ok(!src.includes('hud.mode === "play"'), "play mode re-derived outside showControls");
  for (const gate of ["{tip && showControls && (", "{toast && showControls && (", "{hint && showControls && ("]) {
    assert.ok(src.includes(gate), `${gate} does not reuse showControls`);
  }
});

// Play's panel gates each walked hud.mode per render (map opener,
// bag/talk/shop/journal/map/dead/reward/end/pause, banner gate).
test("play panel gates resolve mode once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const mode = hud.mode;"), "mode not resolved once in Play");
  for (const gate of ["bag", "talk", "shop", "journal", "map", "dead", "reward", "end", "pause"]) {
    assert.ok(!src.includes(`{hud.mode === "${gate}"`), `${gate} gate still walks hud.mode`);
  }
  assert.ok(!src.includes('|| hud.mode === "map"'), "map opener still walks hud.mode");
  assert.ok(!src.includes("banner && hud.mode"), "banner gate still walks hud.mode");
});

// DeathScreen walked hud.pad twice (key class + key label) and
// d.buried six times per render.
test("death screen resolves pad and buried once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const pad = hud.pad;"), "pad not resolved once in DeathScreen");
  assert.ok(!src.includes('hud.pad ? "A"'), "hud.pad still walked in DeathScreen");
  assert.ok(src.includes("const buried = d.buried;"), "buried not resolved once");
  assert.equal(src.split("d.buried").length - 1, 1, "d.buried still walked outside the const");
});

// Screens walked hud.mode eleven times per render (Escape/Back
// handlers, deps, loading/title/select/create gates).
test("screens resolve mode once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("const mode = hud.mode;").length - 1, 2, "mode not resolved once in Screens and Play");
  assert.ok(!src.includes('if (hud.mode ==='), "Screens gate still walks hud.mode");
  assert.ok(!src.includes("[hud.mode,"), "effect dep still walks hud.mode");
});

// Screens re-compared mode against create/title/select in both
// handlers and the render gates.
test("screens resolve mode flags once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const flag of ["isCreate", "isTitle", "isSelect"])
    assert.ok(src.includes(`const ${flag} = mode ===`), `${flag} not resolved once in Screens`);
  for (const m of ["create", "title", "select"])
    assert.equal(src.split(`mode === "${m}"`).length - 1, 1, `mode === "${m}" still compared outside its flag`);
});

// Play resolved mode for its panel gates but the hint auto-close
// effect above the const still walked hud.mode in its guard and
// deps, and hud.home/hud.objective were each read twice per render.
test("play hint effect and shell resolve mode, home and objective once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!src.includes('hud.mode !== "play"'), "hint effect still walks hud.mode");
  assert.ok(!src.includes("[hint, hud.mode]"), "hint effect dep still walks hud.mode");
  assert.equal(src.split("hud.mode").length - 1, 3, "hud.mode walked outside booting check and the two consts");
  assert.ok(src.includes("const home = hud.home;"), "home not resolved once in Play");
  assert.ok(!src.includes("hud.home && <Homestead"), "homestead gate still walks hud.home");
  assert.ok(!src.includes("!hud.home?.chest"), "hotbar gate still walks hud.home");
  assert.ok(src.includes("const objective = hud.objective;"), "objective not resolved once in Play");
  assert.ok(!src.includes("title={hud.objective}"), "tracker still walks hud.objective");
});

// Play read hud.hp/hud.maxHp twice per render: the low-health
// vignette check and the health Bar.
test("play resolves hp and maxHp once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { hp, maxHp, stam, maxStam, ember, mana, maxMana } = hud;"), "hp/maxHp not resolved once");
  assert.ok(src.includes("const low = hp / maxHp < 0.3;"), "low check still walks hud.hp");
  assert.ok(src.includes('<Bar v={hp} max={maxHp} kind="hp" label="HP" aria="Health" />'), "health bar still walks hud.hp");
});

// Play destructured hp/maxHp once but still walked hud.stam,
// hud.maxStam, hud.ember, hud.mana and hud.maxMana for the
// stamina and ember bars; one destructure resolves them all.
test("play resolves stamina and ember fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { hp, maxHp, stam, maxStam, ember, mana, maxMana } = hud;"), "play does not destructure vitals once");
  assert.ok(src.includes('<Bar v={stam} max={maxStam} kind="stam"'), "stamina bar does not read the shared consts");
  assert.ok(src.includes('{ember && <Bar v={mana} max={maxMana} kind="mana"'), "ember bar does not read the shared consts");
});

// Play's toast effect walked hud.toast three times (guard, set,
// deps) and hud.toastId twice (deps, render key); one destructure.
test("play resolves toast text and id once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("hud.toast").length - 1, 0, "play still walks hud.toast");
  assert.ok(src.includes("const { toast: toastText, toastId } = hud;"), "toast fields not destructured once");
  assert.ok(src.includes("}, [toastId, toastText]);"), "toast effect deps do not read the shared consts");
});

// Play's region-title effect walked hud.placeAt three times (guard,
// snapshot, deps), hud.placeBoss three times (snapshot, timeout,
// deps) and hud.place/placeSub twice each; one destructure.
test("play resolves region title fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("hud.placeAt").length - 1, 0, "play still walks hud.placeAt");
  assert.equal(src.split("hud.placeSub").length - 1, 0, "play still walks hud.placeSub");
  assert.equal(src.split("hud.placeBoss").length - 1, 0, "play still walks hud.placeBoss");
  assert.ok(src.includes("const { place: placeName, placeSub, placeAt, placeBoss } = hud;"), "title fields not destructured once");
  assert.ok(src.includes("}, [placeAt, placeName, placeSub, placeBoss]);"), "title effect deps do not read the shared consts");
});

// Play walked hud.boss seven times per render (tracker gate,
// boss bar name/hp/max/phase, minimap gate); resolve it once.
// hud.bossLine is a different field and stays as is.
test("play resolves boss once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const boss = hud.boss;"), "boss not resolved once in Play");
  assert.equal((src.match(/hud\.boss(?![A-Za-z])/g) ?? []).length, 1, "play still walks hud.boss");
  assert.ok(src.includes("{boss ? ("), "boss bar gate does not read the shared const");
  assert.ok(src.includes("{!boss && <Minimap"), "minimap gate does not read the shared const");
});

// TravelMap found each zone's first shrine and filtered the shrine
// list again per zone per render; group shrines by zone once.
test("travel map groups shrines by zone once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("m.shrines.find").length - 1, 0, "travel map still finds first shrine per zone");
  assert.equal(src.split(".filter((s) => s.zoneName").length - 1, 0, "travel map still filters shrines per zone");
  assert.ok(src.includes("const byZone = new Map<string, typeof allShrines>();"), "shrines not grouped by zone once");
});

// Shrine travel rows walked s.name five times, s.zoneName four
// times (heading, status, disabled reason, travel label) and
// s.id twice (key, travel).
test("shrine rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const travel = src.slice(src.indexOf("function TravelMap"), src.indexOf("function Journal"));
  const rows = travel.slice(travel.indexOf("{shrines.map"));
  assert.ok(rows.includes("const { id, name, zoneName, known, here } = s;"), "shrine fields not resolved once");
  for (const field of ["s.id", "s.name", "s.zoneName", "s.known", "s.here"]) {
    assert.equal(rows.split(field).length - 1, 0, `${field} still walked in shrine rows`);
  }
});

// Deed rows walked d.done three times (class, Done tag) plus
// d.id/d.name/d.text; fields destructured once.
test("deed rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const deedsStart = src.indexOf("{deeds.map");
  const deeds = src.slice(deedsStart, src.indexOf("{live.length === 0", deedsStart));
  assert.ok(deeds.includes("const { id, name, text, done } = d;"), "deed fields not resolved once");
  for (const field of ["d.id", "d.name", "d.text", "d.done"]) {
    assert.equal(deeds.split(field).length - 1, 0, `${field} still walked in deed rows`);
  }
});

// Bounty rows walked b.id twice (key, claim) and the board size was
// read four times (tab label, tab badge, intro count, intro grammar).
test("bounty rows and board size resolve once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const start = src.indexOf("{bounties.map");
  const rows = src.slice(start, src.indexOf("{finds &&", start));
  assert.ok(rows.includes("const { id, name, paid, n, of, text, reward } = b;"), "bounty fields not resolved once");
  assert.equal(rows.split("b.id").length - 1, 0, "b.id still walked in bounty rows");
  assert.ok(src.includes("const bountyCount = bounties.length;"), "board size not resolved once");
  assert.equal(src.split("bounties.length").length - 1, 1, "bounties.length still walked outside its const");
});

// Live quest rows walked j.id twice (key, follow) and done rows
// walked j.id/j.name inline; fields destructured once.
test("quest row ids resolve once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const start = src.indexOf("{live.map");
  const rows = src.slice(start, src.indexOf("function Talk", start));
  assert.ok(rows.includes("const { id, main, tracked, name, shared, step, progress, sub, stepN, steps } = j;"), "live quest fields not resolved once");
  assert.ok(rows.includes("const { id, name } = j;"), "done quest fields not resolved once");
  for (const field of ["j.id", "j.name"]) {
    assert.equal(rows.split(field).length - 1, 0, `${field} still walked in quest rows`);
  }
});

// DeathScreen walked d.waking four times per render (root class,
// Wake disabled, Wake label, key-hint gate).
test("death screen resolves waking once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const waking = d.waking;"), "waking not resolved once in DeathScreen");
  assert.equal(src.split("d.waking").length - 1, 1, "d.waking still walked outside the const");
});

// Mark rows destructured their fields but still walked m.id for the
// key and compared rank > 0 four times (class, rank label, boon/how,
// next hint); id destructured, one marked const per row.
test("mark rows resolve id and marked once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const start = src.indexOf("{marks.map");
  const rows = src.slice(start, src.indexOf("{onPlaces &&", start));
  assert.ok(rows.includes("const { id, name, rank, boon, how, have, need, next } = m;"), "mark fields not resolved once");
  assert.equal(rows.split("m.id").length - 1, 0, "m.id still walked in mark rows");
  assert.ok(rows.includes("const marked = rank > 0;"), "marked not resolved once");
  assert.equal(rows.split("rank > 0").length - 1, 1, "rank > 0 still compared outside the const");
});

// TravelMap walked m.here three times per render (intro note, Travel
// disabled, Travel label), m.chart inline and m.shrines twice (map
// type, grouping loop); resolve all once.
test("travel map resolves atShrine, chart and shrines once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const travel = src.slice(src.indexOf("function TravelMap"), src.indexOf("function Journal"));
  assert.ok(travel.includes("const { here: atShrine, chart, shrines: allShrines } = m;"), "atShrine/chart/shrines not resolved once");
  assert.equal(travel.split("m.here").length - 1, 0, "m.here still walked in TravelMap");
  assert.equal(travel.split("m.chart").length - 1, 0, "m.chart still walked in TravelMap");
  assert.equal(travel.split("m.shrines").length - 1, 0, "m.shrines still walked in TravelMap");
});

// Screens re-compared screen against "main" five times (Escape gate,
// cameFrom tracking, history push gate, render gate).
test("screens resolve main-screen flag once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const screens = src.slice(src.indexOf("function Screens"), src.indexOf("function Main"));
  assert.ok(screens.includes('const onMain = screen === "main";'), "onMain not resolved once in Screens");
  assert.equal(screens.split('screen === "main"').length - 1, 1, 'screen === "main" still compared outside the flag');
  assert.equal(screens.split('screen !== "main"').length - 1, 0, 'screen !== "main" still compared outside the flag');
});

// Screens re-derived isTitle || isSelect in the Escape handler and
// the menu render gate.
test("screens resolve menu flag once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const isMenu = isTitle || isSelect;"), "menu flag not resolved once");
  assert.equal(src.split("isTitle || isSelect").length - 1, 1, "menu flag still re-derived outside its const");
  assert.ok(src.includes("} else if (isMenu && !onMain) {"), "Escape handler does not read the menu flag");
  assert.ok(src.includes("if (isMenu) {"), "menu gate does not read the menu flag");
});

// Quest rows derived the follow verb for the aria-label and the
// following text for the button face from tracked separately.
test("quest rows resolve follow labels once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const followVerb = tracked ? "Stop following" : "Follow";'), "follow verb not resolved once");
  assert.ok(src.includes('const followText = tracked ? "Following" : "Follow";'), "follow text not resolved once");
  assert.ok(src.includes("const followLabel = `${followVerb} ${name}`;"), "follow label does not read followVerb");
  assert.ok(src.includes("aria-label={followLabel}"), "follow label does not read followVerb");
  assert.ok(src.includes(">{followText}</button>"), "follow button face does not read followText");
});

// Each shrine travel row rebuilt "name, zone" four times inside its
// button label and re-derived the here/found status for the sub-line.
test("shrine travel row resolves place and status once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const place = `${name}, ${zoneName}`;"), "shrine place not resolved once");
  assert.ok(src.includes('const status = here ? "You are here" : known ? "Found" : "Not found yet";'), "shrine status not resolved once");
  assert.ok(src.includes("<span>{status}</span>"), "shrine sub-line does not read the shared status");
  assert.equal(src.split("${name}, ${zoneName}").length - 1, 1, "shrine place still rebuilt per label branch");
});

// Screens repeated the back-to-list pair (toTitle + setScreen(creating))
// in Escape, Back, Creator back and create success, and setScreen("main")
// in Escape, Back, Settings back and Online back.
test("screens resolve back handlers once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const screens = src.slice(src.indexOf("function Screens"), src.indexOf("function Main"));
  assert.ok(screens.includes('const toMain = () => setScreen("main");'), "toMain not resolved once");
  assert.ok(screens.includes("const backToList = () => { api.toTitle(); setScreen(creating); };"), "backToList not resolved once");
  assert.equal(screens.split('setScreen("main")').length - 1, 1, "setScreen main still repeated outside toMain");
  assert.equal(screens.split("setScreen(creating)").length - 1, 1, "setScreen creating still repeated outside backToList");
  assert.ok(screens.includes("back={toMain}"), "panel back does not read toMain");
  assert.ok(screens.includes("back={backToList}"), "creator back does not read backToList");
});

// Shrine travel rows built their ok class inline in JSX while place and
// status were resolved once; resolve the row class once.
test("shrine travel rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const travel = src.slice(src.indexOf("function TravelMap"), src.indexOf("function Journal"));
  assert.ok(travel.includes('const rowClass = ["vm-craft", known && "ok"].filter(Boolean).join(" ");'), "shrine row class not resolved once");
  assert.ok(travel.includes("className={rowClass}"), "shrine class does not read rowClass");
  assert.equal(travel.split('known ? "ok"').length - 1, 0, "known still branched in shrine class");
});

// Bar built its vm-vbar kind class inline in JSX; resolve the bar
// class once beside name/shown.
test("vital bar resolves bar class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bar = src.slice(src.indexOf("function Bar("), src.indexOf("function Crowns"));
  assert.ok(bar.includes('const barClass = ["vm-vbar", kind].filter(Boolean).join(" ");'), "bar class not resolved once");
  assert.ok(bar.includes("className={barClass}"), "bar does not read barClass");
  assert.equal(bar.split("vm-vbar ${").length - 1, 0, "bar class still built inline");
});

// DeathScreen built its online/waking root class inline in JSX while
// hasAlly and waking were resolved once; resolve the dead class once.
test("death screen resolves dead class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const dead = src.slice(src.indexOf("function DeathScreen"), src.indexOf("function Ending"));
  assert.ok(dead.includes('const deadClass = ["vm-dead", hasAlly && "online", waking && "waking"].filter(Boolean).join(" ");'), "dead class not resolved once");
  assert.ok(dead.includes("className={deadClass}"), "death root does not read deadClass");
  assert.equal(dead.split("vm-dead${").length - 1, 0, "dead class still built inline");
});

// The wake key hint built its pad class inline in JSX while pad was
// resolved once; resolve the key class once beside deadClass.
test("death screen resolves key class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const dead = src.slice(src.indexOf("function DeathScreen"), src.indexOf("function Ending"));
  assert.ok(dead.includes('const keyClass = ["vm-dead-key", pad && "pad"].filter(Boolean).join(" ");'), "key class not resolved once");
  assert.ok(dead.includes('<kbd className={keyClass} aria-hidden="true">'), "key hint does not read keyClass");
  assert.equal(dead.split("vm-dead-key${").length - 1, 0, "key class still built inline");
});

// Minimap built its button label inline in JSX beside the resolved
// button class; resolve the button label once with it.
test("minimap resolves button label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const minimap = src.slice(src.indexOf("function Minimap"), src.indexOf("function Bar("));
  assert.ok(minimap.includes('const buttonLabel = `Minimap${place ? `, ${place}` : ""}, ${clock}. Open the map`;'), "minimap button label not resolved once");
  assert.ok(minimap.includes("aria-label={buttonLabel}"), "minimap button does not read buttonLabel");
  assert.equal(minimap.split("aria-label={`Minimap${place").length - 1, 0, "minimap button label still built in JSX");
});

// Shrine travel rows built the accessible label inline in JSX beside
// resolved place/status/rowClass; resolve the travel label once.
test("shrine rows resolve travel label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const travelLabel = here ? `${place}: you are here` : !known ? `${place}: not found yet` : !atShrine ? `Travel to ${place}: rest at a shrine to travel` : `Travel to ${place}`;'), "travel label not resolved once");
  assert.ok(src.includes("aria-label={travelLabel}"), "travel button does not read travelLabel");
  assert.equal(src.split("aria-label={here ?").length - 1, 0, "travel label still built in JSX");
});

// Bounty rows built the Claim accessible label inline in JSX beside
// resolved claimable/rowClass/tally; resolve the claim label once.
test("bounty rows resolve claim label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const claimLabel = `Claim ${name}: pays ${reward}`;"), "claim label not resolved once");
  assert.ok(src.includes("aria-label={claimLabel}"), "claim button does not read claimLabel");
  assert.equal(src.split("aria-label={`Claim ${name}").length - 1, 0, "claim label still built in JSX");
});

// Quest rows built the Follow accessible label inline in JSX beside
// resolved followVerb/followText/rowClass; resolve the follow label once.
test("quest rows resolve follow label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const followLabel = `${followVerb} ${name}`;"), "follow label not resolved once");
  assert.ok(src.includes("aria-label={followLabel}"), "follow button does not read followLabel");
  assert.equal(src.split("aria-label={`${followVerb} ${name}`}").length - 1, 0, "follow label still built in JSX");
});

// Mark rows built their progress-bar width inline in JSX beside
// resolved have/need/progress/rowClass; resolve it once.
test("mark rows resolve progress width once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const markWidth = `${Math.min(100, (have / need) * 100)}%`;"), "mark width not resolved once");
  assert.ok(src.includes("<i style={{ width: markWidth }} />"), "mark bar does not read markWidth");
  assert.equal(src.split("(have / need) * 100").length - 1, 1, "mark width still built inline");
});

// Beast rows built their status text inline in JSX beside resolved
// slain/unknown; resolve the status text once per row.
test("beast rows resolve status text once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const statusText = slain ? lore : unknown ? "Not yet met." : "Seen, not yet beaten. Kill one to learn its ways.";'), "status text not resolved once");
  assert.ok(src.includes("<span>{statusText}</span>"), "beast row does not read statusText");
  assert.equal(src.split('{slain ? lore : unknown ?').length - 1, 0, "status text still branched in JSX");
});

// Mark rows built their rank and detail text inline in JSX beside
// resolved marked/boon/how; resolve both once per row.
test("mark rows resolve rank and detail text once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const rankText = marked ? "Rank " + RANK_NAMES[rank] : "Unmarked";'), "rank text not resolved once");
  assert.ok(src.includes("const detailText = marked ? boon : how;"), "detail text not resolved once");
  assert.ok(src.includes("<em>{rankText}</em>"), "mark row does not read rankText");
  assert.ok(src.includes("<span>{detailText}</span>"), "mark row does not read detailText");
  assert.equal(src.split('{marked ? "Rank "').length - 1, 0, "rank text still branched in JSX");
  assert.equal(src.split("{marked ? boon : how}").length - 1, 0, "detail text still branched in JSX");
});

// DeathScreen built the Wake button text and key hint inline in JSX
// beside resolved waking/pad; resolve both once.
test("death screen resolves wake text and key hint once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const dead = src.slice(src.indexOf("function DeathScreen"), src.indexOf("function Ending"));
  assert.ok(dead.includes('const wakeText = waking ? "Waking…" : "Wake";'), "wake text not resolved once");
  assert.ok(dead.includes('const wakeKey = pad ? "A" : "E / Enter";'), "wake key hint not resolved once");
  assert.ok(dead.includes("<span>{wakeText}</span>"), "wake button does not read wakeText");
  assert.ok(dead.includes("{wakeKey}"), "wake hint does not read wakeKey");
  assert.equal(dead.split('{waking ? "Waking').length - 1, 0, "wake text still branched in JSX");
  assert.equal(dead.split('{pad ? "A"').length - 1, 0, "wake key still branched in JSX");
});

// Mark rows built their progress note inline in JSX beside resolved
// progress/marked/how/next; resolve the note once per row.
test("mark rows resolve progress note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const progressNote = `${progress} · ${marked ? how + " " : ""}Next: ${next}`;'), "progress note not resolved once");
  assert.ok(src.includes("<small>{progressNote}</small>"), "mark row does not read progressNote");
  assert.equal(src.split("{progress} · {marked ?").length - 1, 0, "progress note still branched in JSX");
});

// Beast rows built their where/next note inline in JSX beside
// resolved where/next/unknown; resolve the note once per row.
test("beast rows resolve where note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const whereNote = next ? `${where} · ${next}` : where;'), "where note not resolved once");
  assert.ok(src.includes("<small>{whereNote}</small>"), "beast row does not read whereNote");
  assert.equal(src.split('{next && " · " + next}').length - 1, 0, "where note still branched in JSX");
});

// Quest rows built their shared/progress badges inline in JSX beside
// resolved shared/progress; resolve each badge once per row.
test("quest rows resolve shared and progress badges once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const sharedBadge = shared ? <em> · Party mission</em> : null;"), "shared badge not resolved once");
  assert.ok(src.includes("const progressBadge = progress ? <em>{progress}</em> : null;"), "progress badge not resolved once");
  assert.ok(src.includes("<b>{name}{sharedBadge}</b>"), "quest row does not read sharedBadge");
  assert.ok(src.includes("{step} {progressBadge}"), "quest row does not read progressBadge");
  assert.equal(src.split("{shared && <em>").length - 1, 0, "shared badge still branched in JSX");
  assert.equal(src.split("{progress && <em>").length - 1, 0, "progress badge still branched in JSX");
});

// Quest rows built the step line inline in JSX beside resolved
// sub/stepN/steps; resolve the line once per row.
test("quest rows resolve step note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const stepNote = `${sub} · step ${stepN} of ${steps}`;"), "step note not resolved once");
  assert.ok(src.includes("<small>{stepNote}</small>"), "quest row does not read stepNote");
  assert.equal(src.split("<small>{sub} · step {stepN} of {steps}</small>").length - 1, 0, "step note still built in JSX");
});

// HUD built the hunger bar kind/aria inline in JSX beside resolved
// hungerState; resolve both once.
test("hud resolves hunger bar kind and aria once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const hungerKind = `food ${hungerState}`;"), "hunger kind not resolved once");
  assert.ok(src.includes("const hungerAria = `Hunger: ${HUNGER_LABEL[hungerState]}`;"), "hunger aria not resolved once");
  assert.ok(src.includes("kind={hungerKind}"), "hunger bar does not read hungerKind");
  assert.ok(src.includes("aria={hungerAria}"), "hunger bar does not read hungerAria");
  assert.equal(src.split("kind={`food ${hungerState}`}").length - 1, 0, "hunger kind still built in JSX");
});

// HUD built the level text and xp bar width inline in JSX beside resolved
// xpNow/xpLo/xpHi; resolve both once.
test("hud resolves level note and xp width once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const levelNote = `Lv ${hud.level}`;"), "level note not resolved once");
  assert.ok(src.includes("const xpWidth = `${xpFill(xpNow, xpLo, xpHi)}%`;"), "xp width not resolved once");
  assert.ok(src.includes('<span className="vm-lvl">{levelNote}</span>'), "level text does not read levelNote");
  assert.ok(src.includes("<i style={{ width: xpWidth }} />"), "xp bar does not read xpWidth");
  assert.equal(src.split("Lv {hud.level}").length - 1, 0, "level note still built in JSX");
});

// HUD walked hud.name/weapon/weaponId/crowns inline in JSX beside resolved
// levelNote/xpWidth; resolve the identity/weapon row once.
test("hud resolves name and weapon row once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { name: hudName, weapon: hudWeapon, weaponId: hudWeaponId, crowns: hudCrowns } = hud;"), "hud identity/weapon not destructured once");
  assert.ok(src.includes('<span className="vm-name-text">{hudName}</span>'), "name does not read hudName");
  assert.ok(src.includes("<ItemIcon id={hudWeaponId} size={22} />"), "weapon icon does not read hudWeaponId");
  assert.ok(src.includes("<span>{hudWeapon}</span>"), "weapon name does not read hudWeapon");
  assert.ok(src.includes("<Crowns n={hudCrowns} size={16} />"), "crowns do not read hudCrowns");
  assert.equal(src.split("hud.weapon").length - 1, 0, "hud.weapon still walked in JSX");
});
