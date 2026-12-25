import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { bossLines, cast, clipKey, crowdCast, roadCast, spoken, voiceOf, voices } from "./cast.ts";
import { manifest } from "./manifest.ts";
import { carries, clipOf, NpcVoice, volume, type Out } from "./player.ts";
import { DIALOGUES } from "../../../game/data/dialogues.ts";
import { ENCOUNTERS } from "../../../game/data/encounters.ts";
import { QUESTS } from "../../../game/data/quests.ts";
import { HEARTHFEN_LIFE } from "../../../game/play/village-life.ts";
import { CORRIN_SAYS } from "../../../game/play/small-talk.ts";
import { KINGDOM_NPCS } from "../../../game/world/zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "../../../game/world/zones/mire_npcs.ts";
import { WASTE_NPCS } from "../../../game/world/zones/waste_npcs.ts";

const read = (path: string) => readFileSync(new URL("../../../../" + path, import.meta.url), "utf8");
const files = new URL("../../../../public/audio/voice/", import.meta.url);

test("everyone who speaks has a voice", () => {
  const village = [...read("src/game/play/npcs.ts").matchAll(/^\s+id: "([a-z0-9_]+)"/gm)].map((m) => m[1]);
  assert.ok(village.length >= 10, "found the village");
  for (const id of [...village, ...[...KINGDOM_NPCS, ...MIRE_NPCS, ...WASTE_NPCS].map((n) => n.id), ...Object.keys(DIALOGUES), ...QUESTS.map((q) => q.giver)])
    assert.ok(voiceOf(id), id + " has no voice");
  for (const job of HEARTHFEN_LIFE) assert.ok(voiceOf("crowd:" + job.id), job.id + " has no voice");
  // two of the things met on the road are a letter and an empty cart
  assert.deepEqual(ENCOUNTERS.filter((e) => !voiceOf(e.id)).map((e) => e.id), ["e_cart", "e_messenger"]);
  for (const v of [...Object.values(cast), ...Object.values(crowdCast), ...Object.values(roadCast), ...Object.values(bossLines)]) assert.ok(voices[v]);
  for (const odd of ["constructor", "crowd:toString", "", "boe"]) assert.equal(voiceOf(odd), null);
});

test("every line in the plan has both recordings, and there is no recording of anything else", () => {
  const keys = new Set(manifest.map((r) => r.key));
  assert.ok(manifest.length > 3900 && keys.size > 2300, `${manifest.length} lines, ${keys.size} recordings`);
  assert.equal(new Set(manifest.map((r) => r.voice + "|" + r.line)).size, keys.size, "two recordings would share a name");
  const want = [...keys].flatMap((k) => [k + ".m4a", k + ".opus"]).sort();
  assert.deepEqual(readdirSync(files).sort(), want);
  for (const f of want) assert.ok(statSync(new URL(f, files)).size > 500, f + " is empty");
});

test("the receipts account for every recording and hold no links", () => {
  const text = read("../Docs/audio/npc-voice-receipts.json");
  assert.doesNotMatch(text, /https?:/);
  const takes = JSON.parse(text) as { id: string; voice_id: string; clips: string[] }[];
  assert.equal(new Set(takes.map((t) => t.id)).size, takes.length);
  assert.deepEqual([...new Set(takes.flatMap((t) => t.clips))].sort(), [...new Set(manifest.map((r) => r.key))].sort());
  const by = new Map(manifest.map((r) => [r.key, voices[r.voice]]));
  for (const t of takes) for (const c of t.clips) assert.equal(t.voice_id, by.get(c));
});

test("the game finds the recording for what it shows", () => {
  for (const r of manifest) if (r.batch !== "bosses") assert.equal(clipOf(r.npcId, r.subtitle), r.key, r.npcId + ": " + r.subtitle);
  for (const said of Object.values(CORRIN_SAYS)) assert.ok(existsSync(new URL(clipKey("Charlie", said) + ".opus", files)));
  assert.equal(clipOf("tanic", "You hand over 3 Oak Wood."), null, "what is only told is not spoken");
  assert.equal(clipOf("e_cart", ENCOUNTERS.find((e) => e.id === "e_cart")!.lines[0]), null);
  assert.equal(spoken("e_traveller", 'He looks up. "Bandage," he manages. "I have coin." He sways.'), "Bandage. I have coin.");
});

test("each boss still says the words that were recorded", () => {
  const source = ["bram", "finlay", "graveking", "cookie", "boe", "shift-below", "stevie"].map((f) => `src/game/play/bosses/${f}.ts`)
    .concat("src/game/content.ts").filter((f) => existsSync(new URL("../../../../" + f, import.meta.url))).map(read).join("\n");
  for (const line of Object.keys(bossLines)) assert.ok(source.includes(line), line);
  // and nothing new is spoken without a recording: Boe's one line is the narrator's, about a dog
  const said = [...source.matchAll(/(?:env\.speak\(|(?:greeting|riteLine)(?::| = o\.\w+ \?\?) )"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(said.length >= 6);
  for (const line of said) assert.ok(Object.hasOwn(bossLines, line), line + " has no recording");
});

test("a voice fades with distance and the watch carry further", () => {
  assert.equal(volume(0, 10), 1);
  assert.equal(volume(5, 10), 0.25);
  for (const [d, r] of [[10, 10], [50, 10], [-1, 10], [1, 0], [NaN, 10]]) assert.equal(volume(d, r), 0);
  assert.ok(carries("guard1") > carries("mara"));
});

// ---------------------------------------------------------------- a stand-in for the browser's sound
type Source = { started: boolean; stopped: boolean; gain: number; clip: string; onended?: () => void };
function bench(t: { after: (fn: () => void) => void }, have: (file: string) => boolean = () => true) {
  const sources: Source[] = [], asked: string[] = [];
  let on = true;
  const ctx = {
    createGain: () => ({ gain: { value: 1 }, connect: (n: unknown) => n, disconnect() {} }),
    createBufferSource: () => {
      const s = { started: false, stopped: false, level: null as null | { gain: { value: number } }, buffer: null as null | { clip: string },
        connect(g: { gain: { value: number } }) { s.level = g; return g; }, start() { s.started = true; }, stop() { s.stopped = true; } };
      sources.push(Object.defineProperties(s, { gain: { get: () => s.level!.gain.value }, clip: { get: () => s.buffer!.clip } }) as unknown as Source);
      return s;
    },
    decodeAudioData: (d: { clip: string }, ok: (b: unknown) => void) => ok(d),
  };
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    return { ok: have(url), arrayBuffer: async () => ({ clip: url.replace(/^.*\/|\.\w+$/g, "") }) };
  }) as unknown as typeof fetch;
  t.after(() => { globalThis.fetch = real; });
  const voice = new NpcVoice((() => (on ? { ctx, to: {} } : null)) as unknown as Out);
  return { voice, sources, asked, turn: (v: boolean) => { on = v; }, settle: () => new Promise((r) => setTimeout(r, 5)) };
}
const mara = manifest.filter((r) => r.npcId === "mara" && r.batch === "story");

test("a new line cuts off the last, and closing the box stops it", async (t) => {
  const b = bench(t);
  b.voice.talk("mara", mara[0].subtitle, mara[1].subtitle);
  await b.settle();
  assert.deepEqual(b.sources.map((s) => s.clip), [mara[0].key]);
  assert.equal(b.asked.length, 2, "the next line is fetched ahead");
  b.voice.talk("mara", mara[1].subtitle);
  await b.settle();
  assert.equal(b.sources[0].stopped, true);
  assert.equal(b.sources[1].clip, mara[1].key);
  assert.equal(b.asked.length, 2, "and not fetched again");
  b.voice.quiet();
  assert.equal(b.sources[1].stopped, true);
});

test("a line skipped while it loads is never heard", async (t) => {
  const b = bench(t);
  b.voice.talk("mara", mara[0].subtitle);
  b.voice.talk("mara", mara[1].subtitle);
  await b.settle();
  assert.deepEqual(b.sources.map((s) => s.clip), [mara[1].key]);
  b.voice.talk("mara", mara[0].subtitle);
  b.voice.quiet();
  await b.settle();
  assert.equal(b.sources.length, 1);
});

test("a missing or failed recording is silent, tries the other format, and is asked for again next time", async (t) => {
  const b = bench(t, () => false);
  b.voice.talk("mara", mara[0].subtitle);
  await b.settle();
  assert.deepEqual(b.asked.map((u) => u.split(".").pop()), ["opus", "m4a"]);
  assert.equal(b.sources.length, 0);
  b.voice.talk("mara", mara[0].subtitle);
  await b.settle();
  assert.equal(b.asked.length, 4);
  assert.equal(await b.voice.boss("You're late."), false, "so the device's own voice takes over");
  assert.equal(await b.voice.boss("Something another player typed"), false);
});

test("a boss is not heard after you have left", async (t) => {
  const b = bench(t);
  assert.equal(await b.voice.boss("You're late."), true);
  b.voice.leave();
  assert.equal(b.sources[0].stopped, true);
  const late = b.voice.boss("Order up!");
  b.voice.leave();
  assert.equal(await late, true, "and the device's voice does not say it either");
  assert.equal(b.sources.length, 1);
});

test("with the sound off nothing is fetched", async (t) => {
  const b = bench(t);
  b.turn(false);
  b.voice.talk("mara", mara[0].subtitle, mara[1].subtitle);
  b.voice.callers([{ id: "mara", x: 1, z: 0, say: mara[0].subtitle }], { x: 0, z: 0 });
  assert.equal(await b.voice.boss("You're late."), false);
  await b.settle();
  assert.equal(b.asked.length, 0);
});

test("callers: once each, two at a time, from where they stand, never through a wall or over a conversation", async (t) => {
  const b = bench(t), me = { x: 0, z: 0 };
  const hail = (id: string) => manifest.find((r) => r.npcId === id && r.questState.startsWith("hail:"))!;
  const at = (id: string, x: number, say = hail(id).subtitle) => ({ id, x, z: 0, say });
  const ids = [...new Set(manifest.filter((r) => r.questState.startsWith("hail:")).map((r) => r.npcId))].slice(0, 3);
  const crowd = [at(ids[0], 2), at(ids[1], 4), at(ids[2], 6)];
  for (let i = 0; i < 3; i++) { b.voice.callers(crowd, me); await b.settle(); }
  assert.deepEqual(b.sources.map((s) => s.clip), [hail(ids[0]).key, hail(ids[1]).key], "the nearest two, and once each");
  assert.ok(b.sources[0].gain > b.sources[1].gain);
  b.voice.callers(crowd, { x: -4, z: 0 });
  assert.equal(b.sources[0].gain, volume(6, carries(ids[0])), "it fades as you walk away");
  b.voice.hush();
  assert.ok(b.sources.every((s) => s.stopped));
  b.voice.callers([crowd[0]], me, () => true);
  b.voice.callers([at(ids[1], 40)], me);
  await b.settle();
  assert.equal(b.sources.length, 2);
});
