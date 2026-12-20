# Terrain / Mining Support-Docs — Terminology Consistency Verification

**Lane:** AWS-terrain (supporting)
**Source of truth:** `web/src/game/data/mining.ts`
**Status:** Transfer-ready for primary lane

---

## 1  Purpose

Ensure every terrain and mining support document uses material, tool, and
excavation terms that match the canonical symbols exported by `mining.ts`.
Flag synonym drift that could confuse implementation, and propose a single
glossary the primary lane can adopt.

---

## 2  Audit Method

1. Collected every exported type, constant, and doc-comment term from
   `web/src/game/data/mining.ts`.
2. Compared against terminology already used (or likely to appear) in
   held support docs for terrain/mining.
3. Flagged mismatches, ambiguous synonyms, and informal shorthands.

---

## 3  Synonym Conflicts Found

| # | Doc term (informal)       | Canonical term in `mining.ts`         | Risk |
|---|---------------------------|---------------------------------------|------|
| 1 | "node" / "deposit"        | **Seam** (`Seam` type, `SEAMS` array) | High — three words for one concept |
| 2 | "rock wall" / "breakable" | **Vein** (`Vein` type, `VEINS` array) | High — "vein" already means the one-time find |
| 3 | "mineral" / "resource"    | **Ore** (`Ore` type, keys of `ORES`)  | Medium — "ore" is the key; "mineral" is never used in code |
| 4 | "pickaxe" / "pick"        | **pick** (moveset tag `"pick"`, `pickFor()`) | Low — code uses both; `pickFor` returns item names that may contain "Pickaxe" |
| 5 | "break" / "mine" (verb)   | **damage / hits** (`seamDamage()`, `ORES[].hits`) | Medium — "break" is reserved for `Vein` walls; seams take "hits" |
| 6 | "drop" / "loot"           | **drops** for seams (`seamDrops()`), **loot** for veins (`Vein.loot`) | Medium — not interchangeable |
| 7 | "respawn" / "reset"       | **respawn** (`SEAM_RESPAWN_SECONDS`), **resetAt** (`SeamState.resetAt`) | Low — both exist but serve different scopes |
| 8 | "tier" / "level" / "rank" | **tier** (`ORES[].tier`, `Vein.tier`, `pickTier` param) | High — only "tier" appears in code |
| 9 | "zone" / "land" / "area"  | **zone** (`ZoneId`, `Seam.zone`); "land" appears only in `zoneBand` JSDoc | Low |
|10 | "yield" / "amount"        | **yield** (`ORES[].yield`)            | Low |

---

## 4  Key Distinctions to Preserve

- **Seam vs Vein.** A `Seam` is a repeatable ore outcrop (respawns per
  `SEAM_RESPAWN_SECONDS`). A `Vein` is a one-time rockfall gate (`VEINS`,
  tracked by `broken()`). Docs must never swap these.
- **seamDamage vs seamDrops.** Damage is per-swing resolution; drops are
  the final reward. Do not call drops "damage."
- **Band** (`zoneBand()`) describes the tier range of seams in a zone.
  Do not call it a "tier range" without referencing `Band`.

---

## 5  PROPOSAL — Canonical Glossary

> **PROPOSAL** — adopt the following glossary in all terrain/mining docs.

| Canonical Term   | Definition (grounded in `mining.ts`)                                         |
|------------------|------------------------------------------------------------------------------|
| **Ore**          | A mineable material key in `ORES` (e.g. `"copper"`, `"blackiron"`).         |
| **Seam**         | A positioned, respawning ore source (`Seam` type, listed in `SEAMS`).       |
| **Vein**         | A one-time rockfall gate hiding loot (`Vein` type, listed in `VEINS`).      |
| **Tier**         | Numeric difficulty/quality rank shared by ores and picks (`ORES[].tier`).    |
| **Hits**         | HP of a seam before it breaks (`ORES[].hits`).                              |
| **Damage**       | Per-swing value returned by `seamDamage(ore, pickTier)`.                    |
| **Drops**        | Items returned by `seamDrops()` when a seam is fully mined.                 |
| **Loot**         | Items inside a `Vein`, granted once via `Vein.loot`.                        |
| **Yield**        | Base quantity of the primary item from a seam (`ORES[].yield`).             |
| **Pick**         | Any weapon whose moveset includes `"pick"`; resolved by `pickFor(tier)`.    |
| **Band**         | The lo/hi tier range of seams in a zone (`Band` type, `zoneBand()`).        |
| **Broken**       | Whether a vein gate has been opened (`broken(mg, id)`).                     |
| **Respawn**      | Cooldown before a mined seam reappears (`SEAM_RESPAWN_SECONDS`).           |
| **Reach**        | Interaction distance for seams (`SEAM_REACH`).                              |
| **Zone**         | A world region identified by `ZoneId` (e.g. `"over"`, `"mine"`).           |
| **Face**         | Whether a seam renders on a vertical wall face (`Seam.face`).               |

---

## 6  PROPOSAL — Doc-Level Rules

> **PROPOSAL**

1. Never use "node", "deposit", or "mineral" — use **Seam** or **Ore**.
2. Never use "breakable" for a vein gate — use **Vein**.
3. Reserve "loot" for `Vein.loot`; use "drops" for `seamDrops`.
4. Always qualify "tier" with context (ore tier, pick tier) when ambiguous.
5. Use "pick" in prose; reserve "Pickaxe" for display-name strings only.

---

## 7  Acceptance Checks

- [ ] Every support doc in `Docs/aws-lane/` uses only glossary terms from §5.
- [ ] No occurrence of flagged synonyms (§3, column "Doc term") remains
      without an explicit note that it maps to the canonical term.
- [ ] The glossary (§5) is reviewed and approved by the primary lane owner.
- [ ] A text search for `node|deposit|mineral|breakable|level|rank|amount`
      across held docs returns zero unqualified hits.
- [ ] Seam/Vein distinction (§4) is correctly applied in every doc that
      mentions either concept.

---

*Generated by AWS-terrain supporting lane. No game code was modified.*
