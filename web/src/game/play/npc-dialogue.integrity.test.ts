import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  newTalkMemory,
  remarkKind,
  nextLine,
  ambientRemark,
  villagerTalk,
  firstTime,
  speakerPick,
  type TalkCtx,
  type RemarkKind,
  type TalkMemory,
} from "./npc-dialogue.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A calm daytime context with nothing remarkable. */
const calmDay: TalkCtx = { hour: 12, weather: "clear", hurt: false, roofed: false };

/** A deterministic rand that returns values from a fixed sequence (cycling). */
function seededRand(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i++;
    return v;
  };
}

// ---------------------------------------------------------------------------
// newTalkMemory
// ---------------------------------------------------------------------------

describe("newTalkMemory", () => {
  it("returns an empty Map", () => {
    const mem = newTalkMemory();
    assert.ok(mem instanceof Map);
    assert.equal(mem.size, 0);
  });

  it("returns a fresh instance each call", () => {
    assert.notEqual(newTalkMemory(), newTalkMemory());
  });
});

// ---------------------------------------------------------------------------
// remarkKind
// ---------------------------------------------------------------------------

describe("remarkKind", () => {
  it("returns null on a calm clear day", () => {
    assert.equal(remarkKind(calmDay), null);
  });

  it("returns 'hurt' when the player is hurt, regardless of weather/hour", () => {
    assert.equal(remarkKind({ hour: 12, weather: "storm", hurt: true, roofed: false }), "hurt");
    assert.equal(remarkKind({ hour: 2, weather: "clear", hurt: true, roofed: true }), "hurt");
  });

  it("returns weather remarks when not roofed and not hurt", () => {
    assert.equal(remarkKind({ hour: 12, weather: "storm", hurt: false, roofed: false }), "storm");
    assert.equal(remarkKind({ hour: 12, weather: "rain", hurt: false, roofed: false }), "rain");
    assert.equal(remarkKind({ hour: 12, weather: "snow", hurt: false, roofed: false }), "snow");
    assert.equal(remarkKind({ hour: 12, weather: "fog", hurt: false, roofed: false }), "fog");
  });

  it("suppresses weather remarks when roofed", () => {
    assert.equal(remarkKind({ hour: 12, weather: "storm", hurt: false, roofed: true }), null);
    assert.equal(remarkKind({ hour: 12, weather: "rain", hurt: false, roofed: true }), null);
    assert.equal(remarkKind({ hour: 12, weather: "snow", hurt: false, roofed: true }), null);
    assert.equal(remarkKind({ hour: 12, weather: "fog", hurt: false, roofed: true }), null);
  });

  it("returns 'night' for late hours (>=21)", () => {
    assert.equal(remarkKind({ hour: 21, weather: "clear", hurt: false, roofed: false }), "night");
    assert.equal(remarkKind({ hour: 23, weather: "clear", hurt: false, roofed: false }), "night");
  });

  it("returns 'night' for very early hours (<4.5)", () => {
    assert.equal(remarkKind({ hour: 0, weather: "clear", hurt: false, roofed: false }), "night");
    assert.equal(remarkKind({ hour: 4, weather: "clear", hurt: false, roofed: false }), "night");
    assert.equal(remarkKind({ hour: 4.49, weather: "clear", hurt: false, roofed: false }), "night");
  });

  it("returns 'dawn' for hours 4.5 to <6.5", () => {
    assert.equal(remarkKind({ hour: 4.5, weather: "clear", hurt: false, roofed: false }), "dawn");
    assert.equal(remarkKind({ hour: 5, weather: "clear", hurt: false, roofed: false }), "dawn");
    assert.equal(remarkKind({ hour: 6.49, weather: "clear", hurt: false, roofed: false }), "dawn");
  });

  it("returns null at hour 6.5 (no longer dawn)", () => {
    assert.equal(remarkKind({ hour: 6.5, weather: "clear", hurt: false, roofed: false }), null);
  });

  it("hurt takes priority over weather and hour", () => {
    assert.equal(remarkKind({ hour: 2, weather: "storm", hurt: true, roofed: false }), "hurt");
  });

  it("weather takes priority over hour", () => {
    assert.equal(remarkKind({ hour: 23, weather: "rain", hurt: false, roofed: false }), "rain");
  });

  it("night/dawn still fire when roofed (only weather is suppressed)", () => {
    assert.equal(remarkKind({ hour: 23, weather: "clear", hurt: false, roofed: true }), "night");
    assert.equal(remarkKind({ hour: 5, weather: "clear", hurt: false, roofed: true }), "dawn");
  });
});

// ---------------------------------------------------------------------------
// nextLine
// ---------------------------------------------------------------------------

describe("nextLine", () => {
  it("returns empty string for empty lines array", () => {
    const mem = newTalkMemory();
    assert.equal(nextLine(mem, "npc", [], () => 0), "");
  });

  it("returns the only line when there is exactly one", () => {
    const mem = newTalkMemory();
    assert.equal(nextLine(mem, "npc", ["hello"], () => 0), "hello");
    assert.equal(nextLine(mem, "npc", ["hello"], () => 0), "hello");
  });

  it("cycles through all lines before repeating any", () => {
    const lines = ["a", "b", "c"];
    const mem = newTalkMemory();
    const rand = seededRand([0]); // always pick index 0 in shuffle → reversed deck
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) seen.push(nextLine(mem, "npc", lines, rand));
    // All three lines must appear exactly once
    assert.deepEqual([...seen].sort(), ["a", "b", "c"]);
  });

  it("never says the same line twice in a row across deck boundaries", () => {
    const lines = ["a", "b"];
    const mem = newTalkMemory();
    const rand = seededRand([0]);
    let prev = "";
    for (let i = 0; i < 20; i++) {
      const line = nextLine(mem, "npc", lines, rand);
      if (prev) assert.notEqual(line, prev, `repeated "${line}" at step ${i}`);
      prev = line;
    }
  });

  it("keeps separate memory per speaker key", () => {
    const mem = newTalkMemory();
    const rand = seededRand([0.5]);
    const a1 = nextLine(mem, "alice", ["x", "y"], rand);
    const b1 = nextLine(mem, "bob", ["x", "y"], rand);
    // Both speakers start fresh; they may or may not match but memory is independent
    assert.ok(["x", "y"].includes(a1));
    assert.ok(["x", "y"].includes(b1));
  });

  it("resets deck when lines change (e.g. new content after a boss falls)", () => {
    const mem = newTalkMemory();
    const rand = seededRand([0]);
    nextLine(mem, "npc", ["a", "b"], rand);
    // Now the lines change entirely
    const line = nextLine(mem, "npc", ["c", "d"], rand);
    assert.ok(["c", "d"].includes(line));
  });
});

// ---------------------------------------------------------------------------
// ambientRemark
// ---------------------------------------------------------------------------

describe("ambientRemark", () => {
  it("returns a string the first time a remark kind appears", () => {
    const mem = newTalkMemory();
    const result = ambientRemark(mem, "npc", { hour: 23, weather: "clear", hurt: false, roofed: false });
    assert.equal(typeof result, "string");
    assert.ok(result!.length > 0);
  });

  it("returns null when the same remark kind is still active", () => {
    const mem = newTalkMemory();
    ambientRemark(mem, "npc", { hour: 23, weather: "clear", hurt: false, roofed: false });
    const second = ambientRemark(mem, "npc", { hour: 23, weather: "clear", hurt: false, roofed: false });
    assert.equal(second, null);
  });

  it("returns null on a calm day (no remark kind)", () => {
    const mem = newTalkMemory();
    assert.equal(ambientRemark(mem, "npc", calmDay), null);
  });

  it("returns a new remark when the kind changes", () => {
    const mem = newTalkMemory();
    const r1 = ambientRemark(mem, "npc", { hour: 23, weather: "clear", hurt: false, roofed: false });
    assert.ok(r1); // night remark
    // Switch to calm day → stores null kind
    ambientRemark(mem, "npc", calmDay);
    // Back to night → new remark
    const r2 = ambientRemark(mem, "npc", { hour: 23, weather: "clear", hurt: false, roofed: false });
    assert.ok(r2);
  });

  it("returns the same remark text for the same speaker and kind (hash-based)", () => {
    const mem1 = newTalkMemory();
    const mem2 = newTalkMemory();
    const ctx: TalkCtx = { hour: 23, weather: "clear", hurt: false, roofed: false };
    const r1 = ambientRemark(mem1, "villager_42", ctx);
    const r2 = ambientRemark(mem2, "villager_42", ctx);
    assert.equal(r1, r2);
  });

  it("different speakers may get different remarks for the same kind", () => {
    // Not guaranteed to differ, but we can at least verify both are valid night remarks
    const ctx: TalkCtx = { hour: 23, weather: "clear", hurt: false, roofed: false };
    const nightRemarks = [
      "Out late, aren't you. Little good walks at this hour.",
      "It's dark. Whatever it is can keep till morning.",
      "You should be under a roof by now.",
    ];
    const mem = newTalkMemory();
    const r1 = ambientRemark(mem, "alice", ctx);
    const r2 = ambientRemark(mem, "bob", ctx);
    assert.ok(nightRemarks.includes(r1!));
    assert.ok(nightRemarks.includes(r2!));
  });

  it("hurt remarks come from the hurt set", () => {
    const mem = newTalkMemory();
    const ctx: TalkCtx = { hour: 12, weather: "clear", hurt: true, roofed: false };
    const r = ambientRemark(mem, "npc", ctx);
    const hurtRemarks = [
      "You're bleeding. Sit a while before you go back out.",
      "That wants binding. Don't walk it off, it won't walk off.",
      "You look half finished. Eat something and rest.",
    ];
    assert.ok(hurtRemarks.includes(r!));
  });
});

// ---------------------------------------------------------------------------
// villagerTalk
// ---------------------------------------------------------------------------

describe("villagerTalk", () => {
  it("returns just a line on a calm day", () => {
    const mem = newTalkMemory();
    const result = villagerTalk(mem, "npc", ["Hello there."], calmDay, { rand: () => 0 });
    assert.deepEqual(result, ["Hello there."]);
  });

  it("returns remark + line when there is something to remark on", () => {
    const mem = newTalkMemory();
    const ctx: TalkCtx = { hour: 23, weather: "clear", hurt: false, roofed: false };
    const result = villagerTalk(mem, "npc", ["Hello there."], ctx, { rand: () => 0 });
    assert.equal(result.length, 2);
    // First element is the ambient remark, second is the line
    assert.equal(result[1], "Hello there.");
  });

  it("does not repeat the remark on the second call with same context", () => {
    const mem = newTalkMemory();
    const ctx: TalkCtx = { hour: 23, weather: "clear", hurt: false, roofed: false };
    villagerTalk(mem, "npc", ["a", "b"], ctx, { rand: () => 0 });
    const second = villagerTalk(mem, "npc", ["a", "b"], ctx, { rand: () => 0 });
    // Only the line, no remark
    assert.equal(second.length, 1);
  });

  it("suppresses remarks when remarks: false", () => {
    const mem = newTalkMemory();
    const ctx: TalkCtx = { hour: 23, weather: "clear", hurt: false, roofed: false };
    const result = villagerTalk(mem, "npc", ["Hello."], ctx, { remarks: false, rand: () => 0 });
    assert.deepEqual(result, ["Hello."]);
  });

  it("returns empty array when no lines and no remark", () => {
    const mem = newTalkMemory();
    const result = villagerTalk(mem, "npc", [], calmDay, { rand: () => 0 });
    assert.deepEqual(result, []);
  });

  it("returns only a remark when lines are empty but there is something to remark on", () => {
    const mem = newTalkMemory();
    const ctx: TalkCtx = { hour: 23, weather: "clear", hurt: false, roofed: false };
    const result = villagerTalk(mem, "npc", [], ctx, { rand: () => 0 });
    assert.equal(result.length, 1);
    assert.ok(result[0].length > 0);
  });
});

// ---------------------------------------------------------------------------
// firstTime
// ---------------------------------------------------------------------------

describe("firstTime", () => {
  it("returns true the first time a thing is mentioned", () => {
    const mem = newTalkMemory();
    assert.equal(firstTime(mem, "npc", "weapon", "sword"), true);
  });

  it("returns false the second time the same thing is mentioned", () => {
    const mem = newTalkMemory();
    firstTime(mem, "npc", "weapon", "sword");
    assert.equal(firstTime(mem, "npc", "weapon", "sword"), false);
  });

  it("returns true again when the thing changes under the same topic", () => {
    const mem = newTalkMemory();
    firstTime(mem, "npc", "weapon", "sword");
    assert.equal(firstTime(mem, "npc", "weapon", "axe"), true);
  });

  it("returns false again after the new thing is repeated", () => {
    const mem = newTalkMemory();
    firstTime(mem, "npc", "weapon", "sword");
    firstTime(mem, "npc", "weapon", "axe");
    assert.equal(firstTime(mem, "npc", "weapon", "axe"), false);
  });

  it("tracks topics independently per speaker", () => {
    const mem = newTalkMemory();
    assert.equal(firstTime(mem, "alice", "boss", "dragon"), true);
    assert.equal(firstTime(mem, "bob", "boss", "dragon"), true);
    assert.equal(firstTime(mem, "alice", "boss", "dragon"), false);
  });

  it("tracks speakers independently per topic", () => {
    const mem = newTalkMemory();
    assert.equal(firstTime(mem, "npc", "boss", "dragon"), true);
    assert.equal(firstTime(mem, "npc", "weapon", "dragon"), true);
  });
});

// ---------------------------------------------------------------------------
// speakerPick
// ---------------------------------------------------------------------------

describe("speakerPick", () => {
  it("returns an element from the set", () => {
    const set = ["alpha", "beta", "gamma"];
    const result = speakerPick("npc", set);
    assert.ok(set.includes(result));
  });

  it("is deterministic for the same key", () => {
    const set = ["a", "b", "c", "d"];
    assert.equal(speakerPick("npc", set), speakerPick("npc", set));
  });

  it("returns the only element of a single-element set", () => {
    assert.equal(speakerPick("anyone", ["only"]), "only");
  });

  it("is stable across different set sizes (hash mod)", () => {
    // Pin: same key always hashes the same
    const r1 = speakerPick("villager_7", ["x", "y"]);
    const r2 = speakerPick("villager_7", ["x", "y"]);
    assert.equal(r1, r2);
  });
});

// ---------------------------------------------------------------------------
// Integration: full conversation flow
// ---------------------------------------------------------------------------

describe("integration: multi-turn conversation", () => {
  it("a villager works through all lines, remarks once per kind change, across many turns", () => {
    const mem = newTalkMemory();
    const lines = ["Line A.", "Line B.", "Line C."];
    const rand = seededRand([0.1, 0.3, 0.7, 0.2, 0.9, 0.4]);

    // Turn 1: calm day
    const t1 = villagerTalk(mem, "v", lines, calmDay, { rand });
    assert.equal(t1.length, 1); // just a line

    // Turn 2: storm rolls in
    const stormCtx: TalkCtx = { hour: 12, weather: "storm", hurt: false, roofed: false };
    const t2 = villagerTalk(mem, "v", lines, stormCtx, { rand });
    assert.equal(t2.length, 2); // remark + line

    // Turn 3: storm continues — no new remark
    const t3 = villagerTalk(mem, "v", lines, stormCtx, { rand });
    assert.equal(t3.length, 1); // just a line

    // After 3 turns we should have seen all 3 lines
    const allLines = [t1[0], t2[1], t3[0]];
    assert.deepEqual([...allLines].sort(), [...lines].sort());

    // Turn 4-6: next cycle, still all lines appear
    const next3: string[] = [];
    for (let i = 0; i < 3; i++) {
      const t = villagerTalk(mem, "v", lines, stormCtx, { rand });
      next3.push(t[t.length - 1]); // the line is always last
    }
    assert.deepEqual([...next3].sort(), [...lines].sort());
  });
});
