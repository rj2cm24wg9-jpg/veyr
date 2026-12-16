// Asset gate. P0-04: every file under web/public has a row in Docs/art/ASSET_REGISTER.csv, every row a file, and every
// dependency an accepted licence. GX-A05 adds, per file: the right to deliver it in a browser game (web_delivery_ok),
// the triangle and texture limits of its class, LODs, KTX2 textures, naming and format.
// The rules are described in Docs/art/ASSET_GATE.md. A file may fail a rule only if Docs/art/ASSET_GATE_EXCEPTIONS.json
// lists it for that rule with the hash of its content, so a replaced or new file is never covered.
//   node scripts/check-assets.mjs                 the repository
//   node scripts/check-assets.mjs --root <dir>    a fixture: <dir>/public, ASSET_REGISTER.csv, ASSET_GATE_EXCEPTIONS.json, DECISIONS.md
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { attachChecks, deepGlb, rigChecks } from "./lib/glb-deep.mjs";

// Triangle limits are the LOD0 ceilings of AAA_ASSET_REPLACEMENT_AND_PRODUCTION_PLAN.md §7; textures are 2k at most (same table).
const EDGE = 2048;
const model = (tris) => ({ kind: "model", ext: [".glb"], tris, edge: EDGE });
export const CLASSES = {
  hero_character: model(16000), npc: model(12000), creature: model(12000), boss: model(35000),
  kit_piece: model(1500), hero_prop: model(3000), rock: model(5000), tree: model(10000),
  impostor: { kind: "impostor", ext: [".glb", ".ktx2"], edge: EDGE },
  texture: { kind: "texture", ext: [".ktx2"], edge: EDGE },
  ui_art: { kind: "image", ext: [".webp", ".png", ".jpg", ".jpeg", ".avif", ".svg"], edge: EDGE },
  app_icon: { kind: "image", ext: [".png", ".svg", ".ico"], edge: EDGE },
  audio: { kind: "file", ext: [".mp3", ".ogg", ".opus", ".m4a", ".wav"] },
  app_file: { kind: "file", ext: [".webmanifest", ".js", ".json", ".txt", ".xml"] },
};
export const REGIONS = ["over", "castle", "kingdom", "hunt", "kennel", "mire", "keep", "waste", "citadel", "shared"];
// licences under which web_delivery_ok may be "yes" without a letter from the licensor
const OWN_RIGHTS = new Set(["CC0-1.0", "project", "owned-commission"]);
const EXCEPTABLE = new Set(["rights", "budget", "lod", "ktx2", "naming", "pivot", "scale", "uv", "material", "rig", "attach"]);
// Licences that can never ship in a commercial browser game, whatever a letter says: non-commercial, no-derivatives, copyleft.
// Any other licence is judged by the rights rule (CC0 and project/commissioned work are "yes"; the rest need a confirmation on file).
const FORBIDDEN_LICENCE = /(^|[-_ ])(NC|ND|SA)([-_ ]|\d|$)|non-?commercial|no-?deriv|personal use|editorial|share-?alike|\bA?GPL/i;
const NEEDS_CREDIT = (l) => l.startsWith("CC-BY") || l === "QAL-1.0";
// is the file named in the credits text, by its name or by a `models/animal_*.glb` style pattern?
export function credited(path, text) {
  // a LOD or impostor is credited by the model it is derived from
  const name = path.split("/").pop().replace(/_(lod[0-2]|impostor)(?=\.)/, "");
  if (new RegExp(`(^|[^A-Za-z0-9_])${name.replace(/\./g, "\\.")}($|[^A-Za-z0-9_.])`).test(text)) return true;
  return [...text.matchAll(/`([^`\s]*\*[^`\s]*)`/g)].some(([, g]) => new RegExp(`^(web/public/)?${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`).test(path) || new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`).test(`web/public/${path}`));
}
const PIVOT_TOLERANCE = 0.05; // metres
const SIZE_RANGE = [0.05, 100]; // metres; outside it the export is almost certainly not in metres

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() ?? [];
  return rows.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

// width and height of a PNG, WebP, JPEG, KTX2, AVIF or ICO image (the largest image in the file); null for anything else
export function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 28 && b.toString("latin1", 1, 7) === "KTX 20") return [b.readUInt32LE(20), b.readUInt32LE(24)];
  if (b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const fourcc = b.toString("latin1", 12, 16);
    if (fourcc === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (fourcc === "VP8L") { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
    if (fourcc === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  if (b.length > 6 && b.readUInt32LE(0) === 0x00010000) {
    let w = 0, h = 0;
    for (let i = 0, n = b.readUInt16LE(4); i < n && 22 + i * 16 <= b.length; i++) { w = Math.max(w, b[6 + i * 16] || 256); h = Math.max(h, b[7 + i * 16] || 256); }
    return w ? [w, h] : null;
  }
  if (b.length > 12 && b.toString("latin1", 4, 8) === "ftyp" && /avif|avis/.test(b.toString("latin1", 8, Math.min(b.length, b.readUInt32BE(0))))) {
    let w = 0, h = 0;
    for (let i = b.indexOf("ispe", 0, "latin1"); i >= 0 && i + 16 <= b.length; i = b.indexOf("ispe", i + 4, "latin1")) { w = Math.max(w, b.readUInt32BE(i + 8)); h = Math.max(h, b.readUInt32BE(i + 12)); }
    return w ? [w, h] : null;
  }
  return null;
}

const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
// KHR_mesh_quantization stores POSITION accessors as normalized integer values. Bounds in the
// JSON are therefore encoded component ranges, not metres; decode them before applying node TRS.
const normalisedBound = (v, a) => {
  if (!a.normalized) return v;
  const signed = a.componentType === 5120 || a.componentType === 5122;
  const max = a.componentType === 5120 ? 127 : a.componentType === 5121 ? 255 : a.componentType === 5122 ? 32767 : 65535;
  return signed ? Math.max(-1, v / max) : v / max;
};
const local = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};

// Triangles as drawn (a mesh used by several nodes counts once per node), embedded images and, for unskinned files,
// the world-space bounds of a .glb. Bounds are null when they cannot be known exactly (see `walk`).
export function readGlb(b) {
  if (b.length < 20 || b.toString("latin1", 0, 4) !== "glTF" || b.readUInt32LE(4) !== 2) throw new Error("not a glTF 2 binary");
  if (b.readUInt32LE(8) !== b.length) throw new Error(`header says ${b.readUInt32LE(8)} bytes, file has ${b.length}: truncated or padded`);
  const jsonLen = b.readUInt32LE(12);
  const j = JSON.parse(b.toString("utf8", 20, 20 + jsonLen));
  const bin = b.length > 28 + jsonLen ? b.subarray(28 + jsonLen) : Buffer.alloc(0);
  const embedded = (v) => v && (v.buffer ?? 0) === 0 && !j.buffers?.[0]?.uri;
  for (const v of j.bufferViews ?? []) if (embedded(v) && (v.byteOffset ?? 0) + v.byteLength > bin.length) throw new Error("a buffer view runs past the end of the binary chunk: data is missing");
  const uses = new Map();
  for (const n of j.nodes ?? []) if (n.mesh !== undefined) uses.set(n.mesh, (uses.get(n.mesh) ?? 0) + 1);
  let tris = 0;
  (j.meshes ?? []).forEach((m, i) => {
    for (const p of m.primitives ?? []) {
      const n = j.accessors?.[p.indices ?? p.attributes?.POSITION]?.count ?? 0, mode = p.mode ?? 4;
      tris += (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0) * Math.max(1, uses.get(i) ?? 0);
    }
  });
  const images = (j.images ?? []).map((im) => {
    const v = j.bufferViews?.[im.bufferView];
    const bytes = v ? bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) : null;
    return { mime: im.mimeType ?? (im.uri ? `external ${im.uri}` : "unknown"), size: bytes ? imageSize(bytes) : null };
  });
  let bounds = null;
  if (!(j.skins ?? []).length) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let exact = true;
    const add = (w, v) => { for (let r = 0; r < 3; r++) { const x = w[r] * v[0] + w[4 + r] * v[1] + w[8 + r] * v[2] + w[12 + r]; lo[r] = Math.min(lo[r], x); hi[r] = Math.max(hi[r], x); } };
    // The vertices themselves when they are stored as plain floats. Otherwise the corners of the accessor's box, which
    // are exact only under an axis-aligned transform: a rotated box has corners where there is no geometry.
    const walk = (i, parent) => {
      const n = j.nodes[i], w = mul(parent, local(n));
      for (const p of j.meshes?.[n.mesh]?.primitives ?? []) {
        const a = j.accessors?.[p.attributes?.POSITION];
        if (!a) continue;
        const v = j.bufferViews?.[a.bufferView], stride = v?.byteStride ?? 12, at = (v?.byteOffset ?? 0) + (a.byteOffset ?? 0);
        if (embedded(v) && !v.extensions && !a.sparse && a.componentType === 5126 && a.count && at + (a.count - 1) * stride + 12 <= bin.length) {
          for (let k = 0; k < a.count; k++) add(w, [0, 4, 8].map((o) => bin.readFloatLE(at + k * stride + o)));
        } else if (a.min && a.max) {
          if ([0, 1, 2].some((c) => [0, 1, 2].filter((r) => Math.abs(w[c * 4 + r]) > 1e-6).length > 1)) exact = false;
          const mn = a.min.map((v) => normalisedBound(v, a)), mx = a.max.map((v) => normalisedBound(v, a));
          for (let c = 0; c < 8; c++) add(w, [c & 1 ? mx[0] : mn[0], c & 2 ? mx[1] : mn[1], c & 4 ? mx[2] : mn[2]]);
        }
      }
      for (const c of n.children ?? []) walk(c, w);
    };
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (const r of j.scenes?.[j.scene ?? 0]?.nodes ?? []) walk(r, I);
    if (exact && Number.isFinite(lo[0])) bounds = { lo, hi };
  }
  return { tris, images, bounds, json: j };
}

const walkDir = (d, base = d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDir(join(d, e.name), base) : [relative(base, join(d, e.name)).split("\\").join("/")]));
const LOD = /_(lod[0-2]|impostor)$/;
const stem = (p) => p.slice(0, p.length - extname(p).length);
const family = (p) => stem(p).replace(LOD, "");
const lodOf = (p) => stem(p).match(LOD)?.[1] ?? "lod0";

/** Returns { errors: [{rule, path, msg}], excepted: [{rule, path, msg}], files, rows }. `errors` is what fails the gate. */
export function checkAssets({ publicDir, registerPath, exceptionsPath, decisionsPath, repoRoot }) {
  const found = [];
  const fail = (rule, path, msg) => found.push({ rule, path, msg });
  const rows = parseCsv(readFileSync(registerPath, "utf8"));
  const files = new Set(walkDir(publicDir));
  const byPath = new Map();
  for (const r of rows) { if (byPath.has(r.path)) fail("register", r.path, "registered twice"); byPath.set(r.path, r); }
  for (const f of files) if (!byPath.has(f)) fail("register", f, "unregistered asset: no row in the asset register");
  const glb = new Map();
  const creditsText = ["CREDITS.md", "THIRD_PARTY_NOTICES.md"].map((f) => join(repoRoot, f)).filter(existsSync).map((f) => readFileSync(f, "utf8")).join("\n");
  const bytes = new Map();
  const models = new Map();

  for (const [p, r] of byPath) {
    if (!files.has(p)) { fail("register", p, "registered but absent from web/public"); continue; }
    const data = readFileSync(join(publicDir, p));
    bytes.set(p, data);
    if (!r.source_url || !r.licence) fail("register", p, "row without source or licence");
    const cls = CLASSES[r.class];
    if (!cls) { fail("register", p, `class "${r.class ?? ""}" is not one of ${Object.keys(CLASSES).join(", ")}`); continue; }
    const ext = extname(p);
    const formatOk = cls.ext.includes(ext);
    if (!formatOk) fail("register", p, `format ${ext || "(none)"} is not allowed for class ${r.class} (${cls.ext.join(", ")})`);

    // the licence is not a restricted one, and a licence that requires credit is credited
    if (FORBIDDEN_LICENCE.test(r.licence ?? ""))
      fail("licence", p, `licence "${r.licence}" restricts commercial use, derivatives or sharing: the file cannot ship in the game`);
    else if (NEEDS_CREDIT(r.licence ?? "") && !credited(p, creditsText))
      fail("licence", p, `${r.licence} requires attribution, but neither CREDITS.md nor THIRD_PARTY_NOTICES.md names this file`);

    // the right to ship the file to a browser
    const ok = r.web_delivery_ok;
    if (ok === "yes") {
      if (!OWN_RIGHTS.has(r.licence)) fail("rights", p, `web_delivery_ok "yes" needs licence ${[...OWN_RIGHTS].join(", ")}; "${r.licence}" needs "confirmed" with rights_evidence`);
      else if (r.licence === "CC0-1.0" && !/^https?:\/\/\S+$/.test(r.source_url)) fail("rights", p, "CC0 asset without a source URL");
    } else if (ok === "confirmed") {
      const e = r.rights_evidence && join(repoRoot, r.rights_evidence);
      if (!e || !existsSync(e) || !statSync(e).isFile() || !statSync(e).size) fail("rights", p, `web_delivery_ok "confirmed" needs rights_evidence naming a file in the repository (got "${r.rights_evidence ?? ""}")`);
    } else fail("rights", p, `web_delivery_ok is "${ok ?? ""}", not yes or confirmed: no confirmed right to deliver this file in a browser game`);

    const threeD = cls.kind === "model" || cls.kind === "impostor" || cls.kind === "texture";
    if (threeD && !new RegExp(`^(${REGIONS.join("|")})(_[a-z0-9]+){3,}$`).test(family(p).split("/").pop()))
      fail("naming", p, `name is not region_family_name_variant (lower case; region one of ${REGIONS.join(", ")})`);

    if (ext === ".glb") {
      let g;
      try { g = readGlb(data); } catch (e) { fail("register", p, `unreadable .glb: ${e.message}`); continue; }
      glb.set(p, g);
      for (const f of deepGlb({ json: g.json, bounds: g.bounds, cls: r.class, path: p })) fail(f.rule, p, f.msg);
      models.set(p, { cls: r.class, bounds: g.bounds, skinned: (g.json.skins ?? []).length > 0, joints: (g.json.skins ?? []).flatMap((s) => s.joints.map((n) => g.json.nodes[n]?.name ?? "")), clips: (g.json.animations ?? []).length,
        isLibrary: (g.json.animations ?? []).length > 0 && !(g.json.nodes ?? []).some((n) => n.mesh !== undefined),
        targets: [...new Set((g.json.animations ?? []).flatMap((a) => a.channels.map((c) => g.json.nodes[c.target.node]?.name ?? "")))] });
      if (cls.tris && lodOf(p) === "lod0" && g.tris > cls.tris) fail("budget", p, `${g.tris} triangles, over the ${cls.tris} allowed for class ${r.class}`);
      for (const im of g.images) {
        if (im.mime !== "image/ktx2") fail("ktx2", p, `embedded texture is ${im.mime}, not KTX2`);
        if (im.size && Math.max(...im.size) > cls.edge) fail("budget", p, `embedded texture ${im.size.join("x")}, over ${cls.edge} px`);
      }
      if (cls.kind === "model" && g.bounds) {
        const { lo, hi } = g.bounds, size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
        if (Math.abs(lo[1]) > PIVOT_TOLERANCE) fail("pivot", p, `lowest point is at y = ${lo[1].toFixed(3)} m; the pivot must be at the base (within ${PIVOT_TOLERANCE} m)`);
        if (size < SIZE_RANGE[0] || size > SIZE_RANGE[1]) fail("pivot", p, `largest extent ${size.toPrecision(3)} m is outside ${SIZE_RANGE.join("–")} m; export in metres`);
      }
    } else if (formatOk && cls.edge && ext !== ".svg") {
      const size = imageSize(data);
      if (ext === ".ktx2" && data.toString("latin1", 1, 7) !== "KTX 20") fail("ktx2", p, "not a KTX2 file");
      else if (!size) fail("register", p, "image size could not be read");
      else if (Math.max(...size) > cls.edge) fail("budget", p, `${size.join("x")} px, over the ${cls.edge} px allowed for class ${r.class}`);
    }

    if (cls.kind === "model") {
      if (r.placement !== "far" && r.placement !== "near") fail("lod", p, `placement is "${r.placement ?? ""}"; a model is "far" (seen beyond 40 m: 3 LODs and an impostor) or "near"`);
      else if (r.class === "tree" && r.placement !== "far") fail("lod", p, "a tree is always placed far: placement must be far");
    }
  }

  for (const f of [...attachChecks(models), ...rigChecks(models)]) fail(f.rule, f.path, f.msg);

  // LOD chains: a far-placed model needs _lod0 (or no suffix), _lod1, _lod2 and _impostor beside it, each lighter than the last
  for (const [p, r] of byPath) {
    const kind = CLASSES[r.class]?.kind;
    if (!files.has(p) || (kind !== "model" && kind !== "impostor")) continue;
    if (lodOf(p) !== "lod0" || kind === "impostor") {
      if (![...files].some((f) => f !== p && family(f) === family(p) && lodOf(f) === "lod0" && extname(f) === ".glb")) fail("lod", p, `no LOD0 model (${family(p).split("/").pop()}.glb or _lod0.glb) beside it`);
      continue;
    }
    if (r.placement !== "far") continue;
    const sib = (s) => [...files].find((f) => f !== p && family(f) === family(p) && lodOf(f) === s && stem(f).endsWith(`_${s}`) && (s === "impostor" ? CLASSES.impostor.ext.includes(extname(f)) : extname(f) === ".glb"));
    const chain = [p, sib("lod1"), sib("lod2")];
    const missing = ["lod1", "lod2", "impostor"].filter((s) => !sib(s));
    if (missing.length) fail("lod", p, `placed far but missing ${missing.map((s) => `${family(p).split("/").pop()}_${s}`).join(", ")}`);
    for (let i = 1; i < 3; i++) if (glb.get(chain[i]) && glb.get(chain[i - 1]) && glb.get(chain[i]).tris >= glb.get(chain[i - 1]).tris)
      fail("lod", chain[i], `LOD${i} has ${glb.get(chain[i]).tris} triangles, not fewer than LOD${i - 1} (${glb.get(chain[i - 1]).tris})`);
    const imp = sib("impostor");
    if (imp && glb.get(imp) && glb.get(chain[2]) && glb.get(imp).tris >= glb.get(chain[2]).tris) fail("lod", imp, "impostor is not lighter than LOD2");
  }

  // exceptions: per file and rule, pinned to the file's hash; a rights exception needs an owner decision that is still open
  const exceptions = existsSync(exceptionsPath) ? JSON.parse(readFileSync(exceptionsPath, "utf8")).exceptions ?? [] : [];
  const open = new Set([...(existsSync(decisionsPath) ? readFileSync(decisionsPath, "utf8") : "").matchAll(/^\| (D\d+) \|(.*)\|$/gm)].filter((m) => m[2].split("|")[3]?.trim() === "open").map((m) => m[1]));
  const waived = new Set();
  for (const x of exceptions) {
    const where = x.path ?? "(exception without path)";
    const bad = (msg) => fail("exception", where, msg);
    if (!bytes.has(x.path)) { bad("exception for a file that is not a registered asset"); continue; }
    if (!String(x.reason ?? "").trim()) { bad("exception without a reason"); continue; }
    if (createHash("sha256").update(bytes.get(x.path)).digest("hex") !== x.sha256) { bad("file content differs from the exception's sha256: the exception does not cover a changed file"); continue; }
    for (const rule of x.rules ?? []) {
      if (!EXCEPTABLE.has(rule)) bad(`rule "${rule}" cannot be excepted`);
      else if (rule === "rights" && !open.has(x.decision)) bad(`a rights exception must cite an open owner decision; "${x.decision ?? ""}" is not open in DECISIONS.md`);
      else if (!found.some((f) => f.path === x.path && f.rule === rule)) bad(`stale exception: the file passes rule "${rule}"; remove it`);
      else waived.add(`${x.path}\n${rule}`);
    }
  }
  const excepted = found.filter((f) => waived.has(`${f.path}\n${f.rule}`));
  return { errors: found.filter((f) => !waived.has(`${f.path}\n${f.rule}`)), excepted, files: files.size, rows: rows.length };
}

// every package in the lockfile states a licence, and it is one already accepted in THIRD_PARTY_NOTICES.md
function checkDependencies(web) {
  const OK = new Set(["MIT", "ISC", "0BSD", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "OFL-1.1", "MPL-2.0", "CC-BY-4.0", "CC0-1.0"]);
  const lock = JSON.parse(readFileSync(join(web, "package-lock.json"), "utf8")).packages;
  let unlicensed = 0;
  const counts = {};
  for (const [path, v] of Object.entries(lock)) {
    if (!path) continue;
    let lic = v.license;
    if (!lic) try { lic = JSON.parse(readFileSync(join(web, path, "package.json"), "utf8")).license; } catch { /* not installed on this platform */ }
    if (!lic && v.optional) continue;
    const parts = String(lic ?? "").replace(/[()]/g, "").split(/ OR | AND /);
    if (!lic || !parts.some((x) => OK.has(x))) { console.error(`dependency licence not accepted: ${path} (${lic ?? "none stated"})`); unlicensed++; }
    counts[lic] = (counts[lic] ?? 0) + 1;
  }
  console.log("dependency licences:", Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(", "));
  return unlicensed;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const web = join(dirname(fileURLToPath(import.meta.url)), "..");
  const i = process.argv.indexOf("--root");
  const root = i > 0 ? process.argv[i + 1] : null;
  const repo = join(web, "..");
  const r = checkAssets(root
    ? { publicDir: join(root, "public"), registerPath: join(root, "ASSET_REGISTER.csv"), exceptionsPath: join(root, "ASSET_GATE_EXCEPTIONS.json"), decisionsPath: join(root, "DECISIONS.md"), repoRoot: root }
    : { publicDir: join(web, "public"), registerPath: join(repo, "Docs", "art", "ASSET_REGISTER.csv"), exceptionsPath: join(repo, "Docs", "art", "ASSET_GATE_EXCEPTIONS.json"), decisionsPath: join(repo, "Docs", "programme", "DECISIONS.md"), repoRoot: repo });
  for (const e of r.errors) console.error(`[${e.rule}] ${e.path}: ${e.msg}`);
  console.log(`${r.files} files, ${r.rows} registered, ${r.errors.length} failures`);
  const waivedFiles = [...new Set(r.excepted.map((e) => e.path))];
  if (waivedFiles.length) {
    console.log(`${waivedFiles.length} files pass only by a listed exception (ASSET_GATE_EXCEPTIONS.json):`);
    for (const f of waivedFiles) console.log(`  ${f}: ${[...new Set(r.excepted.filter((e) => e.path === f).map((e) => e.rule))].join(", ")}`);
  }
  const unlicensed = root ? 0 : checkDependencies(web);
  process.exit(r.errors.length || unlicensed ? 1 : 0);
}
