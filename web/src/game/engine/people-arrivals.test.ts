import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { CAST, type PersonId } from "../cast.ts";
import { ITEMS } from "../content.ts";
import { lookToHuman, type Look } from "../look.ts";
import { buildRealisticHuman } from "./rig.ts";

// The people's files as a slow host sends them: each is here once a test says so. Everything else is the game's own code and models.
const host = `data:text/javascript,${encodeURIComponent(`
  export const asked = new Map(), gobkitTries = {};
  export function loadGobkit(url) {
    if (!asked.has(url)) { const f = {}; f.given = new Promise((give) => (f.give = give)); asked.set(url, f); }
    return asked.get(url).given;
  }
`)}`;
registerHooks({ resolve: (name, context, next) => (name.endsWith("play/gobkit.ts") ? { url: host, shortCircuit: true } : next(name, context)) });
const { asked, loadGobkit } = (await import(host)) as { asked: Map<string, { give(file: unknown): void }>; loadGobkit(url: string): Promise<unknown> };
const { Hall } = await import("./hall.ts"), { MISSED, appear } = await import("./people.ts");
type Dressed = NonNullable<Awaited<ReturnType<typeof appear>>>;

const url = (kind: "player" | "armour", id: string, light: boolean) => `/models/shared_${kind}_${id}_a${light ? "_lod1" : ""}.glb`;
const reader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: "KHR_texture_basisu", loadTexture: async () => new THREE.Texture() }) as never);
/** What has begun is let run to its end: on real turns of the loop, whatever the clock of the test says. */
const settle = async () => { for (let i = 0; i < 60; i++) await new Promise((go) => setImmediate(go)); };
async function arrive(...urls: string[]) {
  for (const u of urls) {
    const b = readFileSync(new URL(`../../../public${u}`, import.meta.url));
    void loadGobkit(u);
    asked.get(u)!.give({ scene: (await reader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "")).scene, clips: new Map() });
  }
  await settle();
}

/** A place in the hall for saved characters, without the picture of the hall round it. */
function hall() {
  const visitor = { who: "hallam", home: new THREE.Vector3(), group: new THREE.Group(), look: { ...CAST.hallam }, want: "", has: "", shows: "", full: false, rig: null, poser: null, skin: null as Dressed | null, yaw: 0, out: 0, pace: 0, phase: 0, shown: 0, clock: 0, late: 0 };
  const it = Object.assign(Object.create(Hall.prototype) as object, { over: false, queue: 0, people: [], visitor, front: visitor });
  /** who stands there now, in what, in whose coat; "plain" for the body that stands in for everybody */
  const seen = () => (visitor.skin ? `${visitor.skin.who} ${visitor.skin.code} ${(JSON.parse(visitor.shows) as [Look])[0].coat}` : visitor.rig ? "plain" : "nobody");
  return { seen, choose: async (look: Partial<Look>, ...worn: string[]) => { (it as unknown as InstanceType<typeof Hall>).guest(look as Look, worn.map((id) => ITEMS[id])); await settle(); } };
}
/** Someone out in the world, as Game.ts leaves them before it asks. */
async function world(who: PersonId, code: string, light: boolean) {
  const rig = buildRealisticHuman(lookToHuman(CAST[who])), now = { person: null as Dressed | null, seen: () => (now.person && rig.mesh.skeleton.bones[0].visible ? `${now.person.code}${now.person.light ? " light" : ""}` : "nobody") };
  rig.mesh.layers.disable(0);
  void appear(rig, CAST[who], code, light, () => true).then((p) => (now.person = p), () => {});
  await settle();
  return now;
}

test("a character nobody has asked for yet is stood in for after six seconds, and comes when the file does", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = hall();
  await h.choose(CAST.corin);
  t.mock.timers.tick(MISSED - 100);
  await settle();
  assert.equal(h.seen(), "nobody");
  t.mock.timers.tick(200);
  await settle();
  assert.equal(h.seen(), "plain", "an empty hall for as long as the host is silent");
  await arrive(url("player", "corin", true));
  assert.equal(h.seen(), `corin ----- ${CAST.corin.coat}`);
});

test("whoever was chosen last stands there, whatever comes in afterwards", async () => {
  const h = hall(), other = { ...CAST.hallam, coat: 4 };
  await h.choose(CAST.hallam);
  await arrive(url("player", "hallam", true));
  await arrive(url("player", "hallam", false));
  await h.choose(other, "arm_iron_chest");
  assert.equal(h.seen(), `hallam ----- ${CAST.hallam.coat}`, "they stay until the next one is all there");
  await h.choose(CAST.hallam);
  await arrive(url("armour", "iron", false));
  assert.equal(h.seen(), `hallam ----- ${CAST.hallam.coat}`, "the other one's armour came, and with it the other one");
  await h.choose(other, "arm_iron_chest");
  assert.equal(h.seen(), "hallam -i--- 4");
});

test("someone whose armour is late stands there in their own colours, not as the last one who was that person", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = hall(), other = { ...CAST.hallam, coat: 3 };
  await h.choose(CAST.hallam);
  await h.choose(other, "arm_steel_chest");
  assert.equal(h.seen(), `hallam ----- ${CAST.hallam.coat}`);
  t.mock.timers.tick(MISSED + 100);
  await settle();
  assert.equal(h.seen(), "hallam ----- 3");
  await arrive(url("armour", "steel", false));
  assert.equal(h.seen(), "hallam -s--- 3");
});

test("of a person not seen before the light version is shown first, also for the second of two characters", async () => {
  const h = hall();
  await h.choose(CAST.hallam);
  await h.choose(CAST.isolde);
  await h.choose({ ...CAST.isolde, coat: 1 });
  await arrive(url("player", "isolde", true));
  assert.equal(h.seen(), "isolde ----- 1");
});

test("out in the world a change of quality, and then of armour, leaves nobody unseen", async () => {
  const near = await world("edric", "-----", true);
  await arrive(url("player", "edric", true));
  assert.equal(near.seen(), "----- light");
  assert.equal((await world("edric", "-----", false)).seen(), "----- light", "gone while the full version is on its way");
  // a hood, asked for in the full version only
  const hooded = await world("edric", "l----", false);
  assert.equal(hooded.seen(), "----- light", "gone because of a hood");
  await arrive(url("player", "edric", false));
  assert.equal(hooded.seen(), "-----");
  await arrive(url("armour", "leather", false));
  assert.equal(hooded.seen(), "l----");
});

test("a change of quality takes nothing off on the way", async () => {
  await arrive(url("player", "aldric", true), url("armour", "bronze", true), url("armour", "hound", true));
  assert.equal((await world("aldric", "hzzzz", true)).seen(), "hzzzz light");
  const full = await world("aldric", "hzzzz", false);
  await arrive(url("player", "aldric", false), url("armour", "bronze", false));
  assert.equal(full.seen(), "hzzzz light", "bareheaded until the last file came");
  await arrive(url("armour", "hound", false));
  assert.equal(full.seen(), "hzzzz");
});
