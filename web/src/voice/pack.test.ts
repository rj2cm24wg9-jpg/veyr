import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { KINGDOM_NPCS } from "../game/world/zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "../game/world/zones/mire_npcs.ts";
import { WASTE_NPCS } from "../game/world/zones/waste_npcs.ts";
import { lineKey, plain } from "./key.ts";
import { Index, clipFile, record } from "./pack.ts";
import { PACK } from "./pack.gen.ts";

/**
 * VOICE-01: the recordings, the words they are of and the lists that name them, held together. The tools that make them
 * (tools/voice) are plain modules outside this project: loaded by address, so that a build without them still compiles.
 */
const root = new URL("../../../", import.meta.url);
const tool = (name: string) => import(new URL(`tools/voice/${name}`, root).href);
const { PEOPLE, allLines } = await tool("lines.mjs");
const { check } = await tool("delivery.mjs");
const { heardOf, packOf, registerOf, today } = await tool("build.mjs");
const { CAST, MODEL, hashOf, readDelivery, readManifest, spoiled } = await tool("shared.mjs");

type Line = { who: string; key: string; text: string; where: string[]; channel: string; place: string };
type Row = Line & { version: number; seconds: number; files: string[]; bytes: number[]; prompt: string; voice: { id: string }; model: string; settings: object; hash: string };
const lines: Line[] = allLines(), rows: Row[] = readManifest();
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

describe("the recordings", () => {
  it("finds a line by its words, and no two lines share a name", () => {
    assert.ok(lines.length > 2000, `only ${lines.length} lines: the reader has lost most of the game`);
    const named = new Map<string, string>();
    for (const l of lines) {
      const file = clipFile(l.who, l.key, 1), had = named.get(file);
      assert.equal(had ?? plain(l.text), plain(l.text), `${file} is two lines of ${l.who}`);
      assert.ok(!had, `${file} is listed twice`);
      named.set(file, plain(l.text));
      assert.equal(l.key, lineKey(l.who, l.text));
    }
    // all of them through the pack and back, as if all had been recorded
    const packed: Record<string, string> = {};
    for (const l of lines) packed[l.who] = (packed[l.who] ?? "") + record(l.key, 2.5, 3);
    const index = new Index(packed);
    assert.equal(index.size, lines.length);
    for (const l of lines) assert.deepEqual(index.find(l.who, l.text), { who: l.who, key: l.key, seconds: 2.5, file: clipFile(l.who, l.key, 3) });
  });

  it("has both files of everything in the pack, and nothing else on disk", () => {
    const want = Object.entries(PACK).flatMap(([who, s]) => (s.match(/.{10}/g) ?? []).flatMap((r) => ["m4a", "opus"].map((ext) => `${clipFile(who, r.slice(0, 7), parseInt(r[9], 36))}.${ext}`)));
    const dir = new URL("web/public/audio/voice/", root);
    const there = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `/audio/voice/${e.parentPath.replace(/[\\/]$/, "").split(/[\\/]/).pop()}/${e.name}`) : [];
    assert.deepEqual(there.sort(), want.sort());
  });

  it("agrees with the manifest: the pack, the register and what each take was made from", () => {
    assert.equal(read("web/src/voice/pack.gen.ts"), packOf(rows), "run tools/voice/build.mjs");
    assert.equal(read("web/src/voice/recorded.gen.ts"), heardOf(rows), "run tools/voice/build.mjs");
    assert.equal(read("Docs/audio/VOICE_REGISTER.csv"), registerOf(rows), "run tools/voice/build.mjs");
    const index = new Index(PACK);
    assert.equal(index.size, rows.length);
    for (const r of rows) {
      const clip = index.find(r.who, r.text);
      assert.deepEqual(r.files, [`${clip?.file.slice(1)}.opus`, `${clip?.file.slice(1)}.m4a`]);
      assert.ok(Math.abs(clip!.seconds - r.seconds) <= 0.051, `${r.files[0]} is ${r.seconds} s, and ${clip!.seconds} in the pack`);
      assert.equal(r.hash, hashOf({ ...r, voice_id: r.voice.id }), `${r.files[0]}: its words or its direction were changed by hand`);
      assert.deepEqual(spoiled(r), [], "cut short: take it in again with tools/voice/ingest.mjs");
    }
  });

  it("keep what was last said about their voice when somebody is given another", () => {
    const voice = { id: "one", name: "One", source: "the voice library" }, cast = CAST.mara.voice;
    let row = [{ who: "mara", key: "0000000", version: 1, text: "Well?", where: [], voice, model: MODEL, licence: "confirmed", files: ["audio/voice/mara/0000000-1.opus"], flow: "f", made: "2026-12-24" }];
    try {
      for (const now of [{ ...voice, licence: "refused" }, { ...voice, id: "two", licence: "confirmed" }, null]) {
        CAST.mara.voice = now;
        row = today(row);
        assert.match(registerOf(row), /,refused,/, `with ${now?.id ?? "nobody"} cast`);
      }
    } finally {
      CAST.mara.voice = cast;
    }
  });

  it("is only of lines the game still says", () => {
    const said = new Set(lines.map((l) => `${l.who}/${l.key}`));
    assert.deepEqual(rows.filter((r) => !said.has(`${r.who}/${r.key}`)).map((r) => `${r.who}: ${r.text}`), [], "run tools/voice/build.mjs --prune");
  });
});

describe("the people", () => {
  const TEXT = ["name", "role", "place", "accent", "age", "pace", "style", "personality", "backstory", "wants", "fears", "flaw", "humour", "range"];

  it("have a full profile, everybody who speaks", () => {
    // Harrenvale, the Mire and the Wasteland are written and not yet cast. Whoever is given a profile leaves this list by themselves.
    const later = new Set([...KINGDOM_NPCS, ...MIRE_NPCS, ...WASTE_NPCS].map((n) => n.id));
    assert.deepEqual([...new Set(lines.map((l) => l.who))].filter((who) => !CAST[who] && !later.has(who)), [], "nobody has written them in cast.json");
    const speak = new Set(lines.map((l) => l.who));
    for (const [who, p] of Object.entries<Record<string, unknown>>(CAST)) {
      for (const k of TEXT) assert.ok(typeof p[k] === "string" && p[k], `${who} has no ${k}`);
      if (PEOPLE.has(who)) assert.deepEqual({ name: p.name, role: p.role, place: p.place }, PEOPLE.get(who), `${who}: cast.json and the game disagree`);
      assert.ok(p.channel === "voice" || p.channel === "boss", `${who}: channel`);
      for (const l of lines) if (l.who === who) assert.equal(l.channel, p.channel, `${who}: ${l.text}`);
      assert.ok(Array.isArray(p.jokes), `${who}: jokes`);
      for (const other of Object.keys(p.relationships as object)) assert.ok(CAST[other], `${who} knows ${other}, and nobody else does`);
      for (const ipa of Object.values(p.pronunciation as object)) assert.match(ipa, /^[^/\s]+$/, `${who}: how a word sounds, without the slashes`);
      const s = p.settings as Record<string, number>;
      assert.deepEqual(Object.keys(s), ["stability", "similarity"], who);
      for (const v of Object.values(s)) assert.ok(v >= 0 && v <= 1, `${who}: settings go from 0 to 1`);
      assert.match(p.tag as string, /^(\[[a-z][a-z ,'-]*\])?$/i, `${who}: a tag is plain words in square brackets, or nothing`);
      if (p.voice) for (const k of ["id", "name", "source", "licence"]) assert.ok((p.voice as Record<string, string>)[k], `${who}: the voice has no ${k}`);
      // Boe is a dog, and stays one
      assert.equal(speak.has(who), who !== "boe", `${who} ${who === "boe" ? "speaks" : "never says a word"}`);
    }
    assert.equal(CAST.boe.voice, null);
    assert.ok(MODEL);
  });

  it("are directed in the words that are shown", () => {
    assert.deepEqual(check(readDelivery(), lines), []);
    // and the check does see a difference
    const mara = lines.find((l) => l.who === "mara" && plain(l.text).split(" ").length > 3)!.text, wrong = (how: string, text = mara) => check({ mara: { [text]: how } }, lines).length;
    assert.equal(wrong(`[flat] ${mara.toUpperCase()}`), 0);
    assert.equal(wrong(mara.replace(/ /, " really ")), 1);
    assert.equal(wrong(mara.replace(/^\S+ /, "")), 1);
    assert.equal(wrong(`${mara} Aye.`), 1);
    assert.equal(wrong(`[walks to the door 3 times] ${mara}`), 1);
    assert.equal(wrong(`[flat ${mara}`), 1);
    assert.equal(wrong(mara.replace(/^\S+/, "/wɒt/")), 1);
    assert.equal(wrong("Nobody ever wrote this.", "Nobody ever wrote this."), 1);
    assert.equal(check({}, [{ who: "mara", key: "", text: "[flat] Aye." }]).length, 1, "a direction is never shown");
  });
});
