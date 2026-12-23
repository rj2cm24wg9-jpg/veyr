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
2. **`Game.ts`, `netState`:** add `bk: stowedId ?? ""`. `remote.ts` already reads it. Until then the back is told from what a
   player was seen to put away: someone just met shows nothing there until their first swap, and with three or more weapons, or
   after one is dropped, it may show a different one from theirs.
3. **`claude/remote-gear-complete`** also puts other players in this skin and adds blows, work and wool. Whichever merges second:
   keep that branch's `remote.ts` and add `away`, `stowed`, `back` and `bk` from here; `held.ts` here is that file plus `STOW`
   and `backSocket`.
