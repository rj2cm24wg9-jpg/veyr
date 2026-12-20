# AWS-6 Licence Fix List

Derived from `docs/AWS6_ASSET_GAP_AUDIT.md` (base commit `129b83da`).
This list asserts no new licence, provenance, author, source-URL, AI-tool or
rights claims. Where the audit found evidence missing, the owner must supply
the facts before any register or credits edit is made; the docs maintainer
then records exactly what was supplied, nothing more.

Owners used below:

- **Charlie / owner** — supplies provenance facts and makes keep / replace /
  remove decisions. Only the owner can close Fixes A and B.
- **Docs maintainer** — edits `Docs/art/ASSET_REGISTER.csv` and `CREDITS.md`
  once facts are supplied, and runs the acceptance checks.

## Sequencing checklist

| # | Fix | Priority | Owner | Blocked by | Done |
|---|---|---|---|---|---|
| C | `shared_mob_wolf_a_lod1.glb` missing from `CREDITS.md` (audit §3) | P1 | Docs maintainer | Nothing — do first, it needs no owner input | ☐ |
| A | Unknown-provenance art and icons, 15 files (audit §1) | P0 | Charlie (facts) → docs maintainer (edits) | Owner provenance statement | ☐ |
| B | Quaternius animal evidence gap, 5 files (audit §2) | P0 | Charlie (facts) → docs maintainer (edits) | Exact pack URL + licence as stated there | ☐ |

Fix C is listed first only because it is unblocked; A and B remain the
higher-severity items and should be answered in parallel with it.

---

## Fix A — Unknown-provenance art and icons (audit §1) — P0

### Affected files (15, all implemented and served)

Zone art (9, served via the dynamic `url(/art/zone-${...}.webp)` pattern in
`web/src/App.tsx`): `art/zone-castle.webp`, `art/zone-citadel.webp`,
`art/zone-hunt.webp`, `art/zone-keep.webp`, `art/zone-kennel.webp`,
`art/zone-kingdom.webp`, `art/zone-mire.webp`, `art/zone-over.webp`,
`art/zone-waste.webp`.

Key art / panel (3, referenced in `web/src/styles.css`; audit notes they were
added in commit `3cc6221` with no source recorded): `art/keyart.webp`,
`art/keyart-sm.webp`, `art/panel.webp`.

App icons (3, referenced in `web/index.html` and
`web/public/manifest.webmanifest`): `icon-180.png`, `icon-512.png`,
`icon.svg`.

Current register state: all 15 rows carry `provenance: ask owner` in their
metadata columns and `web_delivery_ok: unknown`, with empty
`rights_evidence`.

### Steps

1. **Charlie / owner** — for each file (or each group that genuinely shares
   one origin), state in writing:
   - source: where the file came from (URL, tool, commission, own work);
   - author: who created it;
   - licence / rights basis, exactly as it applies — do not guess;
   - `ai_assisted`: whether an AI tool was used, and which one if so.
2. **Docs maintainer** — for each of the 15 rows in
   `Docs/art/ASSET_REGISTER.csv`, set `source_url`, `licence`, `author` and
   `ai_assisted` to the supplied values, set `rights_evidence` to point at
   the owner's statement or evidence file, and set `web_delivery_ok` to the
   value the evidence supports (`confirmed` / `yes` only if it does).
3. **Docs maintainer** — if the supplied licence requires attribution, add
   the corresponding entry to `CREDITS.md`; if it does not, a credits entry
   is optional auditability only.

### Evidence to capture

- The owner's written provenance statement, filed where `rights_evidence`
  points (for example under `Docs/art/`).
- For any third-party file: the licence page URL and, where practical, a
  saved copy or screenshot of the licence statement.

### Acceptance criteria

```bash
grep -c "ask owner" Docs/art/ASSET_REGISTER.csv
# Expected: 0 (currently 15)
python3 - <<'PY'
import csv, re
pat = re.compile(r"art/(zone-[a-z]+|keyart(-sm)?|panel)\.webp|icon-(180|512)\.png|icon\.svg")
rows = [r for r in csv.DictReader(open("Docs/art/ASSET_REGISTER.csv"))
        if pat.fullmatch(r["path"])]
assert len(rows) == 15, len(rows)
assert all(r["web_delivery_ok"] != "unknown" for r in rows)
assert all(r["rights_evidence"].strip() for r in rows)
print("ok: 15 rows resolved with rights_evidence")
PY
```

### If evidence cannot be found

Escalate to Charlie for an explicit decision per file — the docs maintainer
must not invent a licence to close the row:

- replace the file with an asset of known provenance (register updated in
  the same change); or
- remove the file from `web/public/`, its code references and the register
  together; or
- keep it with the risk explicitly accepted by the owner in writing, with
  that decision cited in `rights_evidence` and the unknown provenance left
  honestly recorded.

---

## Fix B — Quaternius animal evidence gap (audit §2) — P0

### Affected files (5)

`models/animal_deer.glb`, `models/animal_horse.glb`,
`models/animal_husky.glb`, `models/animal_stag.glb`,
`models/animal_wolf.glb` — implemented in `web/src/game/play/mobs.ts`
(`animal_wolf`, `animal_stag`, `animal_deer` cited by the audit).

Current register state: each row claims `CC0-1.0`, gives only
`https://quaternius.com` as `source_url`, has empty `rights_evidence`, and
notes "exact pack URL not recorded in the repository". The audit's finding
is that this claim is **unverified in-repo**; neither the audit nor this
list asserts what the animals' licence actually is. (Contrast the
Quaternius Medieval Weapons Pack rows, which cite a pack URL and catalogue
row — that evidence covers the weapons, not these animals.)

### Steps

1. **Charlie / owner** — identify the exact pack these five models were
   downloaded from and record:
   - the exact pack page URL actually used;
   - the licence exactly as stated on that page — verified there, not
     assumed from the current register value. If the stated licence differs
     from `CC0-1.0`, that difference is the finding to record, not to
     smooth over.
2. **Docs maintainer** — update the five rows in
   `Docs/art/ASSET_REGISTER.csv`: `source_url` to the exact pack URL,
   `licence` to the verified licence, `rights_evidence` to the pack page
   and/or a saved evidence file.
3. **Docs maintainer** — add a `CREDITS.md` entry for the animal pack
   stating the verified licence, consistent with the existing Medieval
   Weapons entry — required if the verified licence requires attribution,
   good auditability either way.

### Evidence to capture

- Exact pack URL; a saved copy or screenshot of its licence statement, or
  the pack's own licence/readme file, filed where `rights_evidence` points.

### Acceptance criteria

```bash
python3 - <<'PY'
import csv
rows = [r for r in csv.DictReader(open("Docs/art/ASSET_REGISTER.csv"))
        if r["path"].startswith("models/animal_")]
assert len(rows) == 5, len(rows)
assert all(r["rights_evidence"].strip() for r in rows), "empty rights_evidence"
assert all(r["source_url"].strip() not in ("", "https://quaternius.com")
           for r in rows), "pack URL still not recorded"
print("ok: 5 animal rows with pack URL and rights_evidence")
PY
grep -ci "quaternius" CREDITS.md
# Expected: at least the weapons entries today; one more once the animal
# pack entry from step 3 is added — check the new entry names the animals.
```

### If evidence cannot be found

Escalate to Charlie for an explicit decision — do not leave the unverified
claim standing as if verified, and do not substitute a different assumed
licence:

- replace the five models with assets of verified provenance; or
- remove them from `web/public/models/`, update `web/src/game/play/mobs.ts`
  references and delete the register rows together; or
- keep them with the unverified-licence risk explicitly accepted by the
  owner in writing, cited in `rights_evidence`, with the register licence
  column marked as unverified rather than asserted.

---

## Fix C — `shared_mob_wolf_a_lod1.glb` missing from `CREDITS.md` (audit §3) — P1

### Affected file

`models/shared_mob_wolf_a_lod1.glb` — registered as CC-BY-4.0, derived from
`shared_mob_wolf_a.glb` (credited in the MESHY-19 section of `CREDITS.md`);
implemented in `web/src/game/engine/lowTier.ts` and `Game.ts` per the
audit. The LOD1 derivative itself is not named in `CREDITS.md`, and
CC-BY-4.0 attribution should cover the derivative, not only its parent.

### Steps

1. **Docs maintainer** — in the MESHY-19 section of `CREDITS.md`, extend the
   existing `shared_mob_wolf_a.glb` bullet to name the derivative, e.g.
   append "; LOD1 derived (`shared_mob_wolf_a_lod1.glb`, simplified mesh,
   same texture)". No new licence claim is introduced: this records the
   derivative under the parent's existing credited entry, matching the
   register row.
2. **Docs maintainer** — no register change needed; the row already carries
   licence and `rights_evidence`.

### Acceptance criteria

```bash
grep -c "shared_mob_wolf_a_lod1" CREDITS.md
# Expected: 1 (currently 0)
```

No owner input is needed for Fix C. If the maintainer finds the register
row and the MESHY-19 credits text disagree about the parent model, stop and
escalate rather than reconciling by guesswork.

---

## Lower-priority audit gaps — no action required

Noted for completeness from audit §§4–7; none blocks the fixes above.

| Audit § | Gap | Status |
|---|---|---|
| §4 | 31 Meshy rows with `unknown` `source_url` | Acceptable under the owner's blanket policy decision, which the register already documents as not per-file proof. Act only if per-file proof becomes available. |
| §5 | 167 rows with empty `rights_evidence` (145 CC0, 15 unknown, 7 project) | No action for CC0/project rows; the 15 unknown rows are Fix A. |
| §6 | 298 filenames absent by name from the credits files, mostly CC0 | Auditability only, not a breach. Optional: a "CC0 packs used" summary in `CREDITS.md` with pack URLs. |
| §7 | 3 `rock064` textures shipped but not rendered (~1.7 MB) | Optional: wire into a loader, or remove from `web/public/` and the register together. |
