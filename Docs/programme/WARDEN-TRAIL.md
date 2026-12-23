# The Warden trail: Cookie to Bram in the world

A follow-on to the two missions on `claude/festive-cannon-hlbe59` (`q_chalk_hands`, `q_warden_oath`). It adds no quest,
item, save field or server row. It reads the quest book and the world flags, and adds:

- **Pickup at Cookie.** Four wooden children by her courtyard's way out, one turned to the wall over a brass hand
  (Second Bell, chapter 1). Looking under the hand takes `q_chalk_hands` through the ordinary `vm_quest` start and
  follows it in the journal. Sera still offers it to anyone who walks past.
- **A lit hand** over the current objective: the child, each waystone, Sera, Bram. It leaves when the player is close.
- **A lasting change.** When this world's `bram` flag is set, lanterns light the fork to his grove, for everybody in it.

## Merge order and seam

1. The missions first. Without them these files show nothing.
2. `node scripts/warden-trail/seam.mjs --write` (from `web/`) adds five pieces to `Game.ts`: the import, the
   `WardenTrail` with its host, one line in `buildInteracts`, one in `worldUpdate`, one in `dispose`. The text is in
   that file; `seam.test.mjs` fails if an anchor in `Game.ts` moves.

Shared realms need the held `GP-missions-warden.sql` for the missions themselves. Until it is approved, nothing is
offered there; the wooden children still stand, and the lanterns still follow the `bram` flag.

## Cost

Children 1 draw call, lanterns 2, the hand 1. Children and lanterns are in different zones, so at most 3 at once.
No lights, no shadow casters, no textures, no new asset files: the shapes are built in code, like the waystones.
On Low the grove view measured 107 draws before Bram and 107 to 111 after (headless counts, wildlife moves them). The
forest views at the first and last stones are already over the Low budget without the trail, which adds one draw there.

## Check

`npm run mp:build && node scripts/warden-trail/play.mjs <folder>` plays the loop on the local realm with a real client
(about seven minutes; `PHONE=1` for a phone, `STOP=offer` for the pickup alone). It lists at its top what is set up and what is played.
