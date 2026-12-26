#!/usr/bin/env node
// Lists what the Godot game's pack really holds, from the pack itself (Godot is the primary game, Xbox first).
//   node tools/xbox-bundle/manifest.mjs <Veyrmarch.pck> --source <native-godot of the same commit> --name <commit>
//        [--over <older .pck>] > Docs/programme/XBOX-BUNDLE.md
// Read only, no dependencies. It reports and never passes or fails a package: that is xbox/validate's work.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

/** Every file of a Godot 4 pack: name, bytes, and whether its bytes match the checksum the pack gives for them. */
export function readPack(buf) {
  if (buf.toString("latin1", 0, 4) !== "GDPC") throw new Error("not a Godot pack");
  const format = buf.readUInt32LE(4), flags = buf.readUInt32LE(20);
  if (flags & 1) throw new Error("the pack's list is encrypted");
  const base = flags & 2 ? Number(buf.readBigUInt64LE(24)) : 0;
  let at = format >= 3 ? Number(buf.readBigUInt64LE(32)) : 96;
  const files = new Map(), count = buf.readUInt32LE(at);
  at += 4;
  for (let i = 0; i < count; i++) {
    const n = buf.readUInt32LE(at), name = buf.toString("utf8", at + 4, at + 4 + n).replace(/\0+$/, "").replace("res://", "");
    at += 4 + n;
    const start = base + Number(buf.readBigUInt64LE(at)), size = Number(buf.readBigUInt64LE(at + 8)), md5 = buf.toString("hex", at + 16, at + 32);
    files.set(name, { size, md5, whole: createHash("md5").update(buf.subarray(start, start + size)).digest("hex") === md5 });
    at += 36;
  }
  return { engine: [8, 12, 16].map((o) => buf.readUInt32LE(o)).join("."), bytes: buf.length, files };
}

const ASSET = /\.(glb|gltf|res|tres|webp|png|jpg|svg|exr|hdr|ogg|wav|mp3|woff2|ttf|otf)$/;
const stem = (p) => p.replace(/\.[^.]+$/, "");
const folder = (p) => p.split("/").slice(0, 2).join("/");

/** Sources on one side, the pack on the other. An imported file is packed under the MD5 of its path. */
export function trace(files, sources) {
  const seen = new Set(), rows = [];
  const take = (name) => { seen.add(name); return files.get(name)?.size ?? 0; };
  const imported = new Map();
  for (const name of files.keys()) {
    const m = /^\.godot\/imported\/.+-([0-9a-f]{32})\./.exec(name);
    if (m) imported.set(m[1], [...(imported.get(m[1]) ?? []), name]);
  }
  for (const source of sources) {
    const made = imported.get(createHash("md5").update("res://" + source).digest("hex")) ?? [];
    const names = [source, source + ".import", source + ".remap", source.replace(/\.gd$/, ".gdc"), ...made].filter((n, i, a) => files.has(n) && a.indexOf(n) === i);
    rows.push({ source, packed: names.reduce((s, n) => s + take(n), 0), there: names.some((n) => n !== source + ".import") });
  }
  return { rows, untraced: [...files.keys()].filter((n) => !seen.has(n)) };
}

/** Where an asset's maker and licence are written: a model's own record, or the page that names its folder. */
export function record(source, models, page) {
  if (models.some((m) => source === m || source.startsWith(stem(m) + "_"))) return "data/models.json";
  const [top, sub] = source.split("/");
  if (!sub) return page.includes("`" + source + "`") ? "ASSETS.md" : "";
  return page.includes(`${top}/${sub}/`) || page.includes("`" + sub + "/") ? "ASSETS.md" : "";
}

function walk(root, dir = "") {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const p = dir ? `${dir}/${e.name}` : e.name;
    return e.isDirectory() ? walk(root, p) : /\.(import|uid)$/.test(p) ? [] : [p];
  });
}
const mb = (n) => (n / 1e6).toFixed(1);

export function report({ pack, sources, models, page, presets, name, over }) {
  const { rows, untraced } = trace(pack.files, sources);
  const assets = rows.filter((r) => ASSET.test(r.source) && r.source !== "audio/bus_layout.tres" && // sound settings, nobody's art
     !/^(tests|tools)\//.test(r.source));
  const groups = new Map();
  for (const r of assets.filter((r) => r.there)) {
    const g = groups.get(folder(r.source)) ?? { n: 0, size: 0, records: new Set(), none: [] };
    const where = record(r.source, models, page);
    g.n++; g.size += r.packed;
    where ? g.records.add(where) : g.none.push(r.source);
    groups.set(folder(r.source), g);
  }
  const held = new Set((/^exclude_filter="([^"]*)"/m.exec(presets)?.[1] ?? "").split(",").map((s) => s.trim()));
  const out = assets.filter((r) => !r.there), broken = [...pack.files].filter(([, f]) => !f.whole).map(([n]) => n);
  const total = assets.reduce((s, r) => s + r.packed, 0), none = [...groups.values()].flatMap((g) => g.none);
  const lines = [
    `### ${name}`, "",
    `Godot ${pack.engine}. ${pack.files.size} files, ${mb(pack.bytes)} MB; ${mb(total)} MB of it is art and sound. Damaged files: ${broken.length ? broken.join(", ") : "none"}.`, "",
    "| Folder | Files | MB packed | Maker and licence written in |", "| --- | --- | --- | --- |",
    ...[...groups].sort((a, b) => b[1].size - a[1].size).map(([k, g]) => `| \`${k}\` | ${g.n} | ${mb(g.size)} | ${[...g.records].join(", ") || "**nowhere**"}${g.none.length && g.records.size ? `; **${g.none.length} nowhere**` : ""} |`), "",
    `- Assets with no maker or licence written: ${none.length ? none.map((n) => `\`${n}\``).join(", ") : "none"}.`,
    `- In the source and left out: ${out.length}, of which ${out.filter((r) => held.has(r.source)).length} are held in \`export_presets.cfg\`. The rest: ${out.filter((r) => !held.has(r.source)).map((r) => `\`${r.source}\``).join(", ") || "none"}.`,
    `- In the pack with no source file (Godot's own output): ${untraced.map((n) => `\`${basename(n).replace(/export-[0-9a-f]{32}-/, "")}\``).join(", ") || "none"}.`,
    `- Largest: ${[...assets].sort((a, b) => b.packed - a.packed).slice(0, 5).map((r) => `\`${r.source}\` ${mb(r.packed)}`).join(", ")}.`,
  ];
  if (over) {
    const grown = [...pack.files].filter(([n]) => !over.files.has(n)), gone = [...over.files.keys()].filter((n) => !pack.files.has(n));
    lines.push(`- Against the older pack: ${mb(pack.bytes - over.bytes)} MB more, ${grown.length} new files, ${gone.length} gone.`);
  }
  return lines.join("\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf("--" + k); return i < 0 ? "" : args[i + 1]; };
  const root = opt("source"), read = (f) => existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : "";
  if (!args[0] || !root) { console.error("give the pack and --source <native-godot>"); process.exit(2); }
  process.stdout.write(report({
    pack: readPack(readFileSync(args[0])), over: opt("over") && readPack(readFileSync(opt("over"))), sources: walk(root), name: opt("name") || basename(args[0]),
    models: JSON.parse(read("data/models.json") || "[]").map((m) => m.file.replace("res://", "")), page: read("ASSETS.md"), presets: read("export_presets.cfg"),
  }));
}
