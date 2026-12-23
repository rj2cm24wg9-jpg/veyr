# What other players are seen to hold

**Why their hands were empty.** The hero model names its bones `mixamorig:RightHand`; three drops the colon on loading.
`makeMeshyPlayer` (`engine/models.ts`) looks the hands up by the file's name, finds none, and `remote.ts` hung the weapon on the
hidden code-built body instead.

`play/remote.ts` now puts other players in the skin the local player wears (`RealSkin`), whose grips already follow the visible
hands, so a held thing sits as it does for its owner. A weapon put away goes on the back. Nothing new is sent.
`scripts/remote-held-mp-check.mjs` proves it both ways round with two players, measured from the visible hand bones.

For the files' owners:

1. **`engine/models.ts`, `makeMeshyPlayer`:** ask for `mixamorigRightHand` and `mixamorigLeftHand`. `Game.ts` `stowSocket` has the
   same slip with `mixamorig:Spine2`. Neither is on a path players see any more.
2. **`Game.ts`, `netState`:** apply `Docs/architecture/held/remote-back-game-ts.patch` (one field, `bk`: the weapon on the back).
   `remote.ts` already reads it. Until then the back is told from what a player was seen to put away: right after a swap, but
   someone just met shows nothing there until their first one, and a weapon they sold may stay on it.
3. **`Game.ts`, `stowSocket`:** measures the back from whatever pose the body is in, so a change of armour in mid-stride lifts the
   player's own back weapon by some 6 cm, and over a hard cuirass its blade runs through the plate. `held.ts` `backSocket(rig, plated)`
   does neither, and takes the same rig.
