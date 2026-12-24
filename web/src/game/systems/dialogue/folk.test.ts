import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { choose, holds, lint, repliesOf, show, startOf, type Choice, type Cond, type DialogueCtx, type Graph } from "./dialogue.ts";
import { KNOWN, factOf, graphOf, linesOf, meeting, noticing, type Folk } from "./folk.ts";
import { DIALOGUES } from "../../data/dialogues.ts";
import { FOLK } from "../../data/folk/index.ts";
import { askAbout } from "../../data/folk/goat.ts";
import { BOSS_ORDER } from "../../data/npc-reactions.ts";
import { hailsOf } from "../../play/village-hails.ts";
import { SCENES } from "../../../voice/scenes/index.ts";

const NOTHING: DialogueCtx = { flag: () => false, said: () => false, questDone: () => false, questActive: () => false, night: false, count: () => 0, kills: () => 0, level: 1 };
const knowing = (mem: Iterable<string>, o: Partial<DialogueCtx> = {}): DialogueCtx => {
  const m = new Set(mem);
  return { ...NOTHING, said: (x) => m.has(x), ...o };
};
const conds = (c: Cond | undefined): Cond[] => (c ? [c, ...(c.all ?? []).flatMap(conds), ...(c.any ?? []).flatMap(conds)] : []);
const people = Object.values(FOLK);

/** The player in front of somebody, picking replies by their words. */
class Talk {
  readonly mem = new Set<string>();
  readonly notes: string[] = [];
  private g!: Graph;
  private at = "";
  private slept = new Set<string>();
  readonly o: Partial<DialogueCtx>;
  constructor(o: Partial<DialogueCtx> = {}) { this.o = o; }
  get x() { return knowing(this.mem, { ...this.o, flag: (f) => (f.startsWith("after:") ? this.slept.has(f.slice(6)) : !!this.o.flag?.(f)) }); }
  /** a night passes */
  sleep() { this.slept = new Set(this.mem); }
  /** what they say as you walk up, whichever way it falls */
  words(id: string): string[] {
    const n = DIALOGUES[id].nodes[startOf(DIALOGUES[id], this.x)!];
    return [...n.lines, ...(n.pick ?? [])];
  }
  open(id: string): string[] {
    this.g = DIALOGUES[id];
    return this.go(startOf(this.g, this.x)!);
  }
  private go(id: string): string[] {
    this.at = id;
    this.does(this.g.nodes[id].effect);
    return this.replies;
  }
  private does(e: { remember?: string[]; note?: string } | undefined) {
    e?.remember?.forEach((m) => this.mem.add(m));
    if (e?.note) this.notes.push(e.note);
  }
  get replies(): string[] { return show(this.g, this.at, this.x, () => 0)!.choices.map((c) => c.text); }
  /** say this; where nothing is asked back, the talk returns to where it rests */
  say(text: string): string[] {
    const c = show(this.g, this.at, this.x, () => 0)!.choices.find((r) => r.text === text);
    assert.ok(c, `"${text}" is not one of: ${this.replies.join(" | ")}`);
    const r = choose(this.g, this.at, c.i, this.x)!;
    this.does(r.effect);
    if (r.to === null) return [];
    this.go(r.to);
    return this.replies.length ? this.replies : this.go(startOf(this.g, this.x)!);
  }
}

describe("everybody with a file of their own (data/folk)", () => {
  it("has a sound conversation, short enough to read on a phone", () => {
    for (const f of people) {
      const g = DIALOGUES[f.id];
      assert.ok(g, `${f.id} has nothing to talk about`);
      assert.deepEqual(lint(g), [], f.id);
      for (const { where, text } of linesOf(f)) {
        const most = /^(bye|hail)/.test(where) ? 80 : 150;
        assert.ok(text.length <= most, `${f.id}, ${where}: ${text.length} characters: ${text}`);
        assert.equal(text, text.trim());
        assert.doesNotMatch(text, /[[\]*]|  /, `${f.id}, ${where}: how a line is said belongs in tools/voice/delivery`);
      }
      const asked = [...Object.values(f.nodes ?? {}).flatMap((n) => n.choices ?? []), ...(f.topics ?? [])];
      for (const c of asked) assert.ok(c.text.length <= 44, `${f.id}: a reply of ${c.text.length} characters: ${c.text}`);
      for (const e of [...Object.values(f.nodes ?? {}).map((n) => n.effect), ...asked.map((c) => c.effect)]) {
        assert.ok(!e?.give && !e?.take, `${f.id}: talk alone is worth nothing in this village`);
        assert.ok((e?.note?.length ?? 0) <= 80, `${f.id}: ${e?.note}`);
      }
      assert.equal(new Set(f.notices?.map((n) => n.id)).size, f.notices?.length ?? 0, `${f.id}: two notices share a name`);
      for (const boss of Object.keys(f.news ?? {})) assert.ok((BOSS_ORDER as readonly string[]).includes(boss), `${f.id}: ${boss}`);
    }
  });

  it("only waits for memories that something sets", () => {
    const set = new Set(Object.values(DIALOGUES).flatMap((g) => [...Object.values(g.nodes).flatMap((n) => [n.effect, ...(n.choices ?? []).map((c) => c.effect)]), ...(g.topics ?? []).map((c) => c.effect)]).flatMap((e) => e?.remember ?? []));
    for (const f of people) {
      const all = [...(f.start ?? []).map((s) => s.if), ...Object.values(f.nodes ?? {}).flatMap((n) => (n.choices ?? []).map((c) => c.if)), ...(f.topics ?? []).map((c) => c.if), ...(f.notices ?? []).map((n) => n.if)];
      for (const c of all.flatMap(conds)) for (const m of [c.said, c.notSaid, c.flag?.match(/^after:(.+)/)?.[1]]) if (m) assert.ok(set.has(m), `${f.id} waits for "${m}"`);
    }
  });

  it("closes every topic once it has been raised, and never offers more than four replies", () => {
    for (const f of people) {
      const g = DIALOGUES[f.id], topics = g.topics ?? [];
      const names = [...new Set(topics.flatMap((c) => conds(c.if)).flatMap((c) => [c.said, c.notSaid]).filter((m): m is string => !!m))];
      // a topic that is opened by another cannot have been talked over before it
      const needs = (c: Choice) => [c.if?.said, ...(c.if?.all ?? []).map((x) => x.said)].filter((m): m is string => !!m && !m.startsWith("goat"));
      const after = topics.map((c) => ({ sets: g.nodes[c.to!].effect?.remember ?? [], needs: needs(c) }));
      for (const c of topics) assert.ok(!holds(c.if, knowing([...names.filter((m) => m !== "goat_done"), ...(g.nodes[c.to!].effect?.remember ?? [])])) || c.to === "deny", `${f.id}: "${c.text}" is still open after it`);
      for (let bits = 0; bits < 1 << names.length; bits++) {
        const mem = names.filter((_, i) => bits & (1 << i));
        if (after.some((t) => t.sets.some((m) => mem.includes(m)) && t.needs.some((m) => !mem.includes(m)))) continue;
        for (const night of [false, true]) for (const flag of [() => false, () => true]) {
          const x = knowing(mem, { night, flag }), at = startOf(g, x)!;
          const open = repliesOf(g, g.nodes[at]).filter((c) => holds(c.if, x));
          assert.ok(open.length >= 1 && open.length <= 4, `${f.id}.${at} with ${mem.join(", ")}: ${open.map((c) => c.text).join(" | ")}`);
        }
      }
    }
  });
});

describe("Harl's goat", () => {
  const WITNESSES: [who: string, ask: string][] = [
    ["mara", "Have you seen Harl's goat?"], ["penn", "Harl's lost his goat."], ["bramble", "Harl's lost his goat, Captain."], ["sera", "Harl's goat. Did you track her?"],
    ["corrin", "Harl's lost his goat."], ["v2", "Harl's lost his goat."], ["tanic", "Did Harl's goat come past here?"], ["child1", "Harl's lost his goat."], ["child2", "Harl's lost his goat."],
  ];
  const begun = (o?: Partial<DialogueCtx>) => {
    const t = new Talk(o);
    assert.ok(!t.open("mara").includes(WITNESSES[0][1]), "nobody asks after a goat they have not heard of");
    t.open("v1");
    t.say("I'll keep an eye out for her.");
    assert.ok(t.mem.has("goat_on"));
    return t;
  };

  for (const [who, ask] of WITNESSES) it(`can be followed to Mabry's door by way of ${who}`, () => {
    const t = begun();
    assert.ok(!t.open("v1").includes("I've found Agnes."));
    // Mabry has never seen a goat in their life, until somebody has told you
    t.open("v3");
    assert.deepEqual(t.say("Harl's lost his goat."), ["Your door just bleated.", "If you hear anything, then."]);
    assert.ok(t.open(who).includes(ask));
    t.say(ask);
    assert.ok(!t.open(who).includes(ask), "asked once");
    t.open("v3");
    t.say("Harl's lost his goat.");
    t.say("Everybody knows, Mabry.");
    assert.ok(t.mem.has("goat_found"));
    assert.ok(!t.open("v3").includes("Harl's lost his goat."));
    assert.ok(t.open("v1").includes("I've found Agnes."));
  });

  const ENDS: [mem: string, says: string[]][] = [
    ["goat_truth", ["She's moved in with Mabry.", "She took her rope."]],
    ["goat_lie", ["She's joined the watch at Harrenvale.", "They sent for her specially.", "She has a hat."]],
    ["goat_lie", ["She's joined the watch at Harrenvale.", "They sent for her specially.", "She ate the hat."]],
    ["goat_share", ["Go to Mabry's for your supper.", "You're being asked now.", "You'll be a match."]],
    ["goat_share", ["Go to Mabry's for your supper.", "You're being asked now.", "Just leave gaps, Harl."]],
  ];
  for (const gate of [false, true]) for (const [end, says] of ENDS) it(`can end with "${says[0]}" ${says.at(-1)}${gate ? ", the road open" : ""}`, () => {
    const t = begun({ flag: (f) => gate && f === "gate" });
    for (const m of ["goat_mara", "goat_found"]) t.mem.add(m);
    t.open("v1");
    t.say("I've found Agnes.");
    for (const s of says) t.say(s);
    assert.deepEqual(["goat_truth", "goat_lie", "goat_share"].filter((m) => t.mem.has(m)), [end]);
    assert.ok(t.mem.has("goat_done"));
    assert.equal(t.notes.length, 2, "one note when it begins, one when it is settled");
    // it is over for everybody, and everybody has heard
    for (const [who, ask] of WITNESSES) assert.ok(!t.open(who).includes(ask), who);
    assert.ok(!t.open("v1").includes("I've found Agnes."));
    // but nobody lives with it before they have slept on it: not a word of what comes of it is out until the morning
    const others = ["tanic", "mara", "penn", "bramble", "sera", "corrin", "v2", "child1", "child2"];
    const played = () => SCENES.filter((s) => holds(s.when, t.x) && /goat_(truth|lie|share)/.test(JSON.stringify(s.when))).length;
    const today = [t.words("v1"), t.words("v3")];
    for (const who of others) assert.equal(noticing(FOLK[who], t.x), null, `${who} already knows how it turned out`);
    assert.equal(played(), 0);
    t.sleep();
    for (const [i, who] of ["v1", "v3"].entries()) assert.ok(!t.words(who).some((l) => today[i].includes(l)), `${who} has not slept on it`);
    for (const who of others) assert.equal(noticing(FOLK[who], t.x)?.mem, `saw_${who}_${end}`, `${who} has nothing to say about it`);
    assert.ok(played() >= 1);
  });

  it("is told by both children, whichever is asked first", () => {
    for (const [first, second] of [["child1", "child2"], ["child2", "child1"]]) {
      const t = begun();
      t.open(first);
      t.say("Harl's lost his goat.");
      assert.ok(t.open(second).includes("Harl's lost his goat."));
    }
  });

  it("can wait: Harl is not told by accident", () => {
    const t = begun();
    for (const m of ["goat_mara", "goat_found"]) t.mem.add(m);
    t.open("v1");
    t.say("I've found Agnes.");
    assert.ok(t.say("Give me a moment, Harl.").includes("I've found Agnes."), "he will wait to hear it");
    assert.ok(!t.mem.has("goat_done"));
    assert.ok(holds(askAbout("penn"), t.x));
  });

  it("leaves the egg, which is worth hearing out", () => {
    const t = begun();
    t.open("v1");
    t.say("I really do have to go.");
    for (const s of ["What egg?", "Go on.", "Who was the other one for?", "What did you do?"]) t.say(s);
    assert.ok(t.mem.has("harl_egg"));
    t.say("I'm glad you told me.");
    t.say("I really do have to go.");
    assert.ok(t.replies.includes("You did. It was a good egg."));
  });
});

describe("meeting and noticing", () => {
  const f: Folk = { id: "x", first: ["Who are you?"], notices: [{ id: "a", if: { flag: "falls:1" }, line: "You died." }, { id: "b", if: { level: 3 }, line: "You grew." }] };
  it("greets a stranger once, and nobody from before there were greetings", () => {
    assert.deepEqual(meeting(f, NOTHING), { lines: ["Who are you?"], mem: "met_x" });
    assert.equal(meeting(f, knowing(["met_x"])), null);
    assert.equal(meeting(f, knowing([KNOWN])), null);
    assert.equal(meeting({ id: "y" }, NOTHING), null);
    assert.equal(meeting(undefined, NOTHING), null);
  });
  it("remarks on each thing once, in the order they are written", () => {
    const o = { flag: (s: string) => s === "falls:1", level: 5 };
    assert.equal(noticing(f, NOTHING), null);
    assert.deepEqual(noticing(f, knowing([], o)), { lines: ["You died."], mem: "saw_x_a" });
    assert.deepEqual(noticing(f, knowing(["saw_x_a"], o)), { lines: ["You grew."], mem: "saw_x_b" });
    assert.equal(noticing(f, knowing(["saw_x_a", "saw_x_b"], o)), null);
  });
  it("sees what anybody could, and leaves story flags to the story", () => {
    const facts = { falls: 3, away: 0, bare: true, unarmed: false, stone: false, party: true, home: false, after: (m: string) => m === "goat_done" };
    assert.equal(factOf("falls:3", facts), true);
    assert.equal(factOf("falls:4", facts), false);
    assert.equal(factOf("away:7", facts), false);
    assert.equal(factOf("bare", facts), true);
    assert.equal(factOf("home", facts), false);
    assert.equal(factOf("after:goat_done", facts), true);
    assert.equal(factOf("after:goat_on", facts), false);
    assert.equal(factOf("cookie", facts), undefined);
  });
  it("adds to a conversation somebody already has, and never starts a second", () => {
    const had: Graph = { npc: "x", start: [{ to: "hi" }], nodes: { hi: { lines: ["Hello."], hub: true, choices: [{ text: "Bye.", to: null }] } } };
    const topics: Choice[] = [{ text: "What's that?", to: "that", if: { notSaid: "that" } }], nodes = { that: { lines: ["That."], effect: { remember: ["that"] } } };
    const g = graphOf({ id: "x", nodes, topics }, had)!;
    assert.deepEqual(repliesOf(g, g.nodes.hi).map((c) => c.text), ["What's that?", "Bye."]);
    assert.deepEqual(lint(g), []);
    assert.throws(() => graphOf({ id: "x", start: [{ to: "that" }], nodes }, had), /already has a conversation/);
    assert.throws(() => graphOf({ id: "x", nodes: { hi: { lines: ["Hey."] } } }, had), /already in/);
    assert.equal(graphOf({ id: "x", nodes }), null);
  });
  it("mixes a person's own greetings with the plain ones, and leaves the silent silent", () => {
    for (const [hour, time] of [[7, "morning"], [10, "day"], [12.5, "noon"], [19, "evening"]] as const) {
      const said = hailsOf("mara", hour)!;
      assert.equal(said[0], FOLK.mara.hails![time]![0]);
      assert.ok(said.length > FOLK.mara.hails![time]!.length);
      assert.equal(hailsOf("mara", hour), said, "the same list each time: it is asked for as they walk");
    }
    assert.equal(hailsOf("miners_wife", 10), undefined);
  });
});
