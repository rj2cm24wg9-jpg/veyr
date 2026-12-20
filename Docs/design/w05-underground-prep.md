# W05: Lanternvein descent prep

The [tracker row](https://app.notion.com/p/43c9e6f3587b81379e8cef07e2e8715b) is Queued and unassigned. W03, W04 and E02 remain dependencies of the full pilot. This is a solo-only, `?w05=1` prep slice in the existing Lanternvein Mine, not the generated cave pilot.

The quarry portal leads into the existing sloping mine. Break the first rockfall with a Stone Pick or better; the upper gallery has exposed copper. Break the second with a Copper Pick or better; a previously hidden coal seam becomes visible and uses the normal mining swing, inventory limits, drops and ore respawn. The rockfalls themselves do not respawn or drop items. They share open/closed state between visuals and collision.

- **W02 `456c862`**: cherry-picked intact as the branch foundation. Reused its mining hit window, tool-damage rules and additive per-world solo metadata pattern. Its starter patch remains separately opt-in; Lanternvein does not extend W02's open-air heightfield cuts into an underground voxel simulation.
- **B2 `1f2fafd`**: adapted the upper/deep tool bands, three-hit rockfall and synchronized visual/collision gate. Replaced the immediate interaction hit, temporary respawn and separate procedural wall with a timed mining swing, persisted removal and the shipped rubble kit in the existing dressing batch.
- **Save**: `cave.v1.<world UUID>` adds the two rockfall HP values to existing solo metadata, with no schema or old save rewrite. In an older save already below a seal, it opens for that visit so the player can return to the mouth. The existing mining persistence continues to own the seam and ore inventory. The flag has no effect on gate rules in hosted realms.

## W12 relocation seam

Zone interactions can call `await env.movePlayer({ zone: "mine", x, z })`. Use world X (mine origin + local X) and the current zone; the game picks the landing floor and uses the existing solo position save. This is an endpoint move, not cross-zone travel. It refuses non-solo sessions, unavailable players, invalid coordinates, blocked landings and landings past closed W05 seals. A local position write failure is reported without moving the avatar. In the browser harness, the same function is exposed as `window.__veyr.movePlayer` with `?bench=1`. W05 seals remain opt-in with `?w05=1`.

## Drive and art

Checked the [vault START HERE](https://drive.google.com/file/d/1gqlnW42K8MGfqUFRbck2IyVUQ1Px2j11/view), [master catalogue](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view), and [Meshy stuff](https://drive.google.com/drive/folders/1urlWF-UcIq6prLWEuNBs_ObmN4eL73vB). The texture candidates in the vault texture folder were [`polyhaven_rock_ground_1k.zip`](https://drive.google.com/file/d/1WmzCscWoZrnDNZ8oRM2nfngcaT4iFaq7/view) (Poly Haven, CC0) and [`ambientcg_Ground106_1K.zip`](https://drive.google.com/file/d/1hTmRck7RqSnST6VuoNMm465irBUuSI-n/view) (ambientCG, CC0). Neither is a match for the existing cave's baked vertex-light pipeline. No new Drive asset was needed or shipped. The seals use the project's registered `web/public/models/shared_cave_speleothems_a.glb` (`rubble_a`) and existing amber/violet cave lighting. No new model, texture or Blender export. Each seal uses the triangle allocation of ten ordinary rubble placements in the same batch; clearing it reduces the batch's submitted range without a remesh.

## Low verification

These are headless whole-frame draw calls / triangles, using the same build with the flag off → on. The closed upper seal matched at 61 / 60,772 on desktop and 62 / 60,900 on touch mobile. After the deep seal opened, the descent moved from 48 / 60,308 → 48 / 57,826 on desktop and 54 / 60,476 → 54 / 57,994 on mobile. The mine geometry gained no draw call; the equipped feature shots sometimes added one draw in the other pass. Entrance counts varied with streaming and are not a stable baseline. Gate strikes have no chunk rebuild; physical-device frame cost still needs measurement.

## Five-layer path (proposal, not shipped)

1. **Weathered adits:** stone tools, copper/tin, lamplit returns to the surface.
2. **Old galleries:** copper tools, coal/amethyst, side routes and marked ladders.
3. **Flooded workings:** iron tools, iron/silver/gold, traversable alternatives to drowned passages.
4. **Violet rifts:** high-tier tools, black iron, lava/poison hazards with readable bypasses.
5. **Sealed depths:** endgame tools, grave iron, handcrafted landmarks with verified exits.

After W02/W03 integration, seed a versioned graph of rooms, slopes and shafts; reserve protected W01/W04 anchors and their access routes before carving. Validate every entrance has a tool-appropriate return path, every required tool is obtainable above its gate, and procedural branches cannot bypass protected anchors. E02 should validate stable node/material IDs and reward tables. Emit exposed deposits at walkable faces; keep buried deposits server-side until the authoritative edit exposes them. For W03, couple each edit/reveal/yield to a revision and idempotent receipt; replay sparse deltas after reconnect and test two clients, contested strikes, exits and neighboring chunk collision. Only then consider scaling terrain or measuring a generated cave on the Q05 route.
