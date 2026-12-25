import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onlineWorldActionLabel } from "./onlineWorldActionLabel.ts";

// World cards say only Play, Delete or Leave. Several worlds share those
// words, so the name has to say which world. The confirm step says Really
// delete or Really leave and needs the world too. The visible words stay.

test("play, delete and leave name the world and keep the action", () => {
  assert.equal(onlineWorldActionLabel("play", "Hearthfen"), "Play Hearthfen");
  assert.equal(onlineWorldActionLabel("delete", "Mara's Realm"), "Delete Mara's Realm");
  assert.equal(onlineWorldActionLabel("leave", "North Watch"), "Leave North Watch");
  assert.equal(onlineWorldActionLabel("play", "A: B"), "Play A: B");
  assert.equal(onlineWorldActionLabel("delete", "Leave me"), "Delete Leave me");
  assert.equal(onlineWorldActionLabel("leave", "Delete me"), "Leave Delete me");
  assert.equal(onlineWorldActionLabel("play", ""), "Play ");
});

test("the confirm step names the world and keeps Really delete or Really leave", () => {
  assert.equal(onlineWorldActionLabel("reallyDelete", "Hearthfen"), "Really delete Hearthfen");
  assert.equal(onlineWorldActionLabel("reallyLeave", "North Watch"), "Really leave North Watch");
  assert.equal(onlineWorldActionLabel("reallyDelete", "Really leave"), "Really delete Really leave");
  assert.equal(onlineWorldActionLabel("reallyLeave", "Really delete"), "Really leave Really delete");
  assert.equal(onlineWorldActionLabel("reallyDelete", "Mara's Realm"), "Really delete Mara's Realm");
  assert.notEqual(onlineWorldActionLabel("reallyDelete", "Hearthfen"), onlineWorldActionLabel("delete", "Hearthfen"));
  assert.notEqual(onlineWorldActionLabel("reallyLeave", "North Watch"), onlineWorldActionLabel("leave", "North Watch"));
});

test("world-card buttons speak the helper as title and aria-label, and Back has a title", () => {
  const src = readFileSync(new URL("./Online.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { onlineWorldActionLabel } from "./onlineWorldActionLabel";'), "world cards do not use the label helper");
  assert.ok(src.includes('const playLabel = onlineWorldActionLabel("play", w.name);'), "play does not name the world");
  assert.ok(
    src.includes('const dropLabel = onlineWorldActionLabel(confirmDel === w.id ? (w.mine ? "reallyDelete" : "reallyLeave") : (w.mine ? "delete" : "leave"), w.name);'),
    "delete and leave do not name the world",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small primary" onClick={() => enter(`Entering ${w.name}…`, () => realm!.enter(w.id, char.id), "worlds")} title={playLabel} aria-label={playLabel}>'),
    "play lost its enter handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small danger" onClick={() => dropWorld(w)} title={dropLabel} aria-label={dropLabel}>'),
    "confirm lost its drop handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small" onClick={(e) => { e.currentTarget.blur(); setConfirmDel(w.id); }} title={dropLabel} aria-label={dropLabel}>'),
    "delete or leave lost its confirm arm, or its title and aria-label can drift",
  );
  assert.ok(src.includes('{w.mine ? "Really delete" : "Really leave"}'), "confirm visible text changed");
  assert.ok(src.includes('{w.mine ? "Delete" : "Leave"}'), "delete and leave visible text changed");
  assert.ok(src.includes("title={playLabel} aria-label={playLabel}>\n                    Play\n"), "play visible text changed");
  assert.equal(src.split("\n                    Play\n").length - 1, 2, "a Play label changed");
  assert.equal(src.includes('aria-label={(w.mine ? "Delete " : "Leave ") + w.name}'), false, "delete still builds its name inline");
  assert.equal(src.split("title={playLabel} aria-label={playLabel}").length - 1, 1, "play title and name are not one string");
  assert.equal(src.split("title={dropLabel} aria-label={dropLabel}").length - 1, 2, "delete, leave or confirm is still unnamed");
  assert.equal(src.split('realm!.enter(w.id, char.id)').length - 1, 1, "play no longer enters that world");
  assert.equal(src.split("onClick={() => dropWorld(w)}").length - 1, 1, "confirm no longer drops that world");
  assert.equal(src.split("setConfirmDel(w.id)").length - 1, 1, "delete or leave no longer asks first");
  assert.ok(src.includes('<button className="vm-icon" onClick={onBack} title="Back" aria-label="Back">'), "panel Back has no title");
  assert.ok(src.includes('<button className="vm-icon" onClick={backToMain} title="Back" aria-label="Back">'), "character panel Back has no title");
  assert.equal(src.split('title="Back"').length - 1, 2, "a panel Back icon has no title");
  assert.equal(src.split('aria-label="Back"').length - 1, 2, "a panel Back icon lost its name");
  assert.ok(src.includes('aria-label={"Delete " + c.name}'), "character delete name changed");
});
