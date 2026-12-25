# Models in the Godot game

Every model under `native-godot/art/`, where it came from, on what terms, what was changed and what it replaced. Meshy models
are CC BY 4.0 (`Docs/art/evidence/meshy-licence-decision-2026-12-11.md`): credited in `CREDITS.md` and in the game under
Controls. Triangles are per body or thing.

## People (`people/`), made by `tools/people`

Cut, skinned to one 16-bone skeleton and given four clips (Idle, Look, Walk, Talk) in Blender. The clips are the live game's
Mixamo ones, baked into each body. Coats are 1024 px, kept in the console's compressed formats.

| File | Who | Source | Licence | Triangles | Changed |
| --- | --- | --- | --- | --- | --- |
| `tanic` | Tanic | Meshy character skin, by way of `web/public/models/shared_npc_tanic_a.glb` | CC BY 4.0 | 9,384 | colours |
| `penn` | Old Penn | Drive, `Meshy_AI_The_Weary_Peasant_20261207` | CC BY 4.0 | 10,000 | colours, thinned |
| `corrin` | Corrin | Meshy "Jovial Craftsman", by way of `shared_npc_jovial_a.glb` | CC BY 4.0 | 9,876 | colours |
| `edda` | Edda; with `wife_coat`, the miner's wife | Drive, `Meshy_AI_Village_Maiden_T_Pose_20261120` | CC BY 4.0 | 4,297 | colours, height |
| `wren` | Wren | Meshy "Forest Apprentice", by way of `shared_npc_apprentice_a.glb` | CC BY 4.0 | 4,062 | colours, hair |
| `mabry` | Old Mabry | Drive, `mint_medieval-peasant-woman` (mint.gg) | CC0 1.0 | 10,000 | colours, thinned |
| `mara` | Mara | Drive, `mint_female-welder` (mint.gg) | CC0 1.0 | 9,999 | torch taken away, mask made a kerchief, a hammer (built here) |
| `bramble` | Captain Bramble | Drive, `mint_medieval-town-guard` (mint.gg) | CC0 1.0 | 10,000 | coat dyed moss green |
| `sera` | Sera | Drive, `mint_elf-archer-character` (mint.gg) | CC0 1.0 | 10,000 | ears and bow taken away |

They replaced the cone-and-ball figures of the greybox.

## Quest places (`places/`), made by `tools/places`

| File | Where | Source | Licence | Triangles | Replaced |
| --- | --- | --- | --- | --- | --- |
| `fire` | the stilt camp's fire | Drive, `Meshy_AI_fire_pit_20261116` | CC BY 4.0 | 2,600 | a glowing cone |
| `hide` | shelters in the stilt camp | Drive, `Meshy_AI_10k_Low_Poly_Common_Dwelling_Tent_A_20261124` | CC BY 4.0 | 2,600 | flat boards |
| `stone` | shrine, first hearth stone, rubble at the bridge | Poly Haven, namaqualand_boulder_03, by way of `over_rock_boulder_namaqualand3_lod1.glb` | CC0 1.0 | 700 | tubes and boxes |
| `skep` | Penn's hives | this repository, `over_prop_honeyshelf_a.glb`, the hive alone | project | 382 | stacked tubes |

## Still built in code, and why

| Thing | Why |
| --- | --- |
| Kingsbridge and its timber patch | The Meshy bridge in the game is a parapet with no way over it. `Meshy_AI_Rustic_Bridge_Designs_20260907` in Drive is 18 MB and the Drive connection passes 10 MB at most. The small bridges there (`3dassets_stone_bridge_01`, `3dassets_rope_bridge_01`, Kenney's) are other packs whose terms are not checked for this game. |
| Huts on stilts, skull posts, hive stands | A search of Drive by name (hut, stilt, treehouse, cabin, totem, watchtower) found none that fits. |
| Flames | They must glow and flicker with the light; the fire pit has none of its own. |
