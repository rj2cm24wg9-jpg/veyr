// The bodies of the foes, from the web game's own models (web/public/models, chosen by data/foe_models.json): meshes unpacked,
// only the clips a foe plays, pictures as WebP. Each stands on y 0 and is one metre tall (a person: as tall as the web counts
// one), so that a foe's own height is its scale. Writes art/foes/*.glb.
//   GODOT=<engine> VEYR_WEB_MODULES=<a node_modules folder> node tools/models/foes.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), game = join(here, "../.."), from = join(game, "../web/public/models");
const modules = process.env.VEYR_WEB_MODULES ?? join(game, "../web/node_modules");
const { MeshoptDecoder } = await import(pathToFileURL(join(modules, "meshoptimizer/meshopt_decoder.mjs")).href);
await MeshoptDecoder.ready;

const PERSON = 1.72; // MODEL_HEIGHT in web/src/game/play/mobs.ts
const MAN = ["Idle", "Idle_Combat", "Walking_A", "Walking_D_Skeletons", "Running_A", "Hit_A", "Death_A", "1H_Melee_Attack_Slice_Diagonal", "Spellcast_Raise", "Spellcast_Shoot"];
/** file -> the clips to keep (none: all), and whether it is measured as a person. `keep`: loose pieces that stay. */
const BODIES = {
  shared_mob_wolf_a: {}, shared_mob_warg_a: {}, shared_mob_spider_a: {}, shared_mob_bear_a: {}, shared_mob_bat_a: {},
  shared_mob_minion_a: {}, shared_mob_minion_b_a: {}, shared_mob_minion_c_a: {}, shared_mob_minion_d_a: {},
  shared_mob_orcshieldbearer_a: {}, shared_mob_orclegionary_a: {}, shared_mob_orcironguard_a: {}, shared_mob_orcchainbrute_a: {},
  skeleton_rogue: { man: true, clips: MAN }, skeleton_mage: { man: true, clips: MAN }, adv_knight: { man: true, clips: MAN, keep: /^(1H_Sword|Knight_)/ },
  shared_boss_warlord_ironclad: { man: true, clips: ["Idle", "Idle_Combat", "Walking", "Running", "Hit_A", "Death_A", "Attack", "Axe_Spin_Attack"] },
};
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const MOST = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], s = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
}

const scratch = mkdtempSync(join(tmpdir(), "foes-"));
mkdirSync(join(game, "art/foes"), { recursive: true });
for (const [name, want] of Object.entries(BODIES)) {
  const file = readFileSync(join(from, name + ".glb"));
  const size = file.readUInt32LE(12), g = JSON.parse(file.subarray(20, 20 + size)), bin = file.subarray(28 + size);
  const views = g.bufferViews.map((v) => {
    const m = v.extensions?.EXT_meshopt_compression;
    if (!m) return { bytes: Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)), stride: v.byteStride };
    const out = new Uint8Array(m.count * m.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, new Uint8Array(bin.subarray(m.byteOffset ?? 0, (m.byteOffset ?? 0) + m.byteLength)), m.mode, m.filter);
    return { bytes: Buffer.from(out), stride: m.byteStride };
  });
  /** An accessor's numbers, plain. */
  const read = (i) => {
    const a = g.accessors[i], w = WIDE[a.type], T = TYPES[a.componentType], v = views[a.bufferView], step = v.stride || w * T.BYTES_PER_ELEMENT;
    const dv = new DataView(v.bytes.buffer, v.bytes.byteOffset, v.bytes.byteLength), get = { 5120: "getInt8", 5121: "getUint8", 5122: "getInt16", 5123: "getUint16", 5125: "getUint32", 5126: "getFloat32" }[a.componentType];
    const out = new Array(a.count * w);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) {
      const n = dv[get]((a.byteOffset ?? 0) + k * step + c * T.BYTES_PER_ELEMENT, true);
      out[k * w + c] = a.normalized ? Math.max(-1, n / MOST[a.componentType]) : n;
    }
    return out;
  };

  const chunks = [], bufferViews = [], accessors = [], done = new Map();
  let end = 0;
  const lay = (bytes) => { const pad = (4 - (bytes.length % 4)) % 4; bufferViews.push({ buffer: 0, byteOffset: end, byteLength: bytes.length }); chunks.push(bytes, Buffer.alloc(pad)); end += bytes.length + pad; return bufferViews.length - 1; };
  const put = (i, whole = false) => {
    if (done.has(i)) return done.get(i);
    const a = g.accessors[i], n = read(i), type = whole ? (Math.max(...n.slice(0, 65536)) > 65535 || a.componentType === 5125 ? 5125 : 5123) : 5126, w = WIDE[a.type];
    const T = TYPES[type], out = { bufferView: lay(Buffer.from(T.from(n).buffer)), componentType: type, count: a.count, type: a.type };
    out.min = Array.from({ length: w }, (_, c) => Infinity); out.max = out.min.map(() => -Infinity);
    for (let k = 0; k < n.length; k++) { const f = type === 5126 ? Math.fround(n[k]) : n[k]; out.min[k % w] = Math.min(out.min[k % w], f); out.max[k % w] = Math.max(out.max[k % w], f); }
    accessors.push(out); done.set(i, accessors.length - 1);
    return accessors.length - 1;
  };

  // loose pieces nobody wears here: what hangs in a stock hero's hands
  if (want.keep) for (const n of g.nodes) if (n.mesh !== undefined && !want.keep.test(n.name ?? "")) { delete n.mesh; delete n.skin; }

  // how tall it stands, as its bones lie before any clip
  const world = [];
  const walk = (i, up) => { world[i] = mul(up, local(g.nodes[i])); for (const c of g.nodes[i].children ?? []) walk(c, world[i]); };
  const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], roots = g.scenes[g.scene ?? 0].nodes;
  for (const r of roots) walk(r, ONE);
  let low = Infinity, high = -Infinity;
  g.nodes.forEach((n, i) => {
    if (n.mesh === undefined || !world[i]) return;
    const skin = n.skin === undefined ? null : g.skins[n.skin], binds = skin && read(skin.inverseBindMatrices);
    const bones = skin?.joints.map((j, k) => mul(world[j], binds.slice(k * 16, k * 16 + 16)));
    for (const p of g.meshes[n.mesh].primitives) {
      const at = read(p.attributes.POSITION), js = skin && read(p.attributes.JOINTS_0), ws = skin && read(p.attributes.WEIGHTS_0);
      for (let v = 0; v < at.length / 3; v++) {
        const y = (m) => m[1] * at[v * 3] + m[5] * at[v * 3 + 1] + m[9] * at[v * 3 + 2] + m[13];
        let h = 0;
        if (skin) for (let k = 0; k < 4; k++) h += ws[v * 4 + k] ? ws[v * 4 + k] * y(bones[js[v * 4 + k]]) : 0; else h = y(world[i]);
        low = Math.min(low, h); high = Math.max(high, h);
      }
    }
  });
  const gob = /minion|orc/.test(name), tall = want.man ? PERSON : high - Math.min(0, low);

  let triangles = 0;
  const used = new Set(g.nodes.filter((n) => n.mesh !== undefined).map((n) => n.mesh));
  g.meshes = g.meshes.map((m, i) => !used.has(i) ? null : { name: m.name, primitives: m.primitives.map((p) => {
    triangles += g.accessors[p.indices].count / 3;
    const attributes = {};
    for (const [k, a] of Object.entries(p.attributes)) if (/^(POSITION|NORMAL|TANGENT|TEXCOORD_0|COLOR_0|JOINTS_0|WEIGHTS_0)$/.test(k)) attributes[k] = put(a, k === "JOINTS_0");
    return { attributes, indices: put(p.indices, true), material: p.material, mode: p.mode };
  }) });
  const left = []; g.meshes.forEach((m, i) => { if (m) left[i] = left.filter((x) => x !== undefined).length; });
  for (const n of g.nodes) if (n.mesh !== undefined) n.mesh = left[n.mesh];
  g.meshes = g.meshes.filter(Boolean);
  for (const s of g.skins ?? []) s.inverseBindMatrices = put(s.inverseBindMatrices);
  g.animations = (g.animations ?? []).filter((a) => !want.clips || want.clips.includes(a.name)).map((a) => ({ name: a.name, channels: a.channels, samplers: a.samplers.map((s) => ({ ...s, input: put(s.input), output: put(s.output) })) }));

  g.images = (g.images ?? []).map((m, i) => {
    let bytes = views[m.bufferView].bytes, mimeType = m.mimeType;
    const picture = "coat" + (i || "");
    if (mimeType !== "image/webp") {
      const a = join(scratch, "in." + mimeType.split("/")[1]), b = join(scratch, "out.webp");
      writeFileSync(a, bytes);
      execFileSync(process.env.GODOT ?? "godot", ["--headless", "-s", join(here, "picture.gd"), "--", a, b], { cwd: scratch, stdio: ["ignore", "ignore", "inherit"] });
      bytes = readFileSync(b); mimeType = "image/webp";
    }
    return { name: picture, bufferView: lay(bytes), mimeType };
  });
  g.textures = (g.textures ?? []).map((t) => { const source = t.source ?? Object.values(t.extensions)[0].source; return { sampler: t.sampler, extensions: { EXT_texture_webp: { source } } }; });
  g.nodes.push({ name: "Stand", children: roots, scale: [1 / tall, 1 / tall, 1 / tall], translation: [0, gob ? -low / tall : 0, 0] });
  g.scenes = [{ name, nodes: [g.nodes.length - 1] }]; g.scene = 0;
  for (const m of g.materials ?? []) for (const k of Object.keys(m.extensions ?? {})) if (k !== "KHR_materials_emissive_strength") delete m.extensions[k];
  g.extensionsUsed = g.images.length ? ["EXT_texture_webp", "KHR_texture_transform"] : []; g.extensionsRequired = g.images.length ? ["EXT_texture_webp"] : [];
  const body = Buffer.concat(chunks);
  Object.assign(g, { accessors, bufferViews, buffers: [{ byteLength: body.length }] });
  let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write("glTF"); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + body.length, 8); head.writeUInt32LE(json.length, 12); head.write("JSON", 16);
  mid.writeUInt32LE(body.length, 0); mid.write("BIN\0", 4);
  writeFileSync(join(game, "art/foes", name + ".glb"), Buffer.concat([head, json, mid, body]));
  console.log(name, triangles, "triangles", tall.toFixed(3), "m", low.toFixed(3), Math.round((json.length + body.length) / 1024), "KB", g.animations.map((a) => a.name).join(","), "|", g.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name).join(","));
}
rmSync(scratch, { recursive: true });
