# Campaign simulator (reference, V5)

A deterministic expected-value model of XP, levels and crowns over the campaign, read from the shipped data. It is the reference for task **EC-00**, which ports it to `web/scripts/sim/` and runs it in CI. It is documentation tooling, and the game does not import it.

## Run

From the repository root:

```
export VEYR_ROOT=$PWD VEYR_SIM_OUT=/tmp/veyr-sim
mkdir -p $VEYR_SIM_OUT
(cd web && node --experimental-strip-types ../Docs/design/sim/dumpjson.ts "$PWD" > $VEYR_SIM_OUT/data.json)
python3 Docs/design/sim/parse.py
python3 Docs/design/sim/report.py
```

The script was run on Node 22.23 and Python 3. Run on `eb6ca56`, the output is `RESULTS_2026-11-29.md`.

## Filed results

`RESULTS_2026-11-29_corrected.md` is the filed result. `node web/scripts/sim/campaign.mjs --reference` reproduces it, and `npm test` fails if it does not.

Two newer dated filings supersede it as the current campaign tables: `RESULTS_2026-12-06_act1_missions.md` (the three Act I side missions) and `RESULTS_2026-12-11_warlord.md` (the Ironclad Orc Warlord elite, 120 XP + 60 crowns). The current-tables test in `web/scripts/sim/campaign.test.mjs` points at the Warlord filing; the 2026-11-29 filings are kept as historical records and still reproduce exactly (the original-roster replay excludes anything added after 2026-11-29).

`RESULTS_2026-11-29.md` is the output of the Python here and is kept as the first filing; `campaign.mjs --python --reference` reproduces it. The Python has two faults, which the filed results put right:

- `report.py` `mid_levels` credits `q_wasteland`'s 3,000 XP at the Act IV midpoint. The game pays it after the Grave King. The corrected Act IV midpoint is one level lower (two for profile C).
- Four foes are counted at *k*, although `vm_world_flag_rules` needs each dead on the main path: the rocking horse (`nursery`), the Kennelmaster (`kennel_gate`), the keep knight `kk1` (`armoury`, which `crypt` needs) and the Grave Confessor (`citadel_gate`). Corrected, each is one kill. This raises profiles A and B only: 18,608 to 18,981 and 20,459 to 20,646 XP at campaign end.

`campaign.mjs` also adds crowns from caches, walls and bounties, which the Python does not model.

## Model

**Data read:**

- spawns, foe XP and coin loot from `web/server/seed.sql`;
- quests (XP, crowns, kill steps, prerequisites) from `data/quests.ts`;
- boss XP and crowns from `data/bosses.ts`;
- `LEVEL_XP` from `data/progression.ts`.

**How kills are counted.**

- The parameter *k* is the share of each zone's spawns killed once.
- Kill steps a quest needs beyond *k* are added as extra kills.
- A completionist re-clears half the respawning spawns.

**Not modelled.**

- Crowns from caches, walls, bounties and sales.
- Deaths.
- Party XP splitting (co-op): today only the last-hit player gets XP for normal foes, see the MP design §11.

**The main path includes `q_oath`**, because `q_causeway` requires it. Leaving it out undercounts by 300 XP, and that was the cause of V4's "263 XP short" figure.
