import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CREATURE_MODEL_FILES, creatureKtx2Urls } from "./creatures.ts";

const at = (rel: string) => new URL(rel, import.meta.url);

test("every creature body exists, embeds KTX2, and is routed through the KTX2 loader", () => {
  const models = readFileSync(at("./models.ts"), "utf8");
  assert.match(models, /\.\.\.creatureKtx2Urls\(\)\]/, "models.ts adds the creature URLs to its KTX2 set");
  for (const f of CREATURE_MODEL_FILES) {
    const p = at(`../../../public/models/${f}`);
    assert.ok(existsSync(p), f);
    const buf = readFileSync(p);
    const j = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
    assert.ok((j.extensionsUsed ?? []).includes("KHR_texture_basisu"), `${f} embeds KTX2`);
  }
  // every URL the bosses and mobs load from this set is on the list
  const users = readFileSync(at("../play/bosses/beasts.ts"), "utf8") + readFileSync(at("../play/mobs.ts"), "utf8");
  const used = new Set([...users.matchAll(/shared_(?:boss|mob)_(hollowbear|broodmother|tuskgrave|sumpmother|ashwyrm|hydra|cavespider|spiderling|cavebat|warg|rotwolf)_a/g)].map((m) => m[0]));
  for (const u of used) assert.ok(creatureKtx2Urls().includes(`/models/${u}.glb`), u);
  // beasts.ts builds boss URLs from a name; each of the six boss bodies is used
  for (const n of ["hollowbear", "broodmother", "tuskgrave", "sumpmother", "ashwyrm", "hydra"]) assert.ok(users.includes(`M("${n}")`), n);
});
