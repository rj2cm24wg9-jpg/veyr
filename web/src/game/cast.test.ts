import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { CAST, PEOPLE, personOf, type PersonId } from "./cast.ts";
import { BODY_NAMES, COATS, HAIRS, HAIR_STYLES, SKINS, type Look } from "./look.ts";

// Who a character is is read from numbers that were saved long before there were people to choose from. This table is
// therefore save data: change a word of it and somebody logs in as somebody else.
const WHO: PersonId[][] = [
  // hair:       tied      short     long      bald      and the same four with a beard
  /* slight */  ["corin",  "corin",  "isolde", "corin",  "corin",  "corin",  "corin", "corin"],
  /* average */ ["hallam", "hallam", "edric",  "aldric", "aldric", "aldric", "edric", "aldric"],
  /* broad */   ["aldric", "hallam", "edric",  "aldric", "aldric", "hallam", "edric", "aldric"],
];
const LOOKS = WHO.flatMap((row, body) => row.map((who, n) => ({ who, look: { body, hair: n % 4, beard: n < 4 ? 0 : 1, skin: 1, hairColor: 1, coat: 0 } as Look })));
const cast = Object.entries(CAST) as [PersonId, Look][];
const without = (look: Look, field: keyof Look): Partial<Look> => { const { [field]: _, ...rest } = look; return rest; };
const loose = (o: unknown) => o as Partial<Look>;

// The realm's own cleaning of a look, run as it stands in the two schemas: today's, and the one before beards, which an older
// realm still runs and which sends no beard back.
const rule = (file: string, name: string) => {
  const sql = readFileSync(new URL("../../server/" + file, import.meta.url), "utf8"), made = sql.match(/create or replace function vm_clean_look\([\s\S]*?\$\$;/);
  assert.ok(made, `${file} still cleans looks`);
  return made[0].replace("vm_clean_look", name);
};
let pg: PGlite;
before(async () => {
  pg = new PGlite();
  await pg.exec(rule("schema.sql", "clean") + rule("fixtures/v1-schema.sql", "clean_v1"));
});
after(() => pg.close());
const clean = async (look: unknown, fn: "clean" | "clean_v1" = "clean") => (await pg.query<{ r: Look }>(`select ${fn}($1::jsonb) as r`, [JSON.stringify(look)])).rows[0].r;

test("every build, hair and beard there is names one of the five", () => {
  assert.equal(LOOKS.length, BODY_NAMES.length * HAIR_STYLES.length * 2);
  for (const { who, look } of LOOKS) assert.equal(personOf(look), who, JSON.stringify(look));
  assert.deepEqual([...PEOPLE].sort(), [...new Set(WHO.flat())].sort(), "and each of the five can be reached");
  assert.equal(PEOPLE.length, 5);
});

test("the look every new character starts from is Hallam", () => {
  assert.equal(personOf({ body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 }), "hallam");
});

test("choosing someone and loading them again gives the same person, beard sent back or not", () => {
  for (const [who, look] of cast) {
    assert.equal(personOf(look), who);
    assert.equal(personOf(without(look, "beard")), who, `${who} on a realm that does not know beards`);
    assert.ok(SKINS[look.skin] && HAIRS[look.hairColor] && COATS[look.coat], `${who} has colours that exist`);
  }
});

test("skin, hair colour and coat are free to change: they never change who someone is", () => {
  for (const { who, look } of LOOKS)
    for (let skin = 0; skin < SKINS.length; skin++) for (let hairColor = 0; hairColor < HAIRS.length; hairColor++) for (let coat = 0; coat < COATS.length; coat++)
      assert.equal(personOf({ ...look, skin, hairColor, coat }), who);
});

test("a damaged look is still somebody, and stays the same person wherever that can be told", () => {
  const broken = [undefined, null, NaN, "", "2", "long", -1, 7, 1.5, Infinity, true, {}, [2]];
  for (const [who, look] of cast) for (const field of Object.keys(look) as (keyof Look)[]) {
    const tries = [without(look, field), ...broken.map((v) => loose({ ...look, [field]: v }))];
    for (const t of tries) {
      const got = personOf(t), said = `${who} with ${field} ${JSON.stringify(t[field])}`;
      assert.ok(PEOPLE.includes(got), `${said} is ${got}`);
      // the build and the hair say who; the rest may be missing altogether
      if (field !== "body" && field !== "hair") assert.equal(got, who, said);
    }
  }
});

test("no look at all is Hallam", () => {
  for (const nothing of [null, undefined, {}, [], "", "isolde", 0, 5, NaN, true]) assert.equal(personOf(loose(nothing)), "hallam", String(nothing));
});

test("the realm keeps what choosing someone saves, to the number", async () => {
  for (const [who, look] of cast) {
    assert.deepEqual(await clean(look), look, who);
    assert.equal(personOf(await clean(look, "clean_v1")), who, `${who} on an older realm`);
  }
  assert.equal(personOf(await clean({})), "hallam");
  assert.equal(personOf(await clean({}, "clean_v1")), "hallam");
});

test("everyone sees the same person: this device before saving, the realm after", async () => {
  for (const { who, look } of LOOKS) {
    assert.equal(personOf(await clean(look)), who, JSON.stringify(look));
    for (const field of ["body", "hair", "beard"] as const) for (const part of [without(look, field), loose({ ...look, [field]: null })])
      assert.equal(personOf(await clean(part)), personOf(part), `${JSON.stringify(part)} is read alike with and without the realm's defaults`);
  }
});

test("bringing an older realm up to date changes nobody", async () => {
  for (const { look } of LOOKS) {
    const kept = await clean(look, "clean_v1");
    assert.equal("beard" in kept, false, "the older rule drops the beard: that is why a missing one has to be read alike");
    assert.equal(personOf(await clean(kept)), personOf(kept), JSON.stringify(look));
  }
});
