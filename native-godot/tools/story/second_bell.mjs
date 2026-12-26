// The Second Bell out of the web game's own code (web/src/game/world/second-bell.ts), which is run here and not copied:
//   art/places/second_bell.glb        its shapes, a node each, with the colour in the corners (as sRGB, which Still.plain() reads)
//   tests/story/second_bell_web.json  what it does on a walk through the whole quest, and its rules answered for every case:
//                                     tests/story/test_second_bell.gd holds ours against it
//   node native-godot/tools/story/second_bell.mjs           write both, then import
//   node native-godot/tools/story/second_bell.mjs --check   fail if either is out of date
// Needs what tools/export_data.mjs needs.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findModules, web } from "../export_data.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const THREE = await import(pathToFileURL(join(findModules(), "three/build/three.module.js")).href);
const data = await web("game/data/second-bell.ts"), story = await web("game/world/second-bell.ts");
const kit = await web("game/engine/kit.ts"), overworld = await web("game/world/overworld.ts");
document.body = { dataset: {} };

// ------------------------------------------------------------------ what the live village lays down for the quest

/** What each piece of secondBellSet belongs to, in the order they are laid. Her table, the bowls and the stool are models from
 *  Drive here (tools/places), so theirs are left out. */
const SET = [...Array(6).fill(""), "laid", "", "", "", "laid", "", "", "", "", ...Array(3).fill("frame"), ...Array(6).fill("ruts")];
/** The textured pieces, in the greybox village's own colours for them (scripts/world/kit.gd). */
const PLAIN = { stone: 0x7d7480, shingle: 0x2a2430 };
const laid = { bellFrame: [], secondBellSet: [] }, add = kit.Batch.prototype.add;
kit.Batch.prototype.add = function (key, mat, geo, shadow) {
  const by = /\bat (bellFrame|secondBellSet) /.exec(new Error().stack)?.[1];
  if (by) laid[by].push(PLAIN[key] === undefined ? geo.clone() : kit.tint(geo.clone(), PLAIN[key]));
  return add.call(this, key, mat, geo, shadow);
};
const built = overworld.buildOverworld(new Proxy({}, { get: () => new THREE.MeshStandardMaterial() }), { gate: () => false });
kit.Batch.prototype.add = add;
if (laid.secondBellSet.length !== SET.length || !laid.bellFrame.length) throw new Error(`the live set has ${laid.secondBellSet.length} pieces, not ${SET.length}: look at what they are`);

/** Pieces joined, about the point on the ground they stand round. */
const about = (p, geos) => kit.merge(geos).translate(-p.x, -built.groundAt(p.x, p.z), -p.z);
const of = (part) => laid.secondBellSet.filter((_, i) => SET[i] === part);

const none = () => {};
const quest = (more = {}) => new story.SecondBell({
  root: { add: none }, bell: built.bell, at: built.secondBell, material: new THREE.MeshStandardMaterial(), ground: () => 0, solid: none, toll: none, knock: none,
  dust: none, ripple: none, shake: none, say: none, lift: none, lived: () => false, live: none, ...more,
});
const live = quest(), ringing = built.bell.children[0];
ringing.updateMatrix();
const shapes = {
  frame: about(built.bell.position, [...laid.bellFrame, ...of("frame")]), laid: about(data.WIFE, of("laid")), ruts: about(data.LID, of("ruts")),
  bell: ringing.geometry.clone().applyMatrix4(ringing.matrix), hand: live.hand.geometry, digging: live.dig.geometry, light: live.lead.geometry,
};

// ------------------------------------------------------------------ the shapes, as one GLB

function glb(all) {
  const bins = [], views = [], accessors = [], meshes = [], nodes = [];
  let at = 0;
  const put = (array, type, componentType, target, extra = {}) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, target });
    bins.push(bytes, Buffer.alloc(pad));
    at += bytes.length + pad;
    accessors.push({ bufferView: views.length - 1, componentType, type, count: array.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type], ...extra });
    return accessors.length - 1;
  };
  for (const [name, geo] of Object.entries(all)) {
    const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), c = geo.getAttribute("color"), order = geo.index;
    const seen = new Map(), pos = [], nor = [], col = [], index = [];
    for (let k = 0; k < (order?.count ?? p.count); k++) {
      const i = order ? order.getX(k) : k;
      const v = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 1e5) / 1e5 + 0), w = n ? [n.getX(i), n.getY(i), n.getZ(i)].map((x) => Math.round(x * 1e4) / 1e4 + 0) : [0, 1, 0];
      const tone = new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).convertLinearToSRGB();
      const paint = [tone.r, tone.g, tone.b, c.itemSize > 3 ? c.getW(i) : 1].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255));
      const key = [...v, ...w, ...paint].join();
      if (!seen.has(key)) {
        seen.set(key, seen.size);
        pos.push(...v); nor.push(...w); col.push(...paint);
      }
      index.push(seen.get(key));
    }
    const low = [0, 1, 2].map((a) => pos.reduce((m, x, i) => (i % 3 === a ? Math.min(m, x) : m), Infinity)), high = [0, 1, 2].map((a) => pos.reduce((m, x, i) => (i % 3 === a ? Math.max(m, x) : m), -Infinity));
    const attributes = { POSITION: put(new Float32Array(pos), "VEC3", 5126, 34962, { min: low.map(Math.fround), max: high.map(Math.fround) }), NORMAL: put(new Float32Array(nor), "VEC3", 5126, 34962), COLOR_0: put(new Uint8Array(col), "VEC4", 5121, 34962, { normalized: true }) };
    meshes.push({ name, primitives: [{ attributes, indices: put(new Uint16Array(index), "SCALAR", 5123, 34963) }] });
    nodes.push({ name, mesh: meshes.length - 1 });
    console.log(`${name.padEnd(8)} ${index.length / 3} triangles, ${seen.size} corners, ${low.map((x, a) => (high[a] - x).toFixed(2)).join(" x ")} m`);
  }
  const bin = Buffer.concat(bins);
  let json = JSON.stringify({ asset: { version: "2.0", generator: "native-godot/tools/story/second_bell.mjs" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: bin.length }] });
  json = Buffer.from(json.padEnd(Math.ceil(Buffer.byteLength(json) / 4) * 4, " "));
  const head = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(type, 4); return b; };
  const start = Buffer.alloc(12);
  [0x46546c67, 2, 12 + 8 + json.length + 8 + bin.length].forEach((x, i) => start.writeUInt32LE(x, i * 4));
  return Buffer.concat([start, head(json.length, 0x4e4f534a), json, head(bin.length, 0x004e4942), bin]);
}

// ------------------------------------------------------------------ a walk through the quest

const STEP = 1 / 60, { WIFE, LID, COPPER, DIGGING } = data, stone = live.stone;
/** When, where on the map, the hour, whether the game is being played (nobody talks, no page is open), whether Cookie is down.
 *  Between two rows the place and the hour go evenly from one to the other. */
const WALK = [
  [0, 1.5, -22, 7.3, true, false], [6, 1.5, -10, 7.3, true, false], [7, 1.5, -10, 7.3, false, false], [9, 1.5, -10, 7.3, true, false], // somebody talks for two seconds
  [30, -8, 1, 7.3, true, false], [36, 0, 30, 7.4, true, false], [44, COPPER.x + 3, COPPER.z - 1, 7.5, true, false], [47, COPPER.x + 1.5, COPPER.z - 1, 7.5, true, false],
  [56, COPPER.x + 1.5, COPPER.z - 1, 7.6, true, false], [66, stone[0] + 1.2, stone[1], 7.7, true, false], [69, stone[0] + 1.2, stone[1], 7.7, true, false],
  [74, LID.x - 3, LID.z, 7.8, true, false], [75, LID.x, LID.z, 7.8, true, false], [75.8, LID.x + 0.2, LID.z, 7.8, true, false], [76.6, LID.x + 2.6, LID.z, 7.8, true, false], // out of the ring too soon
  [77.4, LID.x + 0.2, LID.z, 7.8, true, false], [80, LID.x + 0.2, LID.z, 7.8, true, false], [100, -10, 4, 8, true, false], [104, WIFE.x + 1.2, WIFE.z, 8, true, false],
  [110, WIFE.x + 1.2, WIFE.z, 8, true, false], [111, -9, 6, 10, true, true], [150, -9, 6, 11, true, true], [180, -9, 6, 12.4, true, true], [190, -9, 6, 12.7, true, true],
  [205, -9, 6, 13, true, true], [206, 60, 60, 18.5, true, true], [216, 60, 60, 18.7, true, true], [230, 60, 60, 19, true, true],
];
/** What the rest of the game does meanwhile: Tanic's ember, a pick in the pack, ore that breaks, a talk that has been heard out. */
const ACTS = [[31, "edge"], [40, "pick"], [47.5, "strike", COPPER.x, COPPER.z], [48, "strike", COPPER.x + 4, COPPER.z], [68, "live", "lunch"], [108, "live", "bowl"], [113, "live", "hand"]];

function walk() {
  const lived = [], events = [], states = [], held = [];
  let t = 0, last = {};
  const tell = (what, ...more) => events.push([+t.toFixed(3), what, ...more.map((x) => (typeof x === "number" ? +x.toFixed(4) : x))]);
  const q = quest({
    toll: (loud) => tell("toll", loud), dust: (n, x, y, z, speed, size) => tell("dust", n, x, y, z, speed, size), ripple: (x, y, z, r) => tell("ripple", x, y, z, r),
    shake: (k) => tell("shake", k), say: (text) => tell("say", text), lift: (on) => tell("lift", on), lived: (b) => lived.includes(b),
    live: (b) => { if (!lived.includes(b)) { lived.push(b); tell("live", b); } },
  });
  const round = (v) => +v.toFixed(3);
  for (let i = 0; t < WALK.at(-1)[0]; i++) {
    t = i * STEP;
    const k = WALK.findLastIndex((w) => w[0] <= t), a = WALK[k], b = WALK[k + 1] ?? a, s = b === a ? 0 : (t - a[0]) / (b[0] - a[0]);
    const [x, z, hour] = [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * s);
    for (const [when, what, ...more] of ACTS) if (when > t - STEP && when <= t) {
      if (what === "strike") q.struck(...more);
      else if (what === "live") { lived.push(more[0]); tell("live", more[0]); }
      else data.heard[what] = true;
    }
    q.update(STEP, { who: "w", zone: "over", x, z, camX: x, camZ: z - 4, hour, playing: a[4], cookie: a[5] });
    if (i === 0) Object.assign(data.heard, { edge: false, pick: false });
    const now = {
      bowl: q.bowl.visible, hand: q.hand.visible, digging: q.dig.visible, lid: q.lid.visible, ring: q.circle.visible, filled: q.circle.visible ? q.fill.drawRange.count / 6 : 0,
      light: q.lead.visible ? [round(q.lead.position.x), round(q.lead.position.y), round(q.lead.position.z), q.lead.scale.y] : null, words: q.lit ? data.LIGHT[q.lit] : "",
    };
    for (const [key, value] of Object.entries(now)) if (JSON.stringify(last[key]) !== JSON.stringify(value)) states.push([+t.toFixed(3), key, value]);
    last = now;
    if (q.lid.visible && i % 30 === 0) held.push([+t.toFixed(3), ...q.lid.position.toArray().map(round), ...[q.lid.rotation.x, q.lid.rotation.y, q.lid.rotation.z].map(round), q.lid.scale.x]);
  }
  return { step: STEP, copper: [COPPER.x, COPPER.z], walk: WALK, acts: ACTS, events, states, lid: held };
}

/** Its rules, asked for every case: what she says and which leads the Journal has, by a number whose bits are the beats lived. */
function rules() {
  const says = [data.wifeLines([], false), data.wifeLines(["bowl"], false), data.wifeLines(["knocks"], false), data.wifeLines(["lunch"], false), data.wifeLines(["home"], false), data.wifeLines([], true), data.wifeLines(["hand"], true)];
  const cases = [false, true].map((cookie) => [...Array(1 << data.BEATS.length).keys()].map((bits) => {
    const lived = data.BEATS.filter((_, i) => bits & (1 << i)), leads = data.storyView(lived, cookie).filter((e) => e.lead).map((e) => e.id);
    return { wife: says.findIndex((s) => JSON.stringify(s) === JSON.stringify(data.wifeLines(lived, cookie))), leads: data.BEATS.reduce((n, b, i) => n | (leads.includes(b) ? 1 << i : 0), 0) };
  }));
  const hours = [0, 5.7, 5.8, 5.9, 7.1, 7.19, 7.2, 7.21, 7.3, 11.05, 11.1, 12.4, 12.5, 12.6, 17.1, 17.3, 18.55, 18.6, 18.65, 19, 23.95];
  return {
    says: ["first", "bowl", "knocks", "lunch", "home", "print", "hand"], wife: cases.map((c) => c.map((x) => x.wife).join("")), leads: cases.map((c) => c.map((x) => x.leads)),
    tolls: hours.flatMap((from) => [0.01, 0.1, 0.2, 0.21, -0.1, 5].map((by) => [from, (from + by + 24) % 24]).map(([a, b]) => [a, b, data.tolls(a, b)])),
    laid: hours.flatMap((hour) => [0, 8.9, 9, 149, 150, 1e9].flatMap((since) => [false, true].map((first) => [hour, since, first, data.bowlLaid(hour, since, first)]))),
  };
}

const lines = (v) => `{\n${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}:${Array.isArray(x) && Array.isArray(x[0]) && x.length > 30 ? `[\n${x.map((r) => JSON.stringify(r)).join(",\n")}\n]` : JSON.stringify(x)}`).join(",\n")}\n}\n`;
const files = { "art/places/second_bell.glb": glb(shapes), "tests/story/second_bell_web.json": Buffer.from(lines({ ...walk(), ...rules() })) };
const old = Object.entries(files).filter(([f, body]) => !existsSync(join(root, f)) || !readFileSync(join(root, f)).equals(body)).map(([f]) => f);
if (process.argv.includes("--check")) {
  console.log(old.length ? `out of date: ${old.join(", ")}` : "both files match web/src");
  process.exit(old.length ? 1 : 0);
}
for (const [f, body] of Object.entries(files)) writeFileSync(join(root, f), body);
console.log(Object.entries(files).map(([f, body]) => `${f} ${(body.length / 1024).toFixed(0)} KiB`).join(", "));
process.exit(0);
