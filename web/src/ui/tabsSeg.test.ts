import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// App.tsx is JSX, so node cannot import it; pin the tab bars in source.
// Journal and shop tabs showed the open tab only by class, unlike the bag
// pack tabs beside them which announce aria-pressed.
test("journal tabs announce the open tab", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const tab of ["quests", "marks", "places", "beasts", "bounties", "disciplines", "talents", "deeds"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.ok(app.includes(`aria-pressed={${on}}`), `journal ${tab} tab does not announce selection`);
  }
  assert.ok(app.includes('aria-label="Journal sections"'), "journal tab group unlabelled");
});

test("journal tab counts say what they count", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const label of [
    "const questsLabel = `Quests, ${liveCount} active`;",
    "const marksLabel = `Marks, ${marksRanks} of ${marksMax} ranks earned`;",
    "const placesLabel = `Places, ${placesFound} of ${placesCount} places found`;",
    "const beastsLabel = `Bestiary, ${beastsSlain} of ${beastsCount} beasts slain`;",
    "const bountiesLabel = `Bounties, ${bountiesPaid} of ${bountyCount} bounties paid`;",
    "const deedsLabel = `Deeds, ${deedsDone} of ${deedsCount} deeds done`;",
    'const disciplinesLabel = `Disciplines${hasFocusFree ? `, ${focusFree} focus free` : ""}`;',
    'const talentsLabel = `Talents${hasTalentFree ? `, ${countLabel(talentFree, "point")} to spend` : ""}`;',
    "aria-label={questsLabel}",
    "aria-label={disciplinesLabel}",
    "aria-label={talentsLabel}",
  ]) {
    assert.ok(app.includes(label), `journal tab missing label: ${label}`);
  }
});

test("shop tabs announce the open tab", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const tab of ["buy", "sell"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.ok(app.includes(`aria-pressed={${on}}`), `shop ${tab} tab does not announce selection`);
  }
  // Sell only renders when the shop buys; the group label must not
  // promise a Sell tab that is not there.
  assert.ok(app.includes('const tabsLabel = buys ? "Buy or sell" : "Buy";') && app.includes("aria-label={tabsLabel}"), "shop tab group label promises Sell when absent");
});

test("mark rank numerals come from RANK_NAMES, not a copied list", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes('["", "I", "II", "III"]'), "mark rank numerals copied inline beside RANK_NAMES import");
  assert.ok(app.includes('"Rank " + RANK_NAMES[rank]'), "mark rank does not read RANK_NAMES");
});

test("beast study names come from STUDY_NAMES, not a copied list", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes('["", "", "Known", "Studied", "Mastered"]'), "beast study names copied inline");
  assert.ok(app.includes("STUDY_NAMES[rank]"), "beast rank does not read STUDY_NAMES");
  assert.ok(app.includes('from "./game/data/renown"'), "STUDY_NAMES not imported from renown");
});

test("bag category counts say what they count", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(
    app.includes('const catLabel = `${label}, ${countLabel(n, "item")}`;') && app.includes("aria-label={catLabel}"),
    "bag category count is a bare number beside the label",
  );
});

test("mark max rank derives from RANK_NAMES, not a literal 3", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("marks.length * 3"), "marks tab total hardcodes max rank 3");
  assert.ok(!app.includes("rank < 3"), "mark progress hardcodes max rank 3");
  assert.ok(app.includes("const MAX_RANK = RANK_NAMES.length - 1;"), "MAX_RANK not derived from RANK_NAMES");
});

test("death buried rank uses MAX_RANK, not a literal 3", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("d.buried.rank >= 3"), "death buried rank hardcodes max rank 3");
  assert.ok(app.includes("buriedRankNo >= MAX_RANK"), "death buried rank does not use MAX_RANK");
});

test("unknown journal entries announce as unknown, not question marks", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Unseen places/beasts show "? ? ?", which a screen reader reads as
  // punctuation (or skips), leaving the entry nameless.
  assert.ok(
    app.includes('role="img" aria-label="Unknown place"'),
    "unknown place has no spoken name",
  );
  assert.ok(
    app.includes('role="img" aria-label="Unknown beast"'),
    "unknown beast has no spoken name",
  );
});

test("bounty board intro counts the board, not a hard-coded three", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(!app.includes("Three bounties stand on the board"), "bounty intro hardcodes board size");
  assert.ok(app.includes('bountyCount === 1 ? "bounty stands" : "bounties stand"'), "bounty intro does not count the board");
});

test("backpack tab group label covers every tab in it", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // The group holds Backpack/Craft/Equipment/Skills/Journal/Map, but was
  // labelled "Backpack, crafting and journal", omitting three of them.
  assert.ok(app.includes('aria-label="Backpack sections"'), "backpack tab group label omits tabs");
  assert.ok(!app.includes('aria-label="Backpack, crafting and journal"'), "stale backpack tab group label remains");
});

test("journal tab counts are computed once, not per label and badge", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Each count was filtered/reduced twice per render: once for the
  // tab's aria-label and once for the visible <em> badge beside it.
  for (const [name, expr] of [
    ["marksRanks", "marks.reduce((n, m) => n + m.rank, 0)"],
    ["placesFound", "places.filter((p) => p.found).length"],
    ["beastsSlain", "beasts.filter((b) => b.kills > 0).length"],
    ["bountiesPaid", "bounties.filter((b) => b.paid).length"],
    ["deedsDone", "deeds.filter((d) => d.done).length"],
  ] as const) {
    assert.ok(app.includes(`const ${name} = ${expr};`), `${name} not computed once`);
    assert.equal(app.split(expr).length - 1, 1, `${name} expression still computed more than once`);
  }
});

test("journal resolves codex and free-point counts once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Journal walked hud.codex ten times per render (seven section
  // lists plus the card) and hud.focusFree/hud.talentFree three
  // times each (tab label gate, label count, badge).
  const journal = app.slice(app.indexOf("function Journal"), app.indexOf("function Talk"));
  assert.ok(journal.includes("const codex = hud.codex;"), "journal codex not resolved once");
  assert.equal(journal.split("hud.codex").length - 1, 1, "hud.codex still walked in Journal");
  assert.ok(journal.includes("const { focusFree, talentFree } = hud;"), "free-point counts not resolved once");
  for (const field of ["hud.focusFree", "hud.talentFree"]) {
    assert.equal(journal.split(field).length - 1, 0, `${field} still walked in Journal`);
  }
  // Each tab then re-derived its > 0 gate for the label and the badge.
  assert.ok(journal.includes("const hasFocusFree = focusFree > 0;"), "hasFocusFree const missing");
  assert.ok(journal.includes("const hasTalentFree = talentFree > 0;"), "hasTalentFree const missing");
  assert.equal(journal.split("focusFree > 0").length - 1, 1, "focusFree gate re-derived outside hasFocusFree");
  assert.equal(journal.split("talentFree > 0").length - 1, 1, "talentFree gate re-derived outside hasTalentFree");
  assert.ok(journal.includes("const focusBadge = hasFocusFree ? <em>{focusFree}</em> : null;"), "disciplines badge does not gate on hasFocusFree");
  assert.ok(journal.includes("const talentBadge = hasTalentFree ? <em>{talentFree}</em> : null;"), "talents badge does not gate on hasTalentFree");
});

// Journal filtered hud.journal twice from separate walks (live/done)
// and walked codex.card three times in the marks tab (gate, title,
// lines) while every other codex section was resolved up top.
test("journal resolves entries and card once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function TravelMap"), src.indexOf("function Talk"));
  assert.ok(journal.includes("const entries = hud.journal;"), "journal entries not resolved once");
  assert.equal(journal.split("hud.journal").length - 1, 1, "hud.journal still walked in Journal");
  assert.ok(journal.includes("const card = codex?.card;"), "journal card not resolved once");
  assert.equal(journal.split("codex?.card").length - 1, 1, "codex.card still walked in Journal");
  assert.ok(journal.includes("{card && ("), "card gate does not read the shared const");
  assert.ok(journal.includes("<em>{card.title}</em>"), "card title does not read the shared const");
});

// Journal filtered the entry list twice per render to split live
// quests from done ones; now one partition pass.
test("journal partitions entries in one pass", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  assert.ok(!journal.includes("entries.filter"), "journal still filters entries per partition");
  assert.ok(journal.includes("const live: typeof entries = [];"), "live partition missing");
  assert.ok(journal.includes("(j.done ? done : live).push(j);"), "entries not partitioned in one pass");
});

// Each journal tab button compared tab === "x" twice (class and
// aria-pressed); selection now resolved once per tab.
test("journal tab selection is resolved once per tab", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  for (const tab of ["quests", "marks", "places", "beasts", "bounties", "disciplines", "talents", "deeds"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.ok(journal.includes(`const ${on} = tab === "${tab}";`), `${tab} selection not resolved once`);
    assert.equal(journal.split(`tab === "${tab}"`).length - 1, 1, `tab === "${tab}" still compared outside its const`);
    assert.ok(journal.includes(`className={${tab}Class} aria-pressed={${on}}`), `${tab} button does not read its selection const`);
    assert.ok(journal.includes(`const ${tab}Class = ${on} ? "on" : "";`), `${tab} class not resolved once`);
  }
});

// Mark rows walked m.rank five times (class, rank label, boon/how,
// bar gate, next line) plus m.have/m.need/m.how twice each.
test("mark rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const marks = journal.slice(journal.indexOf("{marks.map"), journal.indexOf('{onPlaces &&'));
  assert.ok(marks.includes("const { id, name, rank, boon, how, have, need, next } = m;"), "mark fields not resolved once");
  for (const field of ["m.id", "m.rank", "m.have", "m.need", "m.how", "m.name", "m.boon", "m.next"]) {
    assert.equal(marks.split(field).length - 1, 0, `${field} still walked in mark rows`);
  }
});

// Place rows walked p.found four times and p.heard three times
// (class, name gate, Found badge, line choice).
test("place rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const places = journal.slice(journal.indexOf("{places.map"), journal.indexOf('{onBeasts &&'));
  assert.ok(places.includes("const { id, name, found, heard, line } = p;"), "place fields not resolved once");
  for (const field of ["p.id", "p.found", "p.heard", "p.name", "p.line"]) {
    assert.equal(places.split(field).length - 1, 0, `${field} still walked in place rows`);
  }
});

// Beast rows walked b.seen three times and b.kills three times
// (class, name gate, lore choice, study badge, where line).
test("beast rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const beasts = journal.slice(journal.indexOf("{beasts.map"), journal.indexOf('{onDeeds &&'));
  assert.ok(beasts.includes("const { id, name, boss, seen, kills, rank, lore, notes, where, next } = b;"), "beast fields not resolved once");
  for (const field of ["b.id", "b.seen", "b.kills", "b.name", "b.boss", "b.rank", "b.lore", "b.notes", "b.where", "b.next"]) {
    assert.equal(beasts.split(field).length - 1, 0, `${field} still walked in beast rows`);
  }
});

// Quest rows walked j.tracked four times (class, aria-pressed,
// follow label, button text) and j.name twice.
test("quest rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const quests = journal.slice(journal.indexOf("{live.map"), journal.indexOf("{hasDone"));
  assert.ok(quests.includes("const { id, main, tracked, name, shared, step, progress, sub, stepN, steps } = j;"), "quest fields not resolved once");
  for (const field of ["j.id", "j.tracked", "j.name", "j.main", "j.shared", "j.step", "j.progress", "j.sub", "j.steps"]) {
    assert.equal(quests.split(field).length - 1, 0, `${field} still walked in quest rows`);
  }
});

// Bounty rows walked b.paid three times (class, Paid badge, claim
// gate) plus b.name/b.reward/b.n/b.of twice each.
test("bounty rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const bounties = journal.slice(journal.indexOf("{bounties.map"), journal.indexOf('{onDisciplines &&'));
  assert.ok(bounties.includes("const { id, name, paid, n, of, text, reward } = b;"), "bounty fields not resolved once");
  for (const field of ["b.id", "b.paid", "b.name", "b.reward", "b.n", "b.of", "b.text"]) {
    assert.equal(bounties.split(field).length - 1, 0, `${field} still walked in bounty rows`);
  }
});

// Each bag tab button compared tab === "x" twice (class and
// aria-pressed), and the panel label/gates compared again.
test("bag tab selection is resolved once per tab", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  for (const tab of ["bag", "craft", "gear"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.ok(bag.includes(`const ${on} = tab === "${tab}";`), `${tab} selection not resolved once`);
    assert.equal(bag.split(`tab === "${tab}"`).length - 1, 1, `tab === "${tab}" still compared outside its const`);
    assert.ok(bag.includes(`className={${tab}Class} aria-pressed={${on}}`), `${tab} button does not read its selection const`);
    assert.ok(bag.includes(`const ${tab}Class = ${on} ? "on" : "";`), `${tab} class not resolved once`);
  }
});

// Each bag category button compared cat === c twice (class and
// aria-pressed); selection now resolved once per row.
test("bag category selection is resolved once per row", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const on = cat === c;"), "category selection not resolved once");
  assert.equal(bag.split("cat === c").length - 1, 1, "cat === c still compared outside its const");
  assert.ok(bag.includes('className={catClass} aria-pressed={on}'), "category button does not read its selection const");
  assert.ok(bag.includes('const catClass = on ? "on" : "";'), "category class not resolved once");
});

// Each shop tab button compared tab === "x" twice (class and
// aria-pressed) and the buy gate compared it a third time; selection
// now resolved once per tab.
test("shop tab selection is resolved once per tab", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  for (const tab of ["buy", "sell"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.ok(shop.includes(`const ${on} = tab === "${tab}";`), `${tab} selection not resolved once`);
    assert.equal(shop.split(`tab === "${tab}"`).length - 1, 1, `tab === "${tab}" still compared outside its const`);
    assert.ok(shop.includes(`className={${tab}Class} aria-pressed={${on}}`), `${tab} button does not read its selection const`);
    assert.ok(shop.includes(`const ${tab}Class = ${on} ? "on" : "";`), `${tab} class not resolved once`);
  }
  assert.ok(shop.includes("{onBuy\n"), "shop body gate does not read the buy const");
});

// Journal section gates each re-compared tab === "x" although the
// selection consts already existed for the tab buttons.
test("journal section gates read the selection consts", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  for (const tab of ["quests", "marks", "places", "beasts", "bounties", "disciplines", "talents", "deeds"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.equal(journal.split(`tab === "${tab}"`).length - 1, 1, `tab === "${tab}" still compared outside its const`);
    assert.ok(journal.includes(`{${on} &&`) || journal.includes(`{${on} && `), `${tab} section gate does not read its const`);
  }
});

// Journal tab badges walked each list's length twice (aria-label and
// visible <em>), marks multiplying by MAX_RANK both times, and the
// quests empty gate walked live.length a third time.
test("journal tab badge lengths are resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  for (const [name, expr] of [
    ["liveCount", "live.length"],
    ["marksMax", "marks.length * MAX_RANK"],
    ["placesCount", "places.length"],
    ["beastsCount", "beasts.length"],
    ["deedsCount", "deeds.length"],
  ] as const) {
    assert.ok(journal.includes(`const ${name} = ${expr};`), `${name} not resolved once`);
    assert.equal(journal.split(expr).length - 1, 1, `${expr} still walked outside its const`);
  }
});

// DeathScreen walked buried.have/need/rank/boon inline (percent,
// rank label, progress text, boon line).
test("death screen resolves buried fields once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const death = app.slice(app.indexOf("function DeathScreen"), app.indexOf("function Ending"));
  assert.ok(death.includes("const { have: buriedHave, need: buriedNeed, rank: buriedRankNo, boon: buriedBoon } = buried;"), "buried fields not resolved once");
  assert.equal(death.split("buried.").length - 1, 0, "buried. still walked outside the destructure");
});

// Place rows re-derived heard || found twice (class, name gate).
test("place rows resolve the known gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const places = journal.slice(journal.indexOf("{places.map"), journal.indexOf("{onBeasts &&"));
  assert.ok(places.includes("const known = heard || found;"), "place known gate not resolved once");
  assert.equal(places.split("heard || found").length - 1, 1, "heard || found still derived per use");
  assert.ok(places.includes('const rowClass = ["vm-quest", found ? "main" : known ? "" : "done"].filter(Boolean).join(" ");'), "place row class does not read known");
  assert.ok(places.includes("{known ? name :"), "place name gate does not read known");
});

// Beast rows compared kills > 0 twice (study badge, lore choice).
test("beast rows resolve the slain gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const beasts = journal.slice(journal.indexOf("{beasts.map"), journal.indexOf("{onDeeds &&"));
  assert.ok(beasts.includes("const slain = kills > 0;"), "beast slain gate not resolved once");
  assert.equal(beasts.split("kills > 0").length - 1, 1, "kills > 0 still compared per use");
  assert.ok(beasts.includes("{slain && ("), "study badge does not read slain");
  assert.ok(beasts.includes("const statusText = slain ? lore :"), "lore choice does not read slain");
});

// Talents intro hand-rolled its point plural while the tab label
// already used countLabel; share the count grammar.
test("talents intro counts points with countLabel", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  assert.ok(journal.includes('const talentsIntro = `${free > 0 ? `${countLabel(free, "point")} to spend. ` : "No points to spend. "}'), "talents intro does not count points with countLabel");
  assert.equal(journal.split("free > 1").length - 1, 0, "talents intro still hand-rolls the point plural");
});

// Bounty rows re-derived paid/progress for class, status and claim gate.
test("bounty rows resolve claimable gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const bounties = journal.slice(journal.indexOf("{bounties.map"), journal.indexOf("{onDisciplines &&"));
  assert.ok(bounties.includes("const claimable = !paid && n >= of;"), "bounty claimable gate not resolved once");
  assert.equal(bounties.split("n >= of").length - 1, 1, "n >= of still compared per use");
  assert.ok(bounties.includes("{claimable && ("), "claim button does not read claimable");
});

// Beast rows re-derived seen for class, name, lore and where gates.
test("beast rows resolve unknown gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const beasts = journal.slice(journal.indexOf("{beasts.map"), journal.indexOf("{onDeeds &&"));
  assert.ok(beasts.includes("const unknown = !seen;"), "beast unknown gate not resolved once");
  assert.ok(beasts.includes('${unknown ? "done" : ""}'), "beast class does not read unknown");
  assert.ok(beasts.includes("{unknown ? <span"), "beast name gate does not read unknown");
  assert.ok(beasts.includes("{!unknown && <small>{whereNote}</small>}"), "beast where gate does not read unknown");
});

// Mark rows re-derived rank cap and have/need progress per use.
test("mark rows resolve maxed and progress once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const marks = journal.slice(journal.indexOf("{marks.map"), journal.indexOf("{onPlaces &&"));
  assert.ok(marks.includes("const maxed = rank >= MAX_RANK;"), "mark maxed gate not resolved once");
  assert.ok(marks.includes("const progress = `${have}/${need}`;"), "mark progress not resolved once");
  assert.ok(marks.includes("{maxed ? ("), "mark cap gate does not read maxed");
  assert.ok(marks.includes("{progress} ·"), "mark progress text does not read progress");
});

// Place rows re-derived found/heard for class and detail line.
test("place rows resolve state and detail once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const places = journal.slice(journal.indexOf("{places.map"), journal.indexOf("{onBeasts &&"));
  assert.ok(places.includes('const rowClass = ["vm-quest", found ? "main" : known ? "" : "done"].filter(Boolean).join(" ");'), "place row class not resolved once");
  assert.ok(places.includes('const detail = heard ? line : found ? "Found without being told." : "No one has told you of this yet.";'), "place detail not resolved once");
  assert.ok(places.includes("className={rowClass}"), "place class does not read rowClass");
  assert.ok(places.includes("<span>{detail}</span>"), "place detail line does not read detail");
});

// Quest done heading walked done.length inline while liveCount was resolved.
test("journal resolves done quest count and gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  assert.ok(journal.includes("const doneCount = done.length;"), "done count not resolved once");
  assert.equal(journal.split("done.length").length - 1, 1, "done.length still walked outside its const");
  assert.ok(journal.includes("const hasDone = doneCount > 0;"), "done gate not resolved once");
  assert.ok(journal.includes("{hasDone && <h3>Done</h3>}"), "done heading does not read hasDone");
});

// Party rows re-walked p.* for class, label, place and health bar.
test("party rows resolve fields, place and health once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const party = src.slice(src.indexOf("function Party"), src.indexOf("function WorldCodeRow"));
  assert.ok(party.includes("const alone = others.length === 0;"), "alone gate not resolved once");
  assert.ok(party.includes("{alone && <div"), "empty line does not read alone");
  assert.ok(party.includes("const { name, dead, away, zone, hp, max } = p;"), "party fields not resolved once");
  assert.ok(party.includes('const where = away ? "away" : dead ? "down" : zone;'), "party place not resolved once");
  assert.ok(party.includes("const health = Math.max(0, Math.min(100, (hp / max) * 100));"), "party health not resolved once");
  for (const field of ["p.name", "p.dead", "p.away", "p.zone", "p.hp", "p.max"]) {
    assert.equal(party.split(field).length - 1, 0, `${field} still walked in party rows`);
  }
});

// Bounty rows re-derived paid for class and tally text.
test("bounty rows resolve paid state and tally once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const bounties = journal.slice(journal.indexOf("{bounties.map"), journal.indexOf("{onDisciplines &&"));
  assert.ok(bounties.includes('const rowClass = ["vm-quest", paid ? "done" : "main"].filter(Boolean).join(" ");'), "bounty row class not resolved once");
  assert.ok(bounties.includes('const tally = paid ? "Paid" : `${n}/${of}`;'), "bounty tally not resolved once");
  assert.ok(bounties.includes("className={rowClass}"), "bounty class does not read rowClass");
  assert.ok(bounties.includes("<em>{tally}</em>"), "bounty tally text does not read tally");
  assert.equal(bounties.split("paid ?").length - 1, 2, "paid still branched outside its consts");
});

// Deed rows re-derived done for class and Done badge.
test("deed rows resolve done state once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const deeds = journal.slice(journal.indexOf("{deeds.map"), journal.indexOf("{onQuests &&"));
  assert.ok(deeds.includes('const rowClass = ["vm-quest", done ? "main" : "done"].filter(Boolean).join(" ");'), "deed row class not resolved once");
  assert.ok(deeds.includes("className={rowClass}"), "deed class does not read rowClass");
  assert.equal(deeds.split("done ?").length - 1, 1, "done still branched outside its const");
});

// Quest rows built their main/tracked class inline in JSX.
test("quest rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const quests = journal.slice(journal.indexOf("{live.map"), journal.indexOf("{hasDone"));
  assert.ok(quests.includes('const rowClass = ["vm-quest", main && "main", tracked && "tracked"].filter(Boolean).join(" ");'), "quest row class not resolved once");
  assert.ok(quests.includes("className={rowClass}"), "quest class does not read rowClass");
  assert.equal(quests.split('main ? "main"').length - 1, 0, "main still branched in quest class");
  assert.equal(quests.split('tracked ? "tracked"').length - 1, 0, "tracked still branched in quest class");
});

// Mark rows built their main class inline in JSX while the marked
// gate was resolved once; resolve the row class once.
test("mark rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  const marks = journal.slice(journal.indexOf("{marks.map"), journal.indexOf("{onPlaces &&"));
  assert.ok(marks.includes('const rowClass = ["vm-quest", "vm-mark", marked && "main"].filter(Boolean).join(" ");'), "mark row class not resolved once");
  assert.ok(marks.includes("className={rowClass}"), "mark class does not read rowClass");
  assert.equal(marks.split('marked ? "main"').length - 1, 0, "marked still branched in mark class");
});

// Bag pack tabs built their on class inline in JSX.
test("bag tabs resolve tab classes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const bagClass = onBag ? "on" : "";'), "bag tab class not resolved once");
  assert.ok(bag.includes('const craftClass = onCraft ? "on" : "";'), "craft tab class not resolved once");
  assert.ok(bag.includes('const gearClass = onGear ? "on" : "";'), "gear tab class not resolved once");
  assert.ok(bag.includes("className={bagClass}"), "bag tab does not read bagClass");
  assert.ok(bag.includes("className={craftClass}"), "craft tab does not read craftClass");
  assert.ok(bag.includes("className={gearClass}"), "gear tab does not read gearClass");
  assert.equal(bag.split('onBag ? "on"').length - 1, 1, "onBag still branched outside its const");
  assert.equal(bag.split('onCraft ? "on"').length - 1, 1, "onCraft still branched outside its const");
  assert.equal(bag.split('onGear ? "on"').length - 1, 1, "onGear still branched outside its const");
});

// Journal tabs built their on class inline in JSX.
test("journal tabs resolve tab classes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const journal = src.slice(src.indexOf("function Journal"), src.indexOf("function Talk"));
  for (const tab of ["quests", "marks", "places", "beasts", "bounties", "disciplines", "talents", "deeds"]) {
    const on = "on" + tab[0].toUpperCase() + tab.slice(1);
    assert.ok(journal.includes(`const ${tab}Class = ${on} ? "on" : "";`), `${tab} tab class not resolved once`);
    assert.ok(journal.includes(`className={${tab}Class}`), `${tab} tab does not read ${tab}Class`);
    assert.equal(journal.split(`${on} ? "on"`).length - 1, 1, `${on} still branched outside its const`);
  }
});

// Bag category rows built their on class inline in JSX while
// selection was resolved once; resolve the category class once.
test("bag categories resolve category class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const catClass = on ? "on" : "";'), "category class not resolved once");
  assert.ok(bag.includes("className={catClass}"), "category button does not read catClass");
  assert.equal(bag.split('className={on ? "on" : ""}').length - 1, 0, "category on class still branched in JSX");
});

// Journal tab buttons each built their count label inline in JSX and
// the fraction badges beside them rebuilt the same numbers; labels
// and badges resolve once beside the tab classes.
test("journal tabs resolve tab labels and badges once", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  for (const decl of [
    "const questsLabel = `Quests, ${liveCount} active`;",
    "const marksLabel = `Marks, ${marksRanks} of ${marksMax} ranks earned`;",
    "const marksBadge = `${marksRanks}/${marksMax}`;",
    "const placesBadge = `${placesFound}/${placesCount}`;",
    "const beastsBadge = `${beastsSlain}/${beastsCount}`;",
    "const bountiesBadge = `${bountiesPaid}/${bountyCount}`;",
    "const deedsBadge = `${deedsDone}/${deedsCount}`;",
  ]) {
    assert.ok(app.includes(decl), `journal tab const missing: ${decl}`);
  }
  for (const use of ["aria-label={questsLabel}", "aria-label={marksLabel}", "<em>{marksBadge}</em>", "<em>{placesBadge}</em>", "<em>{beastsBadge}</em>", "<em>{bountiesBadge}</em>", "<em>{deedsBadge}</em>"]) {
    assert.ok(app.includes(use), `journal tab does not read shared const: ${use}`);
  }
});

// Bag category rows built their count label inline in JSX beside
// the resolved category class; resolve the label once with it.
test("bag categories resolve category label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const catLabel = `${label}, ${countLabel(n, "item")}`;'), "category label not resolved once");
  assert.ok(bag.includes("aria-label={catLabel}"), "category button does not read catLabel");
  assert.equal(bag.split('aria-label={`${label}, ${countLabel(n, "item")}`}').length - 1, 0, "category label still built in JSX");
});

// Shop tab group built its label inline in JSX beside the resolved
// tab classes; resolve the group label once with them.
test("shop tabs resolve tab group label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const shop = src.slice(src.indexOf("function Shop"), src.indexOf("function TravelMap"));
  assert.ok(shop.includes('const tabsLabel = buys ? "Buy or sell" : "Buy";'), "shop tab group label not resolved once");
  assert.ok(shop.includes("aria-label={tabsLabel}"), "shop tab group does not read tabsLabel");
  assert.equal(shop.split('aria-label={buys ? "Buy or sell" : "Buy"}').length - 1, 0, "shop tab group label still branched in JSX");
});

// Bag grid built its empty note inline in JSX beside the resolved
// itemCount/shownCount; resolve the note once with them.
test("bag grid resolves empty note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const emptyNote = itemCount === 0 ? "Empty. Gather flint and wood in the forest." : "Nothing of this kind.";'), "empty note not resolved once");
  assert.ok(bag.includes('<p className="vm-sub vm-grid-note">{emptyNote}</p>'), "bag grid does not read emptyNote");
  assert.equal(bag.split('{itemCount === 0 ? "Empty.').length - 1, 0, "empty note still branched in JSX");
});

// Journal built the bounty board intro inline in JSX beside the
// resolved bountyCount; resolve the intro text once with it.
test("journal resolves bounty intro once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const bountyIntro = `${bountyCount} ${bountyCount === 1 ? "bounty stands" : "bounties stand"} on the board. Kill what is asked, then claim the pay here. A new board goes up when all are paid.`;'), "bounty intro not resolved once");
  assert.ok(src.includes('<p className="vm-sub">{bountyIntro}</p>'), "bounty board does not read bountyIntro");
  assert.equal(src.split('{bountyCount} {bountyCount === 1 ?').length - 1, 0, "bounty intro still branched in JSX");
});

// Travel map built its status note inline in JSX from hud.waystoneNote
// and atShrine; resolve the note once with the map fields.
test("travel map resolves status note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const travel = src.slice(src.indexOf("function TravelMap"), src.indexOf("function Journal"));
  assert.ok(travel.includes('const travelNote = hud.waystoneNote || (atShrine ? "Travel to a waystone or shrine you have found, or close to stay." : "Rest at a shrine to travel.");'), "travel note not resolved once");
  assert.ok(travel.includes('<p className="vm-sub" role="status">{travelNote}</p>'), "travel map does not read travelNote");
  assert.equal(travel.split("{hud.waystoneNote ||").length - 1, 0, "travel note still branched in JSX");
});

// Journal built the disciplines intro inline in JSX beside the
// resolved slots/nextSlot; resolve the intro text once with them.
test("journal resolves disciplines intro once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const disciplinesIntro = `No classes. A Technique opens when your level allows it and a Mark proves you already fight that way. Every open Technique is yours for good; hold ${slots === 1 ? "one" : slots} in focus at a time and change your mind whenever no fight is on.${nextSlot > 0 ? ` Another focus slot opens at level ${nextSlot}.` : ""}`;'), "disciplines intro not resolved once");
  assert.ok(src.includes('<p className="vm-sub">{disciplinesIntro}</p>'), "disciplines tab does not read disciplinesIntro");
  assert.equal(src.split('              {slots === 1 ? "one" : slots}').length - 1, 0, "disciplines intro still branched in JSX");
});

// Journal built the talents intro inline in JSX beside the resolved
// free points; resolve the intro text once with them.
test("journal resolves talents intro once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const talentsIntro = `${free > 0 ? `${countLabel(free, "point")} to spend. ` : "No points to spend. "}One point comes with each level up to ${TALENT_LEVEL_CAP}. There are more ranks than points, so choose.`;'), "talents intro not resolved once");
  assert.ok(src.includes('<p className="vm-sub">{talentsIntro}</p>'), "talents tab does not read talentsIntro");
  assert.equal(src.split('{free > 0 ? `${countLabel(free, "point")} to spend. `').length - 1, 1, "talents intro branched outside its const");
});

// Journal built the finds note inline in JSX beside resolved finds;
// resolve the note once with it.
test("journal resolves finds note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const findsNote = finds ? `Off the roads: ${countLabel(finds.caches, "hidden cache")} opened, ${countLabel(finds.stones, "rune stone")} read.` : "";'), "finds note not resolved once");
  assert.ok(src.includes('{finds && <p className="vm-sub">{findsNote}</p>}'), "bounties tab does not read findsNote");
  assert.equal(src.split('Off the roads: {countLabel').length - 1, 0, "finds note still built in JSX");
});

// Journal tab buttons built disciplines/talents badges inline in JSX
// beside resolved hasFocusFree/hasTalentFree; resolve each once.
test("journal resolves disciplines and talents badges once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const focusBadge = hasFocusFree ? <em>{focusFree}</em> : null;"), "focus badge not resolved once");
  assert.ok(src.includes("const talentBadge = hasTalentFree ? <em>{talentFree}</em> : null;"), "talent badge not resolved once");
  assert.ok(src.includes("Disciplines {focusBadge}"), "disciplines tab does not read focusBadge");
  assert.ok(src.includes("Talents {talentBadge}"), "talents tab does not read talentBadge");
  assert.equal(src.split("{hasFocusFree && <em>").length - 1, 0, "focus badge still branched in JSX");
  assert.equal(src.split("{hasTalentFree && <em>").length - 1, 0, "talent badge still branched in JSX");
});
