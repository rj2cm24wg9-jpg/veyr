import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { partyButtonLabel } from "./partyButtonLabel.ts";

// Join, Share, Copy Code, Enter, Play, Leave and Delete showed only a short
// word. Several worlds share those words, so the name says the action and,
// when already known, the player and the realm or its code. The visible
// words stay. This screen has no kick control.

test("join names the player, and the code when one is already typed", () => {
  assert.equal(partyButtonLabel("joinWorld", { player: "Aldric" }), "Join a world as Aldric");
  assert.equal(partyButtonLabel("joinWorld", { player: "  Mara  ", realm: "Hearthfen", code: "K7X4P2" }), "Join a world as Mara");
  assert.equal(partyButtonLabel("join", { player: "Aldric", code: "K7X4P2" }), "Join K7X4P2 as Aldric");
  assert.equal(partyButtonLabel("join", { player: "Aldric", code: "  k7  " }), "Join k7 as Aldric");
  assert.equal(partyButtonLabel("join", { code: "K7X4P2" }), "Join K7X4P2");
  assert.equal(partyButtonLabel("join", { player: "Aldric" }), "Join as Aldric");
  assert.equal(partyButtonLabel("join"), "Join");
  assert.equal(partyButtonLabel("join", { player: "   ", code: "" }), "Join");
  assert.equal(partyButtonLabel("join", { player: null, code: null }), "Join");
});

test("share names the realm, its code and the player when those are known", () => {
  assert.equal(
    partyButtonLabel("invite", { player: "Aldric", realm: "Hearthfen", code: "K7X4P2" }),
    "Share Hearthfen, code K7X4P2, as Aldric",
  );
  assert.equal(partyButtonLabel("invite", { realm: "Mara's Realm", code: "NORTH1" }), "Share Mara's Realm, code NORTH1");
  assert.equal(partyButtonLabel("invite", { player: "Aldric", realm: "Hearthfen" }), "Share Hearthfen as Aldric");
  assert.equal(partyButtonLabel("invite", { player: "Aldric", code: "K7X4P2" }), "Share code K7X4P2 as Aldric");
  assert.equal(partyButtonLabel("invite", { player: "Aldric" }), "Share as Aldric");
  assert.equal(partyButtonLabel("invite", { realm: "  ", code: "  " }), "Share");
  assert.equal(partyButtonLabel("invite", { realm: "North, Watch", code: "K7X4P2", player: "Aldric" }), "Share North, Watch, code K7X4P2, as Aldric");
});

test("copy and enter name the world that was just made", () => {
  assert.equal(
    partyButtonLabel("copy", { player: "Aldric", realm: "Hearthfen", code: "K7X4P2" }),
    "Copy code K7X4P2 for Hearthfen as Aldric",
  );
  assert.equal(
    partyButtonLabel("copied", { player: "Aldric", realm: "Hearthfen", code: "K7X4P2" }),
    "Copied code K7X4P2 for Hearthfen as Aldric",
  );
  assert.equal(partyButtonLabel("copy", { code: "K7X4P2" }), "Copy code K7X4P2");
  assert.equal(partyButtonLabel("copied", { realm: "Hearthfen" }), "Copied code for Hearthfen");
  assert.equal(partyButtonLabel("copy"), "Copy code");
  assert.equal(partyButtonLabel("copied", { player: "Aldric" }), "Copied code as Aldric");
  assert.notEqual(
    partyButtonLabel("copy", { realm: "Hearthfen", code: "K7X4P2" }),
    partyButtonLabel("copied", { realm: "Hearthfen", code: "K7X4P2" }),
  );
  assert.equal(partyButtonLabel("enter", { player: "Aldric", realm: "Hearthfen", code: "K7X4P2" }), "Enter Hearthfen as Aldric");
  assert.equal(partyButtonLabel("enter", { realm: "Mara's Realm" }), "Enter Mara's Realm");
  assert.equal(partyButtonLabel("enter", { player: "Aldric" }), "Enter world as Aldric");
  assert.equal(partyButtonLabel("enter"), "Enter world");
});

test("play, leave and delete name the realm and the player, and the confirm step stays distinct", () => {
  assert.equal(partyButtonLabel("play", { player: "Aldric", realm: "Hearthfen" }), "Play Hearthfen as Aldric");
  assert.equal(partyButtonLabel("play", { realm: "North Watch" }), "Play North Watch");
  assert.equal(partyButtonLabel("play", { player: "Aldric" }), "Play as Aldric");
  assert.equal(partyButtonLabel("play"), "Play");
  assert.equal(partyButtonLabel("leave", { player: "Aldric", realm: "Hearthfen" }), "Leave Hearthfen as Aldric");
  assert.equal(partyButtonLabel("reallyLeave", { player: "Aldric", realm: "Hearthfen" }), "Really leave Hearthfen as Aldric");
  assert.equal(partyButtonLabel("delete", { player: "Mara", realm: "Mara's Realm" }), "Delete Mara's Realm as Mara");
  assert.equal(partyButtonLabel("reallyDelete", { player: "Mara", realm: "Mara's Realm" }), "Really delete Mara's Realm as Mara");
  assert.equal(partyButtonLabel("leave", { realm: "Delete me", player: "Join" }), "Leave Delete me as Join");
  assert.equal(partyButtonLabel("delete", { realm: "Leave", player: "Aldric" }), "Delete Leave as Aldric");
  assert.equal(partyButtonLabel("play", { realm: "A: B", player: "  " }), "Play A: B");
  assert.equal(partyButtonLabel("leave", { realm: "North, Watch", player: "Aldric" }), "Leave North, Watch, as Aldric");
  assert.notEqual(
    partyButtonLabel("reallyLeave", { realm: "Hearthfen", player: "Aldric" }),
    partyButtonLabel("leave", { realm: "Hearthfen", player: "Aldric" }),
  );
  assert.notEqual(
    partyButtonLabel("reallyDelete", { realm: "Hearthfen", player: "Aldric" }),
    partyButtonLabel("delete", { realm: "Hearthfen", player: "Aldric" }),
  );
  assert.notEqual(
    partyButtonLabel("leave", { realm: "Hearthfen", player: "Aldric" }),
    partyButtonLabel("leave", { realm: "Hearthfen", player: "Mara" }),
  );
});

test("co-op buttons share one helper string for the tooltip and the accessible name", () => {
  const src = readFileSync(new URL("./Online.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { partyButtonLabel } from "./partyButtonLabel";'), "co-op buttons do not use the label helper");
  assert.ok(src.includes('const joinWorldLabel = partyButtonLabel("joinWorld", { player: char?.name });'), "Join World does not name the player");
  assert.ok(src.includes('const joinLabel = partyButtonLabel("join", { player: char?.name, code });'), "Join does not name the player and code");
  assert.ok(
    src.includes("const inviteWho = { player: char?.name, realm: made?.name, code: made?.code };"),
    "invite buttons do not share the known player, realm and code",
  );
  assert.ok(src.includes('const inviteLabel = partyButtonLabel("invite", inviteWho);'), "Share does not name the realm");
  assert.ok(src.includes('const copyLabel = partyButtonLabel(copied ? "copied" : "copy", inviteWho);'), "Copy Code does not name the world");
  assert.ok(src.includes('const enterLabel = partyButtonLabel("enter", inviteWho);'), "Enter World does not name the realm");
  assert.ok(src.includes('const playLabel = partyButtonLabel("play", { player: char.name, realm: w.name });'), "Play does not name the world");
  assert.ok(
    src.includes('const dropLabel = partyButtonLabel(confirmDel === w.id ? (w.mine ? "reallyDelete" : "reallyLeave") : (w.mine ? "delete" : "leave"), { player: char.name, realm: w.name });'),
    "Leave and Delete do not name the world",
  );
  assert.equal(src.split("partyButtonLabel(").length - 1, 7, "a co-op button builds its name somewhere else");
  assert.ok(
    src.includes('<button className="vm-mbtn" onClick={() => { setErr(""); setPhase("join"); }} title={joinWorldLabel} aria-label={joinWorldLabel}>'),
    "Join World lost its handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn primary" disabled={code.length !== 6} onClick={() => enter("Looking for that world…", () => realm!.join(code, char.id), "join")} title={joinLabel} aria-label={joinLabel}>'),
    "Join lost its handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn" onClick={async () => setCopied(await copyText(made.code))} title={copyLabel} aria-label={copyLabel}>'),
    "Copy Code lost its handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('onClick={() => navigator.share({ title: "VEYRMARCH", text: `Join my VEYRMARCH world. Code: ${made.code}`, url: link }).catch(() => {})} title={inviteLabel} aria-label={inviteLabel}>'),
    "Share lost its handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn primary" onClick={() => enter(`Entering ${made.name}…`, () => realm!.enter(made.id, char.id), "code")} title={enterLabel} aria-label={enterLabel}>'),
    "Enter World lost its handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small primary" onClick={() => enter(`Entering ${w.name}…`, () => realm!.enter(w.id, char.id), "worlds")} title={playLabel} aria-label={playLabel}>'),
    "Play lost its enter handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small danger" onClick={() => dropWorld(w)} title={dropLabel} aria-label={dropLabel}>'),
    "confirm lost its drop handler, or its title and aria-label can drift",
  );
  assert.ok(
    src.includes('<button className="vm-mbtn small" onClick={(e) => { e.currentTarget.blur(); setConfirmDel(w.id); }} title={dropLabel} aria-label={dropLabel}>'),
    "Leave or Delete lost its confirm arm, or its title and aria-label can drift",
  );
  assert.ok(src.includes("{copied ? \"Copied\" : \"Copy Code\"}"), "copy visible text changed");
  assert.ok(src.includes("{w.mine ? \"Really delete\" : \"Really leave\"}"), "confirm visible text changed");
  assert.ok(src.includes("{w.mine ? \"Delete\" : \"Leave\"}"), "delete and leave visible text changed");
  assert.equal(src.split("\n              Join World\n").length - 1, 1, "Join World visible text changed");
  assert.equal(src.split("\n            Join\n").length - 1, 1, "Join visible text changed");
  assert.equal(src.split("\n              Share\n").length - 1, 1, "Share visible text changed");
  assert.equal(src.split("\n            Enter World\n").length - 1, 1, "Enter World visible text changed");
  assert.equal(src.split("\n                    Play\n").length - 1, 2, "a Play label changed");
  assert.equal(src.includes('aria-label={(w.mine ? "Delete " : "Leave ") + w.name}'), false, "leave still builds its name inline");
  assert.equal(src.includes(">Join</button>"), false, "Join is still unnamed");
  assert.equal(src.includes(">Join World</button>"), false, "Join World is still unnamed");
  assert.equal(src.includes(">Share</button>"), false, "Share is still unnamed");
  assert.equal(src.includes(">Enter World</button>"), false, "Enter World is still unnamed");
  assert.equal(src.split("realm!.join(code, char.id)").length - 1, 2, "Join no longer joins that code");
  assert.equal(src.split("realm!.enter(w.id, char.id)").length - 1, 1, "Play no longer enters that world");
  assert.equal(src.split("realm!.enter(made.id, char.id)").length - 1, 1, "Enter World no longer enters the new world");
  assert.equal(src.split("onClick={() => dropWorld(w)}").length - 1, 1, "confirm no longer drops that world");
  assert.equal(src.split("setConfirmDel(w.id)").length - 1, 1, "Leave or Delete no longer asks first");
  assert.equal(src.split("copyText(made.code)").length - 1, 1, "Copy Code no longer copies that code");
  assert.equal(src.split("navigator.share(").length - 1, 1, "Share no longer opens the share sheet");
  assert.equal(/kick/i.test(src), false, "a kick control was added");
  assert.ok(src.includes('aria-label={"Delete " + c.name}'), "character delete name changed");
  assert.ok(src.includes("const presence = solo ? null : onlineStatusLabel(w.online);"), "world presence line changed");
});
