import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { newTalkMemory, nextLine, remarkKind, villagerTalk, type TalkCtx } from "./npc-dialogue.ts";

const day: TalkCtx = { hour: 12, weather: "clear", hurt: false, roofed: false };

function stream(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

describe("NPC-02 villager dialogue", () => {
  it("says every line once before repeating, and never the same line twice running", () => {
    const lines = ["a", "b", "c", "d"];
    for (let seed = 1; seed <= 40; seed++) {
      const mem = newTalkMemory();
      const rand = stream(seed);
      const said: string[] = [];
      for (let i = 0; i < 40; i++) said.push(nextLine(mem, "mara", lines, rand));
      for (let i = 0; i < 40; i += 4) assert.deepEqual([...said.slice(i, i + 4)].sort(), lines);
      for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1]);
    }
  });

  it("keeps each speaker's place separately", () => {
    const mem = newTalkMemory();
    const rand = stream(7);
    const a = [nextLine(mem, "mara", ["x", "y"], rand), nextLine(mem, "mara", ["x", "y"], rand)];
    const b = [nextLine(mem, "penn", ["x", "y"], rand), nextLine(mem, "penn", ["x", "y"], rand)];
    assert.deepEqual([...a].sort(), ["x", "y"]);
    assert.deepEqual([...b].sort(), ["x", "y"]);
  });

  it("copes with one line, no lines, and lines that change under the speaker", () => {
    const mem = newTalkMemory();
    assert.equal(nextLine(mem, "k", ["only"]), "only");
    assert.equal(nextLine(mem, "k", ["only"]), "only");
    assert.equal(nextLine(mem, "none", []), "");
    nextLine(mem, "caldus", ["before1", "before2", "before3"], stream(3));
    const after = ["after1", "after2"];
    const said = [nextLine(mem, "caldus", after, stream(3)), nextLine(mem, "caldus", after, stream(3))];
    assert.deepEqual([...said].sort(), after);
  });

  it("picks what is worth a remark: wounds, then the sky, then the hour", () => {
    assert.equal(remarkKind(day), null);
    assert.equal(remarkKind({ ...day, weather: "overcast" }), null);
    assert.equal(remarkKind({ ...day, weather: "storm" }), "storm");
    assert.equal(remarkKind({ ...day, weather: "storm", hurt: true }), "hurt");
    assert.equal(remarkKind({ ...day, weather: "rain", hour: 23 }), "rain");
    assert.equal(remarkKind({ ...day, weather: "rain", hour: 23, roofed: true }), "night");
    assert.equal(remarkKind({ ...day, hour: 2 }), "night");
    assert.equal(remarkKind({ ...day, hour: 5.5 }), "dawn");
    assert.equal(remarkKind({ ...day, hour: 20.9 }), null);
  });

  it("remarks once, stays quiet while nothing changes, and remarks again when it comes round again", () => {
    const mem = newTalkMemory();
    const lines = ["a", "b", "c"];
    const rain = { ...day, weather: "rain" as const };
    assert.equal((villagerTalk(mem, "mara", lines, day)).length, 1);
    const first = villagerTalk(mem, "mara", lines, rain);
    assert.equal((first).length, 2);
    assert.ok(lines.includes(first[1]));
    assert.equal((villagerTalk(mem, "mara", lines, rain)).length, 1);
    assert.equal((villagerTalk(mem, "mara", lines, day)).length, 1);
    assert.equal(villagerTalk(mem, "mara", lines, rain)[0], first[0]);
    // another villager has not said it yet
    assert.equal((villagerTalk(mem, "penn", lines, rain)).length, 2);
  });

  it("makes no small talk when told not to, but still does not repeat itself", () => {
    const mem = newTalkMemory();
    const storm = { ...day, weather: "storm" as const };
    const a = villagerTalk(mem, "caldus", ["x", "y"], storm, { remarks: false });
    const b = villagerTalk(mem, "caldus", ["x", "y"], storm, { remarks: false });
    assert.equal((a).length, 1);
    assert.equal((b).length, 1);
    assert.notEqual(a[0], b[0]);
  });
});
