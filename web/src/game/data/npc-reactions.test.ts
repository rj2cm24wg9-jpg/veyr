import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BOSS_NEWS, BOSS_ORDER, TROPHY_REMARKS, latestBossNews, type BossFlag } from "./npc-reactions.ts";
import { BOSSES } from "./bosses.ts";
import { ITEMS } from "./items.ts";
import { readFileSync } from "node:fs";
import { firstTime, newTalkMemory, speakerPick } from "../play/npc-dialogue.ts";

const beaten = (...f: BossFlag[]) => (flag: BossFlag) => f.includes(flag);

describe("NPC-03 boss news and trophy remarks", () => {
  it("every boss flag in the order is a real boss flag", () => {
    const flags = new Set(Object.values(BOSSES).map((b) => b.flag));
    for (const f of BOSS_ORDER) assert.ok(flags.has(f), f);
  });

  it("every Hearthfen villager with news is a real NPC, with a line after each boss", () => {
    // read from the source: npcs.ts pulls in three.js, which this test does not need
    const ids = new Set([...readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").matchAll(/id: "([a-z0-9_]+)", name:/g)].map((m) => m[1]));
    for (const [id, table] of Object.entries(BOSS_NEWS)) {
      if (id !== "villager") assert.ok(ids.has(id), id);
      for (const f of BOSS_ORDER) assert.ok(table[f]?.length, `${id} after ${f}`);
    }
  });

  it("talks about the latest boss down, and nothing before the first", () => {
    assert.equal(latestBossNews("mara", beaten()), null);
    assert.equal(latestBossNews("mara", beaten("cookie"))?.flag, "cookie");
    assert.equal(latestBossNews("mara", beaten("cookie", "boe"))?.flag, "boe");
    assert.equal(latestBossNews("mara", beaten("cookie", "boe", "finlay", "grave_king"))?.flag, "grave_king");
    assert.equal(latestBossNews("v2", beaten("cookie"))?.line, BOSS_NEWS.villager.cookie);
    assert.equal(latestBossNews("tanic", beaten("cookie")), null);
    assert.equal(latestBossNews("caldus", beaten("grave_king")), null);
  });

  it("only remarks on real weapons, each with something to say", () => {
    const ids = new Set(Object.keys(ITEMS));
    for (const [id, set] of Object.entries(TROPHY_REMARKS)) {
      assert.ok(ids.has(id), id);
      assert.ok(set.length > 0, id);
    }
    // every boss weapon reward is remarked on
    for (const b of Object.values(BOSSES))
      for (const [rid] of b.rewards ?? []) if (rid.startsWith("wpn_")) assert.ok(TROPHY_REMARKS[rid], rid);
  });

  it("says each thing once per speaker, and the same thing each time it is asked", () => {
    const mem = newTalkMemory();
    assert.equal(firstTime(mem, "mara", "boss", "cookie"), true);
    assert.equal(firstTime(mem, "mara", "boss", "cookie"), false);
    assert.equal(firstTime(mem, "penn", "boss", "cookie"), true);
    assert.equal(firstTime(mem, "mara", "trophy", "wpn_smacko"), true);
    assert.equal(firstTime(mem, "mara", "boss", "boe"), true);
    assert.equal(speakerPick("mara", ["a", "b", "c"]), speakerPick("mara", ["a", "b", "c"]));
  });
});
