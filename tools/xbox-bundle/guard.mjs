#!/usr/bin/env node
// Fails a Godot pack that holds anything in held.json: parts the owner has said must not ship while their licence is open.
//   node tools/xbox-bundle/guard.mjs <Veyrmarch.pck>...        from a package: unzip -p <file>.msix Veyrmarch.pck > game.pck
// Exit 0: nothing held. 1: held parts, or a damaged pack. 2: could not be read, which is never a pass.
// A held file is known by its path, and by its bytes in case it was moved or renamed. A body dressed anew under its old name
// fails until the hold's "remade" names it and says what it wears now, its licence and the commit; the old bytes fail even then.
// xbox/validate/native-baseline.json keeps the same list: change both. The held recordings are xbox/validate's check.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readPack } from "./manifest.mjs";

/** The holds that still stand. One ends only with state "cleared" and words saying what cleared it. */
export function standing(holds) {
  if (!Array.isArray(holds) || !holds.length) throw new Error("held.json lists nothing");
  return holds.filter((h) => {
    if (h.state !== "held" && h.state !== "cleared") throw new Error(`${h.id}: state is neither held nor cleared`);
    if (h.state === "cleared" && !h.evidence?.trim()) throw new Error(`${h.id}: cleared without evidence`);
    if (!Object.keys(h.files ?? {}).length) throw new Error(`${h.id}: names no files`);
    for (const [path, words] of Object.entries(h.remade ?? {})) {
      if (!h.files[path]) throw new Error(`${h.id}: ${path} is remade but was never held`);
      if (typeof words !== "string" || !words.trim()) throw new Error(`${h.id}: ${path} is remade without a word on what it is now`);
    }
    return h.state === "held";
  });
}

/** Every held file in the pack: [hold, held path, name in the pack]. */
export function heldParts(files, holds) {
  const found = [];
  for (const hold of standing(holds)) {
    for (const [path, sums] of Object.entries(hold.files)) {
      const key = `-${createHash("md5").update("res://" + path).digest("hex")}.`;
      for (const [name, file] of files) {
        const byPath = name === path || name === path + ".remap" || (name.startsWith(".godot/imported/") && name.includes(key));
        if ((byPath && !hold.remade?.[path]) || sums.includes(file.md5)) found.push([hold.id, path, name]);
      }
    }
  }
  return found;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let code = 0;
  try {
    const packs = process.argv.slice(2), at = packs.indexOf("--held"); // another list, for the tests
    const holds = JSON.parse(readFileSync(at < 0 ? new URL("held.json", import.meta.url) : packs.splice(at, 2)[1], "utf8"));
    if (!packs.length) throw new Error("give a pack");
    for (const h of standing(holds)) console.log(`held: ${h.what}. ${h.decision}`);
    for (const path of packs) {
      const { files } = readPack(readFileSync(path)), found = heldParts(files, holds), broken = [...files].filter(([, f]) => !f.whole);
      if (!files.size) throw new Error(`${path}: the pack is empty`);
      if (found.length || broken.length) code = 1;
      console.log(`${found.length || broken.length ? "FAIL" : "ok  "} ${path}: ${files.size} files, ${new Set(found.map((f) => f[1])).size} held${broken.length ? `, ${broken.length} damaged` : ""}`);
      for (const f of [...new Set(found.map((f) => f[1]))].slice(0, 6)) console.log(`       ${f}`);
    }
  } catch (e) { console.error(`could not check: ${e.message}`); code = 2; }
  process.exit(code);
}
