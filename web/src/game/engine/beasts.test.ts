// Every foe and beast body must load (KTX2), move (every clip the game asks for) and be light on Low.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as beasts from "./beasts.ts";
import { LOW_TIER_MODELS, LOW_TIER_PROPS } from "./lowTier.ts";
import { CORPSE, DEER, HOUND } from "../play/clips.ts";
const { BANDIT_BODIES, BANDIT_CLIPS, BEAST_CLIPS, BEAST_MODELS, beastLow, BRAM_BODY, clipsOf, CORPSES, DEER_BODIES, FIGURES, FINLAY_BODY, FINLAY_HELM, GRAVE_KING_BODY, HOUND_BODY, KENNEL_BODY, PACK_BODIES, RAIDER_BODY, RAIDER_CLIPS, WARLORD_BODY } = beasts;

const web = new URL("../../../", import.meta.url);
const text = (p: string) => readFileSync(new URL(p, web), "utf8");
type Gltf = {
  extensionsRequired?: string[]; nodes?: { name?: string; mesh?: number; scale?: number[]; translation?: number[] }[]; animations?: { name: string }[]; skins?: { joints: number[] }[]; materials: unknown[];
  meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { count: number; normalized?: boolean; min?: number[]; max?: number[] }[];
};
const gltf = (url: string): Gltf => {
  const b = readFileSync(new URL(`public${url}`, web));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
};
const tris = (g: Gltf) => g.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + g.accessors[p.indices].count / 3, 0);

test("their textures need KTX2 and loadModel gives it to them", () => {
  for (const url of BEAST_MODELS) assert.ok(gltf(url).extensionsRequired?.includes("KHR_texture_basisu"), url);
  assert.match(text("src/game/engine/models.ts"), /for \(const u of BEAST_MODELS\) KTX2_URLS\.add\(u\);/);
});

/** The rows of the MODELS table in play/mobs.ts, their `urls` worked out from the constants of beasts.ts. */
const rows = (() => {
  const src = text("src/game/play/mobs.ts"), from = src.indexOf("const MODELS:"), table = src.slice(from, src.indexOf("\n};", from));
  assert.ok(from > 0);
  // the Gobkit and adventurer bodies are not beasts: a stand-in name is all the table needs of them
  const other = (family: string) => new Proxy({}, { get: (_, k) => `${family}.${String(k)}` });
  const out = table.split(/\n  (?=\w+: \{)/).slice(1).map((row) => {
    const expr = row.match(/\burls: (\[(?:[^[\]]|\[[^[\]]*\])*\]|[\w.]+)/)?.[1];
    assert.ok(expr, row);
    const urls = new Function(...Object.keys(beasts), "GOB", "GOB_MORE", "ADV", `return ${expr};`)(...Object.values(beasts), other("GOB"), other("GOB_MORE"), other("ADV")) as string[];
    return { kind: row.slice(0, row.indexOf(":")), expr, urls, beast: row.match(/\bbeast: (HOUND|FANG|CORPSE|DEER|SPIDER)\b/)?.[1], flags: ["gob", "adv", "quad"].filter((f) => new RegExp(`\\b${f}: true\\b`).test(row)) };
  });
  assert.equal(out.length, table.match(/\burls:/g)!.length, "every row of the table is read");
  return out;
})();

test("mobs.ts wears them all", () => {
  const worn = new Set(rows.flatMap((r) => r.urls));
  // the three bosses are not rows of the table: each loads its own body, by the tier
  for (const [file, name, url] of [["bosses/bram.ts", "BRAM_BODY", BRAM_BODY], ["bosses/graveking.ts", "GRAVE_KING_BODY", GRAVE_KING_BODY], ["bosses/finlay.ts", "FINLAY_BODY", FINLAY_BODY]] as const) {
    assert.match(text(`src/game/play/${file}`), new RegExp(`const body = tierModelUrl\\(${name}\\);\\s*b\\.wear\\(body, body,`), name);
    worn.add(url);
  }
  for (const url of BEAST_MODELS) assert.ok(worn.has(url), url);
  // and a figure is worn by the kind it was made for
  for (const [kind, urls] of Object.entries(FIGURES)) for (const url of urls) assert.ok(rows.find((r) => r.kind === kind)?.urls.includes(url), `${kind} ${url}`);
});

test("each, and its Low copy, is skinned, one draw, and has every clip the game asks its kind for", () => {
  for (const [url, clips] of BEAST_MODELS.flatMap((u) => [[u, clipsOf(u)], [beastLow(u), clipsOf(u)]] as const)) {
    const g = gltf(url);
    assert.deepEqual(g.animations?.map((a) => a.name).sort(), clips, url);
    assert.equal(g.skins?.length, 1, url);
    assert.equal(g.meshes.flatMap((m) => m.primitives).length, 1, url);
    assert.ok("JOINTS_0" in g.meshes[0].primitives[0].attributes, url);
  }
});

test("a foe is moved by the route that knows its body's clips: by another it would slide about, strike unannounced and never fall", () => {
  const people = new Set(Object.values(FIGURES).flat()), beastly = new Set<string>([...CORPSES, ...PACK_BODIES, ...DEER_BODIES]);
  for (const r of rows) {
    if (r.urls.some((u) => people.has(u))) assert.deepEqual([r.flags, r.beast], [[], undefined], `${r.kind} wears a figure`);
    if (r.urls.some((u) => beastly.has(u))) assert.ok(r.flags.join() === "quad" && r.beast, `${r.kind} wears a beast's body`);
  }
});

test("the clips are the ones play/mobs.ts plays", () => {
  const src = text("src/game/play/mobs.ts");
  const from = src.indexOf("if (this.beast) {");
  const block = src.slice(from, src.indexOf("return;", from));
  for (const clip of BEAST_CLIPS) assert.ok(block.includes(`"${clip}"`), clip);
});

/** Triangles a Low copy may have: a foe met in numbers, a boss met one at a time, and the warlord. */
const LOW_TRIS = { foe: 3000, boss: 4000, warlord: 5500 };
test("Low takes the light copy: at most 3,000 triangles, 4,000 for a boss, 5,500 for the one warlord", () => {
  for (const url of BEAST_MODELS) {
    assert.equal(LOW_TIER_MODELS[url], beastLow(url));
    const limit = url === WARLORD_BODY ? LOW_TRIS.warlord : [BRAM_BODY, GRAVE_KING_BODY, FINLAY_BODY].includes(url) ? LOW_TRIS.boss : LOW_TRIS.foe;
    assert.ok(tris(gltf(beastLow(url))) <= limit, `${url} ${tris(gltf(beastLow(url)))} > ${limit}`);
    assert.ok(tris(gltf(beastLow(url))) < tris(gltf(url)), url);
  }
});

test("the raider has the stock skeletons' clips and hand slots, so its weapon goes into its hand", () => {
  const stock = gltf("/models/skeleton_warrior.glb");
  const names = (g: Gltf) => new Set(g.nodes?.map((n) => n.name));
  for (const clip of RAIDER_CLIPS) assert.ok(stock.animations?.some((a) => a.name === clip), clip);
  for (const url of [RAIDER_BODY, beastLow(RAIDER_BODY)]) for (const slot of ["handslot.r", "handslot.l"]) assert.ok(names(gltf(url)).has(slot) && names(stock).has(slot), `${url} ${slot}`);
});

test("every body of a beast has every clip its clip map asks for, and the two hounds are asked for the same", () => {
  const maps = { HOUND, CORPSE, DEER };
  for (const [name, bodies] of [["HOUND", PACK_BODIES], ["CORPSE", CORPSES], ["DEER", DEER_BODIES]] as const) {
    const { idle, walk, run, hurt, death, tell, hit, atk, alert, notice, lurk, graze, stare } = maps[name];
    const asked = [idle, walk, run, hurt, death, tell, hit, alert, notice, lurk, graze, stare, ...Object.values(atk ?? {}).flat()].filter((c): c is string => !!c);
    for (const url of bodies) {
      const wearers = rows.filter((r) => r.urls.includes(url));
      assert.ok(wearers.length > 0, url);
      for (const r of wearers) assert.equal(r.beast, name, `${r.kind} moves ${url} by ${name}`);
      for (const u of [url, beastLow(url)]) for (const clip of asked) assert.ok(gltf(u).animations?.some((a) => a.name === clip), `${u} ${clip}`);
    }
  }
  assert.deepEqual(clipsOf(HOUND_BODY), clipsOf(KENNEL_BODY));
});

test("a stag is no smaller than his hinds: a kind is measured to the top of its head, and his antlers are not head", () => {
  // positions are stored in one scale for all three axes, so their bounds give the shape: how long the beast is for its height
  const long = (url: string) => { const g = gltf(url), { min, max } = g.accessors[g.meshes[0].primitives[0].attributes.POSITION]; return (max![2] - min![2]) / (max![1] - min![1]); };
  for (const low of [(u: string) => u, beastLow]) {
    const [stag, hind] = DEER_BODIES.map((u) => long(low(u)) * (beasts.REACH[u] ?? 1));
    assert.ok(stag >= hind && stag < hind * 1.2, `a stag ${(stag * 1.5).toFixed(2)} m long beside a hind of ${(hind * 1.5).toFixed(2)} m`);
  }
  assert.match(text("src/game/play/mobs.ts"), /actor\.fit\(this\.cfg\.height \* \(REACH\[url\] \?\? 1\)\)/);
});

test("all four bandits have every clip a Gobkit body is asked for, and hands for their weapons", () => {
  const src = text("src/game/play/mobs.ts"), from = src.indexOf("private animateGob(");
  const block = src.slice(from, src.indexOf("\n  }", from));
  for (const clip of BANDIT_CLIPS) assert.ok(block.includes(`"${clip}"`), clip);
  assert.equal(BANDIT_BODIES.length, 4);
  assert.match(src, new RegExp(`bandit: \\{ urls: \\[(?:"/models/shared_mob_(?:pathfinder|outlaw_\\w+)_a\\.glb"(?:, )?){4}\\]`)); // none of the big-headed Gobkit men
  for (const url of BANDIT_BODIES.flatMap((u) => [u, beastLow(u)])) for (const slot of ["handslot.r", "handslot.l"]) assert.ok(gltf(url).nodes?.some((n) => n.name === slot), `${url} ${slot}`);
});

test("the warlord idles, reels and falls by the shared names", () => {
  for (const url of [WARLORD_BODY, beastLow(WARLORD_BODY)]) for (const clip of ["Idle", "Idle_Combat", "Hit_A", "Death_A"]) assert.ok(gltf(url).animations?.some((a) => a.name === clip), `${url} ${clip}`);
});

test("the captain's helm is a thing of its own, to be worn and to lie on the ground: no bones, one draw, standing on its lowest point, light on Low", () => {
  for (const [url, most] of [[FINLAY_HELM, 3000], [beastLow(FINLAY_HELM), 800]] as const) {
    const g = gltf(url), node = g.nodes!.find((n) => n.mesh !== undefined)!, place = g.accessors[g.meshes[0].primitives[0].attributes.POSITION];
    const [low, high] = [place.min![1], place.max![1]].map((y) => (place.normalized ? y / 32767 : y) * (node.scale?.[1] ?? 1) + (node.translation?.[1] ?? 0));
    assert.ok(g.extensionsRequired?.includes("KHR_texture_basisu"), url);
    assert.deepEqual([g.skins?.length ?? 0, g.animations?.length ?? 0, g.meshes.flatMap((m) => m.primitives).length], [0, 0, 1], url);
    assert.ok(tris(g) <= most, `${url} ${tris(g)}`);
    assert.ok(Math.abs(low) < 0.02 && high > 0.38 && high < 0.46, `${url} stands from ${low} to ${high} m`);
  }
  assert.equal(LOW_TIER_PROPS[FINLAY_HELM], beastLow(FINLAY_HELM), "loadModel takes the light one on Low");
  assert.match(text("src/game/engine/models.ts"), /for \(const u of \[FINLAY_HELM, beastLow\(FINLAY_HELM\)\]\) KTX2_URLS\.add\(u\);/);
});

test("the captain wears it on the loaded body's own head, and nobody drops the code-built one beside a sculpted body", () => {
  const src = text("src/game/play/bosses/finlay.ts");
  assert.match(src, /b\.wear\(body, body, FINLAY_TALL, 0xffffff, undefined, \{ native: 1\.72, head: 1 \}, FINLAY_HELM\);/);
  assert.match(src, /this\.helm\.visible = false;/);
});
