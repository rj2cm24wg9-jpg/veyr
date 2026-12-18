import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

// CHARSELECT-01: the character system end to end against the real schema, in
// memory (PGlite) — the same SQL the solo backend and Supabase run. Switching
// characters is a fresh vm_character/vm_profile read, so isolation here is
// isolation in the game: items, XP, quests and flags all hang off the
// character row, and vm_own_char gates every per-character call. One shared
// PGlite for the file (a full schema + seed per test OOMs this VM); each test
// uses its own player, so characters never leak between tests.

const sql = (name: string) => readFileSync(new URL("../../server/" + name, import.meta.url), "utf8");

type Char = { id: string; name: string; look: Record<string, unknown>; level: number; xp: number; items: { def: string; count: number; equipped: boolean }[]; quests: Record<string, unknown> };

const dir = mkdtempSync(join(tmpdir(), "veyr-chars-"));
let pg: PGlite;
before(async () => {
  pg = new PGlite(dir);
  await pg.exec(sql("schema.sql"));
  await pg.exec(sql("seed.sql"));
});
after(async () => {
  await pg.close();
  rmSync(dir, { recursive: true, force: true });
});

async function openPlayer(secret: string) {
  const { rows: [p] } = await pg.query<{ id: string }>("select vm_register($1) as id", [secret]);
  const call = async <T>(fn: string, args: unknown[] = []): Promise<T> =>
    (await pg.query<{ r: T }>(`select ${fn}(${args.map((_, i) => "$" + (i + 1)).join(", ")}) as r`, args)).rows[0].r;
  const make = async (name: string, look = "{}") => call<Char>("vm_create_character", [p.id, secret, name, look]);
  const profile = async () => call<{ characters: Char[] }>("vm_profile", [p.id, secret]);
  return { id: p.id, secret, call, make, profile };
}

test("two characters keep independent inventories, experience and quests", async () => {
  const { id, secret, make, profile, call } = await openPlayer("solo-chars-secret-0123456789abcdef");
  const a = await make("Aria");
  const b = await make("Bram");
  await call("vm_add_item", [a.id, "mat_wood", 5]);
  await call("vm_add_item", [a.id, "wpn_copper_sword", 1]);
  await call("vm_add_xp", [a.id, 150]);
  await pg.query("update vm_characters set quests = $1 where id = $2", [JSON.stringify({ q1: { s: 1, b: 0, done: false } }), a.id]);
  const chars = (await profile()).characters;
  assert.equal(chars.length, 2);
  const pa = chars.find((c) => c.id === a.id)!;
  const pb = chars.find((c) => c.id === b.id)!;
  assert.equal(pa.items.find((i) => i.def === "mat_wood")?.count, 5);
  assert.equal(pb.items.find((i) => i.def === "mat_wood"), undefined, "Bram has none of Aria's wood");
  assert.equal(pa.xp, 150);
  assert.equal(pa.level, 2, "150 XP passes the 100 threshold");
  assert.equal(pb.xp, 0);
  assert.equal(pb.level, 1);
  assert.deepEqual(pa.quests, { q1: { s: 1, b: 0, done: false } });
  assert.deepEqual(pb.quests, {});
  // switching loads the correct save, each time
  const again = await call<Char>("vm_character", [id, secret, b.id]);
  assert.equal(again.name, "Bram");
  assert.equal(again.items.find((i) => i.def === "mat_wood"), undefined);
  const back = await call<Char>("vm_character", [id, secret, a.id]);
  assert.equal(back.items.find((i) => i.def === "mat_wood")?.count, 5);
});

test("a blank name is rejected, never turned into Walker", async () => {
  const p = await openPlayer("solo-blank-0123456789abcdefghij");
  for (const bad of ["", "   ", "\t\n", "<>", " < > "]) await assert.rejects(p.make(bad), /Give your character a name/, JSON.stringify(bad));
  assert.equal((await p.profile()).characters.length, 0, "nothing was created");
  const ok = await p.make("  Cael  ");
  assert.equal(ok.name, "Cael");
});

test("duplicate names are rejected case-insensitively, per player, and freed by deletion", async () => {
  const one = await openPlayer("solo-dup-one-0123456789abcdef");
  const two = await openPlayer("solo-dup-two-0123456789abcdef");
  await one.make("Aria");
  await assert.rejects(one.make("aria"), /already have a character called aria/i);
  await assert.rejects(one.make("  ARIA  "), /already have a character called ARIA/);
  await assert.rejects(one.make("Aria"), /already have a character called Aria/);
  // a different player may use the name: the ban is per player
  const other = await two.make("Aria");
  assert.equal(other.name, "Aria");
  // deleting frees the name for the same player
  await one.call("vm_delete_character", [one.id, one.secret, (await one.profile()).characters[0].id]);
  assert.equal((await one.profile()).characters.length, 0);
  const again = await one.make("aria");
  assert.equal(again.name, "aria");
});

test("deleting a character soft-deletes it and refreshes the profile", async () => {
  const { id, secret, make, profile, call } = await openPlayer("solo-del-secret-0123456789abcdef");
  const a = await make("Aria");
  await make("Bram");
  const out = await call<{ characters: Char[] }>("vm_delete_character", [id, secret, a.id]);
  assert.deepEqual(out.characters.map((c) => c.name), ["Bram"]);
  assert.equal((await profile()).characters.length, 1);
  const { rows } = await pg.query<{ deleted: boolean }>("select deleted from vm_characters where id = $1", [a.id]);
  assert.equal(rows[0].deleted, true, "the row stays for world history");
  await assert.rejects(call("vm_character", [id, secret, a.id]), /not yours/);
});

test("one player cannot read or delete another player's character", async () => {
  const one = await openPlayer("solo-x-one-0123456789abcdef");
  const two = await openPlayer("solo-x-two-0123456789abcdef");
  const a = await one.make("Aria");
  await assert.rejects(two.call("vm_character", [two.id, two.secret, a.id]), /not yours/);
  await assert.rejects(two.call("vm_delete_character", [two.id, two.secret, a.id]), /not yours/);
  assert.equal((await one.profile()).characters.length, 1, "the character survives the attempt");
});

test("the six-character cap holds", async () => {
  const { make } = await openPlayer("solo-cap-secret-0123456789abcdef");
  for (let i = 0; i < 6; i++) await make("Hero" + i);
  await assert.rejects(make("Hero6"), /already have six characters/);
});

test("a look saved before the beard option reads back clean-shaven, and beard cleans to 0 or 1", async () => {
  const { id, secret, make, call } = await openPlayer("solo-beard-secret-0123456789abcdef");
  // a legacy row, written before vm_clean_look knew about beard
  const { rows: [legacy] } = await pg.query<{ id: string }>(
    "insert into vm_characters (player_id, name, look) values ($1, 'Old', '{\"body\":1,\"skin\":1,\"hair\":0,\"hairColor\":1,\"coat\":0}') returning id",
    [id],
  );
  const read = await call<Char>("vm_character", [id, secret, legacy.id]);
  assert.equal(read.look.beard, 0, "vm_char_json re-cleans the stored look");
  const fresh = await make("New", '{"beard": 1}');
  assert.equal(fresh.look.beard, 1);
  const clamped = await call<{ beard: number }>("vm_clean_look", ['{"beard": 5}']);
  assert.equal(clamped.beard, 1);
  const low = await call<{ beard: number }>("vm_clean_look", ['{"beard": -1}']);
  assert.equal(low.beard, 0);
});

// CHAR-HEROES: the hero is saved on the look, clamped like every other look field, and a
// character's look can be changed later without touching its level, items or quests.
test("the chosen hero is saved and clamped; a look from before the roster reads as no hero", async () => {
  const p = await openPlayer("solo-hero-save-0123456789abcdef");
  const a = await p.make("Aldric", JSON.stringify({ body: 1, skin: 2, hair: 0, hairColor: 1, coat: 0, beard: 0, hero: 3 }));
  assert.equal(a.look.hero, 3);
  const old = await p.make("Olden", JSON.stringify({ body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0 }));
  assert.equal(old.look.hero, -1);
  const hi = await p.make("Toohigh", JSON.stringify({ hero: 99 }));
  assert.equal(hi.look.hero, 7);
  const lo = await p.make("Toolow", JSON.stringify({ hero: -5 }));
  assert.equal(lo.look.hero, -1);
});

test("changing a character's look keeps its level, items, equipment and quests", async () => {
  const { id, secret, make, call } = await openPlayer("solo-hero-relook-0123456789abcdef");
  const a = await make("Hallam", JSON.stringify({ hero: 1, coat: 0 }));
  await call("vm_add_item", [a.id, "mat_wood", 7]);
  await call("vm_add_item", [a.id, "wpn_copper_sword", 1]);
  await call("vm_add_xp", [a.id, 150]);
  await pg.query("update vm_characters set quests = $1 where id = $2", [JSON.stringify({ q1: { s: 2, b: 0, done: false } }), a.id]);
  await pg.query("update vm_items set equipped = true where character_id = $1 and def = 'wpn_copper_sword'", [a.id]);
  const before = await call<Char>("vm_character", [id, secret, a.id]);
  const prof = await call<{ characters: Char[] }>("vm_set_look", [id, secret, a.id, JSON.stringify({ hero: 5, coat: 2, skin: 3, hairColor: 0 })]);
  const after = prof.characters.find((c) => c.id === a.id)!;
  assert.equal(after.look.hero, 5);
  assert.equal(after.look.coat, 2);
  assert.equal(after.look.skin, 3);
  assert.equal(after.name, "Hallam");
  assert.equal(after.level, before.level);
  assert.equal(after.xp, before.xp);
  assert.deepEqual(after.quests, before.quests);
  assert.deepEqual(
    after.items.map((i) => [i.def, i.count, i.equipped]).sort(),
    before.items.map((i) => [i.def, i.count, i.equipped]).sort(),
  );
  assert.ok(after.items.find((i) => i.def === "wpn_copper_sword")?.equipped, "the sword is still in hand");
});

test("only the owner can change a character's look", async () => {
  const one = await openPlayer("solo-hero-own-one-0123456789abcdef");
  const two = await openPlayer("solo-hero-own-two-0123456789abcdef");
  const a = await one.make("Corin", JSON.stringify({ hero: 2 }));
  await assert.rejects(two.call("vm_set_look", [two.id, two.secret, a.id, JSON.stringify({ hero: 0 })]), /not yours/);
  await assert.rejects(two.call("vm_set_look", [one.id, two.secret, a.id, JSON.stringify({ hero: 0 })]));
  const still = await one.call<Char>("vm_character", [one.id, one.secret, a.id]);
  assert.equal(still.look.hero, 2);
});

// Runs last: closes the shared database and reopens the same device directory,
// as a fresh process does — every character created above must still be there.
test("reloading the game preserves all characters", async () => {
  const { id, secret, make, call } = await openPlayer("solo-reload-secret-0123456789abcdef");
  await make("Aria");
  const b = await make("Bram");
  await call("vm_add_item", [b.id, "mat_wood", 3]);
  await pg.close();
  pg = new PGlite(dir);
  const { rows: [prof] } = await pg.query<{ p: { characters: Char[] } }>("select vm_profile($1, $2) as p", [id, secret]);
  assert.deepEqual(prof.p.characters.map((c) => c.name).sort(), ["Aria", "Bram"]);
  const bram = prof.p.characters.find((c) => c.name === "Bram")!;
  assert.equal(bram.items.find((i) => i.def === "mat_wood")?.count, 3);
  // and the characters from the earlier tests survived the reload too
  const { rows } = await pg.query<{ n: number }>("select count(*)::int as n from vm_characters where not deleted");
  assert.ok(rows[0].n >= 10, `expected the earlier tests' characters to survive, got ${rows[0].n}`);
});
