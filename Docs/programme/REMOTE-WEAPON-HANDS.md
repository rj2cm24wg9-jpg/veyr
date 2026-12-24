# Remote players' hands are empty: cause and tested patch

For the owner of `web/src/game/engine/models.ts`. Nothing here is applied; the change is
`web/scripts/remote-weapons/models.patch` (from the repository root: `git apply web/scripts/remote-weapons/models.patch`).

**What players see.** In a shared realm a friend's sword, axe, maul or shield is never drawn on their hero.

**Why.** `makeMeshyPlayer` asks for `mixamorig:RightHand` and `mixamorig:LeftHand`. three's `GLTFLoader` cleans node names
(`PropertyBinding.sanitizeNodeName`), which drops the colon, so both lookups fail. `handR` stays empty and
`play/remote.ts` (`this.actor?.handR ?? this.rig.sockets.gripR`) hangs the weapon on the code-built body, which is hidden.

**Why the name alone is not enough.** The rig's bones are in centimetres, so a weapon put straight on the bone comes out a
hundred times too large. The patch puts a small grip group in the palm that undoes the bone's scale (measured: 100) and
turns the weapon to the hand.

**Seen in a throwaway build** (phone size, Low): sword, maul and iron axe at the right size, held in the right hand; the axe
followed the arm through a light swing; the shield on the left hand; type check clean; the patch applies to main at `e1d198f4`.

**Left to the owner**

- At rest a weapon lies level across the hips. It reads, but the right hand's `-2.1` is the number to tune.
- The shield lies rather flat; `remote.ts` turns it by a quarter turn already, so tune the left hand's angle with that.
- **A bow did not show** in the picture with a hunting bow. The cause was not looked for; check it before calling this done.
- Only the light swing was looked at: not heavy blows, blocking, riding or a real phone.
- `Game.ts` `stowSocket` looks up `mixamorig:Spine2` the same way, for a local player on this rig.
- Each visible weapon is a draw call on a friend that was not there before (the shield another): count Low with a full party.
