// TANIC-01: Tanic's Meshy skin ships rigged, inside the npc gate, credited CC-BY-4.0, and wired as a
// meshyBody without changing Tanic's role, stops or night behaviour.
// Runner: node:test; run via `npm test` from web/.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Group } from "three";
import ts from "typescript";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const FILE = at("../../../public/models/shared_npc_tanic_a.glb");
const NPCS_TS = readFileSync(at("../play/npcs.ts"), "utf8");

const dressStub = `data:text/javascript,${encodeURIComponent(`
  export let dressMeshy, dressNpc;
  export function setDress(meshy, standard) { dressMeshy = meshy; dressNpc = standard; }
`)}`;
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url === new URL("../play/npcs.ts", import.meta.url).href) {
      return { format: "module", shortCircuit: true, source: ts.transpileModule(NPCS_TS, {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText };
    }
    return nextLoad(url, context);
  },
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("/play/npcs.ts") && specifier === "../engine/npcdress") {
      return nextResolve(dressStub, context);
    }
    if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
const { Npc, NPCS, npcQuality } = await import("../play/npcs.ts");
const { setDress } = await import(dressStub);
hook.deregister();

function glbJson(path: string) {
  const b = readFileSync(path);
  assert.equal(b.toString("latin1", 0, 4), "glTF");
  return JSON.parse(b.toString("utf8", 20, 20 + b.readUInt32LE(12)));
}

test("shared_npc_tanic_a.glb is a skinned Mixamo-named body under the npc gate, KTX2 + Meshopt", () => {
  assert.ok(existsSync(FILE));
  const j = glbJson(FILE);
  assert.equal(j.skins.length, 1);
  const joints = new Set(j.skins[0].joints.map((i: number) => j.nodes[i].name));
  // the bones the retargeted Walking / Idle_11 / Talk clips drive
  for (const n of ["Hips", "Spine", "Spine2", "Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm",
    "RightHand", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"]) {
    assert.ok(joints.has(`mixamorig:${n}`), `missing joint mixamorig:${n}`);
  }
  let tris = 0;
  for (const m of j.meshes) for (const p of m.primitives) tris += j.accessors[p.indices].count / 3;
  assert.ok(tris <= 12000, `${tris} tris is over the 12,000 npc gate`);
  assert.ok(j.extensionsUsed.includes("KHR_texture_basisu"));
  assert.ok(j.extensionsUsed.includes("EXT_meshopt_compression"));
  const size = readFileSync(FILE).length;
  assert.ok(size < 1.2e6, `${size} bytes is over the 1.2 MB budget`);
  for (const m of j.meshes) for (const p of m.primitives) {
    assert.ok(p.attributes.NORMAL !== undefined, "normals must ship");
    assert.ok(p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined, "every primitive is skinned");
  }
});

test("Tanic wears the Meshy body with walk, idle and talk clips; role and stops unchanged", () => {
  const def = NPCS_TS.slice(NPCS_TS.indexOf('id: "tanic"'), NPCS_TS.indexOf('id: "mara"'));
  assert.ok(def.includes('meshyBody: { url: "/models/shared_npc_tanic_a.glb", walk: "Walking", run: "Running", idle: "Idle_11", talk: "Talk" }'));
  assert.ok(def.includes('role: "Workshop lane"'));
  assert.ok(def.includes('stops: [{ x: -6.2, z: 9.5, wait: 14, act: "none", face: 1.6 }, { x: -6.6, z: 12.2, wait: 8, act: "talk", face: 1.2 }, { x: -3.2, z: 4.8, wait: 6, act: "none", face: 0.4 }]'));
  assert.ok(def.includes('night: "stay"'));
  assert.ok(!def.includes("hold:"), "a held weapon would bypass the Meshy body");
  assert.equal(NPCS_TS.split('id: "tanic"').length - 1, 1);
  assert.deepEqual(NPCS.filter((n) => n.meshyOnLow).map((n) => n.id), ["tanic", "miners_wife"]);
});

for (const { id, rejectMeshy, expected } of [
  { id: "tanic", rejectMeshy: false, expected: ["/models/shared_npc_tanic_a.glb"] },
  { id: "penn", rejectMeshy: false, expected: ["standard:0"] },
  { id: "tanic", rejectMeshy: true, expected: ["/models/shared_npc_tanic_a.glb", "standard:0"] },
]) {
  test(`${id} on Low uses ${expected.join(" then ")}`, async () => {
    const calls: string[] = [];
    const mesh = new Group();
    const fallback = new Group();
    const dressed = (root: Group) => ({ actor: { root, dispose() {} }, pose() {}, dispose() {} });
    setDress(async (url: string) => {
      calls.push(url);
      if (rejectMeshy) throw new Error("model load failed");
      return dressed(mesh);
    }, async (_plan: unknown, _look: unknown, detail: number) => {
      calls.push(`standard:${detail}`);
      return dressed(fallback);
    });
    const def = NPCS.find((d) => d.id === id);
    assert.ok(def?.meshyBody);
    const saved = npcQuality.detail;
    npcQuality.detail = 0;
    const npc = new Npc(def, new Group());
    try {
      await setImmediate();
      assert.deepEqual(calls, expected);
      assert.equal((id === "tanic" && !rejectMeshy ? mesh : fallback).parent, npc.rig.group);
    } finally {
      npc.dispose();
      npcQuality.detail = saved;
    }
  });
}

test("Tanic's register row and credit say CC-BY-4.0 with Meshy attribution, never CC0", () => {
  const rows = readFileSync(at("../../../../Docs/art/ASSET_REGISTER.csv"), "utf8").split(/\r?\n/).filter((r) => r.startsWith("models/shared_npc_tanic_a.glb,"));
  assert.equal(rows.length, 1);
  assert.ok(rows[0].includes("CC-BY-4.0") && rows[0].includes("Model created with Meshy – CC BY 4.0 License"));
  assert.ok(!/CC0/i.test(rows[0]));
  const credits = readFileSync(at("../../../../CREDITS.md"), "utf8");
  assert.ok(credits.includes("`web/public/models/shared_npc_tanic_a.glb`"));
});
