# ELITE-02 — Rocking Horse mechanics (PROPOSAL)

Branch-only proposal. Phase two is an exception to the design bible’s one-phase elite default and is pending Charlie’s approval. The existing Nursery encounter remains in place.

| | Encounter |
|---|---|
| Preserved | Nursery spawn `dh`, 120 HP, the 1.0 s charge for 18 damage, the 0.60 s buck for 12 damage, existing defences, wall recovery, fire weakness, loot and quest unlock. |
| Phase two — PROPOSAL | At or below 60 HP, the next eligible charge uses a blue lane and a 1.15 s windup instead of the original charge. It stops tracking after 35% of the windup (about 0.40 s), leaving about 0.75 s to move off the line. Buck and damage are unchanged. |
| Wall punish | The existing wall impact ends the charge early and extends recovery by 0.50 s. During recovery the horse still takes 35% more damage. |
| Trophy — PROPOSAL only | **Painted Rocker**, a cosmetic Nursery trophy concept pending Charlie. No item ID, drop entry, flag, gate, seed, schema or migration. |

The variant is appended after the two original attack entries so existing snapshot indices stay stable.

**Model unchanged.** Main’s asset register lists the shipped Quaternius `animal_horse.glb` as CC0-1.0; [PR #88](https://github.com/rj2cm24wg9-jpg/veyr/pull/88) disputes that entry and proposes QAL-1.0 with web delivery unconfirmed. Neither the asset nor its procedural fallback is changed or redistributed through this proposal.

## Local verification

From `web/`, run `node scripts/rocking-horse-elite.mjs --url http://127.0.0.1:4173/ --out <evidence-directory>` and repeat with `--mobile`. The driver uses the original Nursery spawn and hooks for placement, frame stepping and damage setup. Keyboard or touch controls drive the defences; the wall recovery check measures the punish bonus against the existing Nursery collision.

The fixture raises guard before moving into the active charge's contact range: held frames still check for hits even when simulation time does not advance. It aims the second charge diagonally and takes the lane and recovery captures from inside the Nursery. The local Single Player check covers parry, block, dodge and the 20-to-27 damage punish; it does not verify an unaided clear, hosted co-op or live deployment.
