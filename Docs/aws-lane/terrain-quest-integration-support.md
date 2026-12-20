# PROPOSAL — Quest Integration with Destructible Terrain

Support document for the primary (terrain-engine) lane.
Grounded in `web/src/game/data/quests.ts`; no game-code edits proposed.

---

## 1. Relevant Quest Structures

Each `QuestDef` contains a `steps: QuestStep[]` array (`web/src/game/data/quests.ts`).
Step kinds that interact with world geometry:

| `StepKind` | Terrain-relevant fields | Examples |
|---|---|---|
| `reach` | `zone`, `x`, `z`, `r` | `q_first_hearth` step 0: zone `over`, x −34, z 62, r 8 |
| `flag` | `flag` (world flag) | `q_cookie` step 1 (`slab`), step 2 (`nursery`); `q_gate` step 0 (`gate`); `q_wasteland` step 4 (`citadel_gate`) |
| `kill` | `kind` (mob type) | Mobs spawn at fixed locations tied to terrain |
| `boss` | `boss` | Arena geometry: `cookie`, `finlay`, `boe`, `grave_king` |

`ZoneId` values referenced: `over`, `castle`, `kingdom`, `hunt`, `kennel`, `keep`, `mire`, `waste`, `citadel`.

---

## 2. Excavation Objectives

Some steps already model terrain interaction via world flags (e.g. `flag:"slab"` — push the brass weight onto a plate). A terrain-destructible layer can extend this pattern:

- **New step kind (future, primary-lane owned):** An excavation objective would be a `flag` step whose world flag is set when the terrain engine confirms a voxel region is cleared.
- **Contract:** Terrain engine exposes a callback/event when a named region is fully excavated → quest VM checks the corresponding `flag` value.
- **Protected reference:** The `flag` string in `QuestStep.flag` is the shared key. No new id space needed.

---

## 3. Protected Quest Locations

Steps with explicit coordinates (`x`, `z`, `r` on `reach` steps) define circles that the terrain engine must treat as **protection zones** while the quest is active or completable.

Critical locations to protect (sampled from `QUESTS`):

| Quest | Zone | Centre (x, z) | Radius | Notes |
|---|---|---|---|---|
| `q_first_hearth` | `over` | (−34, 62) | 8 | Hearth stone |
| `q_first_hearth` | `over` | (40, 115.6) | 8 | Ruined shrine |
| `q_bridge_timber` | `over` | (82, 0) | 5 | Kingsbridge timber patch |
| `q_stilt_camp` | `over` | (−42, 96) | 14 | Goblin stilt camp |
| `q_gate` | `kingdom` | (−40, 0) | 40 | Harrenvale approach |
| `q_odo_board` | `kingdom` | (−60, 72) | 24 | Grazing fields |
| `q_patrol` | `kingdom` | (100, 92) | 24 | Old beacon |
| `q_voss_lamps` | `kingdom` | (96, −82) | 24 | Old bandit camp |
| `q_holt_rivets` | `kingdom` | (125, 52) | 24 | East quarry |
| `q_ashen` | `mire` | (31, 2) | 10 | Sunken chapel |
| `q_rib_causeway` | `waste` | (3, 21) / (0, 110) | 8 | Rib causeway / bone gate road |
| `q_last_drummer` | `waste` | (−72, −6) | 8 | Tam Greel's grave |
| `q_bone_gate_watch` | `waste` | (0, 113) | 9 | Knights' watch |

Boss arenas (`boss` steps for `cookie`, `boe`, `finlay`, `grave_king`) and zone entry triggers (`reach` steps with zone-only, no coords) must also be indestructible.

**Contract:** Terrain engine reads the protection list (zone + circle or zone-wide flag) and rejects destruction operations inside those bounds.

---

## 4. Failure / Recovery When Terrain Changes

If terrain outside a protection zone is destroyed and a quest step depends on it (e.g. a `kill` step whose mob spawn sits on now-missing ground):

1. **Mob re-anchor:** Terrain engine emits a `terrain_changed(zone, aabb)` event. Spawn system relocates mobs to the nearest valid navmesh point within the step's radius.
2. **Unreachable `reach` step:** If the `reach` circle has no walkable surface, the terrain engine must regenerate a minimum platform (1 m² at the step centre) so the quest remains completable.
3. **World-flag objects** (`slab`, `nursery`, `gate`, `citadel_gate`): These are inside boss/dungeon zones and should be zone-protected wholesale — no partial destruction.
4. **`give`/`talk` NPCs:** NPC positions are not in `quests.ts` but are tied to zones. Protect a 3 m radius around every `giver` and `npc` referenced in steps.

---

## 5. Acceptance Tests

| # | Test | Pass condition |
|---|---|---|
| 1 | Attempt to destroy terrain at (−34, 62, r 8) in zone `over` | Operation rejected; voxels unchanged |
| 2 | Destroy terrain under a `bandit` spawn (outside protection zone) | Mob re-anchors to valid navmesh; `q_oath` kill step still completable |
| 3 | Excavate a `flag`-gated region (future excavation objective) | World flag set; `flag` step advances |
| 4 | Destroy terrain at boss arena (`finlay`, zone `keep`, x 0, z 100, r 14) | Operation rejected |
| 5 | Destroy all terrain in `reach` circle for `q_rib_causeway` (3, 21, r 8) | Minimum platform regenerated; step completable |
| 6 | Destroy terrain near NPC `phem` in zone `mire` | 3 m radius around NPC preserved |
| 7 | Complete `q_ashen` → `q_ashen_truth` after terrain changes in `mire` | Full quest chain completable; `excludes` (`q_ashen_mercy`) still enforced |
| 8 | Chapter 2 quests (`q_last_drummer`, `q_rib_causeway`, `q_bone_gate_watch`) with `chapter: 2` | Protection zones active only when chapter 2 content is unlocked |
