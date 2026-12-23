# W02 — starter terrain cut

Open Single Player with `?w02=1` and equip a Stone Pick or better. The editable patch is west of Hearthfen (overworld x −76 through −60, z 12 through 28). Look at a rock face or tilt the view down and use Interact when “Excavate rock” appears. Both camera modes work; at maximum downward tilt the third-person pick ray points almost straight down from the character. Cut shallow neighboring steps to walk out. If you dig a shaft too deep to climb, look up until “Climb out of the starter cut” appears and use Interact to return to intact ground. There are no respawn timers or edits outside the patch.

**What the rock pays:** a plain block gives 1 Stone; a block of a pocket gives 2 of its ore. The pockets are fixed (`world/excavationOre.ts`): copper breaks the surface near x −71, z 17; tin and coal are buried. Copper and tin take a Stone Pick, coal a Copper Pick. Each cut and its yield are one transaction (`net/excavation-save.ts`), which checks reach, the equipped pick and protection again; a refused cut puts the block back. What a full bag cannot take lies on the pit floor. Cuts saved before this keep their holes and are not paid for. Check it with `node scripts/excavation-ore.mjs --url <preview> --out <dir>` (`--touch` for a phone).

**B2 audit:** Compared `devin-b2-v05-cave-prototype@1f2fafdc2acb19e778a8a180e98cc1a012da0f97`. Reused its approach of gating a solo rock interaction on the equipped pick and keeping the rendered obstruction and collision in sync. Used main's existing mining swing, hit timing and Stone tier check. Did not cherry-pick B2's mine-only depth bands, respawning rockfall or fixed gate geometry: they cannot represent persistent arbitrary cuts or meet an outdoor terrain seam.

**Model and limits:** Sparse 8 × 8 m horizontal chunks hold removed 2 × 2 × 0.5 m terrain-relative blocks (maximum 8 layers and 128 edits). The original top triangles are removed only where breached; newly exposed sides and floors share the exact terrain sample positions and diagonal. One existing terrain mesh/material covers both the cut and the untouched world. The local player uses the same occupancy to walk on floors, climb 0.5 m ledges and reject taller walls or insufficient clearance. This is not NPC navigation, a physics-based fall system, or a general-purpose terrain editor. The prototype replaces this terrain mesh's geometry when an edit changes; rebuild timing includes that work, not just face emission.

**Save and scope:** Optional `excavation.v1.<world UUID>` JSON in the existing `vm_solo_meta` PGlite snapshot; absent or unreadable values start with intact terrain. Entries are checked again on read. No schema or migration change. The world owns the local edits, so characters in that same solo world share them. Hosted realms cannot edit or load this state. W03 would need server authority over reach, tool and protection, durable edit ordering/deduplication, versioned chunk snapshots/deltas and collision agreement, rather than trusting client edits.

**W01/Q05:** W02 uses W01's four surveyed roads (half-widths 3.4, 3.4, 2.8 and 2.8 m) and derives overworld quest reaches, arena radii, portals, returns, shrines, and spawn/settlement points from their current definitions. For point-only survey records, the starter policy uses a 2 m footprint (3 m at the Hearthfen bell). The surveyed anchors are outside the current cut; locally the east approach and the west climb-out landing are protected, not marked as W01 survey records. The protection projects footprints onto 2 m terrain columns and uses actual mesh heights, from the highest corner down to 4 m below the lowest corner. Both a strike and the v1 reader apply the same `ProtectedVolumeCheck`. Legacy snapshots keep compatible edits but cannot restore protected undercuts.

Run `node scripts/w02-excavation.mjs --url <preview> --out <evidence-dir>` from `web/` for desktop and landscape touch in both cameras. `--measure-only` samples the untouched cut, including on the pre-protection build. Report main + shadow draws and triangles from the same Low view. Headless counts and CPU rebuild readings do not establish physical-device frame time or live signed-in sync.

[Owner-only Drive findings](https://docs.google.com/document/d/1tDp5fTHX22r3i1z4uHwF7D4fcvQTq1PzW5WbvbdApHk/edit).

**Drive-first review:** Checked the [master catalogue](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view), [Texture/PBR → terrain-ground](https://drive.google.com/drive/folders/1xMWUMaRvqu8skzjVJm6BTQt7GSZdqmT1), [Ready](https://drive.google.com/drive/folders/1TvWlJyZGfxyC13mCFuLyz2vD_3sAPLsk) and [Meshy stuff → Free Assets → Textures and Materials](https://drive.google.com/drive/folders/1Rb3DLPUEOn6oi-VHSKpjUHcB2MyCaMPT). Considered [Poly Haven rock_ground](https://drive.google.com/file/d/1WmzCscWoZrnDNZ8oRM2nfngcaT4iFaq7/view) and [ambientCG Ground106](https://drive.google.com/file/d/1hTmRck7RqSnST6VuoNMm465irBUuSI-n/view), both CC0. No new asset shipped: these packs would need separate sampling/material work to match the shipped terrain, while existing Painted Dusk soil/rock splats give the seam a shared material and preserve the single terrain draw. Blender does not help generate or verify an editable runtime mesh; no model import or export in W02.

### B1 Low profile handoff · ff3989e

Run the production preview locally with Playwright 1.62.1, Chromium 156 (SwiftShader), seed 41 and the existing W02 harness:

```sh
node scripts/w02-excavation.mjs --url http://127.0.0.1:4173/ --out /tmp/w02 --screenshots --attribute
```

Use main plus shadow to compare against 1,150 draws. The harness restores full rendering for each measurement. Keep other passes separate. The seven rebuild readings time JavaScript terrain work, including scheduling delay, on a shared two-CPU environment. These are neither GPU frame times nor a controlled comparison with 364c7ad. The supplied earlier 2,003 draws and 9.3 ms lack matching per-view traces here.

The first desktop run passed pick refusal, seven cuts, cross-chunk excavation, walking out, protected return lane, reload, collision and emergency exit. Both captures show the same ground before and after the cut. The full ground grid is traversed for each edit and computeVertexNormals runs on the combined geometry before restoring the original surface normals (engine/terrain.ts:221–262). Profile local index updates and isolated cut-face normals next. Require face, seam, collision and reload parity before replacing the current path.

W01 boundary: share authored layout footprints and terrain datum with A1. Keep B1's existing starter protection until versioned mask parity is reviewed. Do not wire A1's provisional bands into excavation from this profiling branch.

| Low view | Main + shadow draws before → after | Triangles before → after | Seven rebuilds in ms, edit order |
| --- | --- | --- | --- |
| 1440×900 first | 189 → 191 | 307023 → 307501 | 41, 60.7, 71.1, 82.1, 31, 40.9, 56.8 |
| 844×390 touch first | 194 → 196 | 313059 → 313537 | 31.2, 45.5, 30.7, 28.4, 19.8, 38.2, 21.9 |
| 1440×900 third | 115 → 120 | 269656 → 273588 | 77.3, 72.3, 105, 21.1, 31.8, 32, 45.7 |
| 844×390 touch third | 121 → 128 | 276410 → 287986 | 65.7, 81.2, 39.9, 55.3, 25.1, 23.3, 20.9 |

All four runs passed the complete route and reported zero browser errors. Inspected eight captures. On mobile third person the Homestead label appears partially covered by the top controls. Recheck that HUD overlap on hardware. The rendered scene includes more than the terrain, so triangle changes cannot be attributed solely to the cut. Shadow calls were zero. Draw budget passed in these views. All 28 rebuild samples exceeded 6 ms, so timing remains open. Build and 17 focused excavation, static prop, Low and starter tests passed.
