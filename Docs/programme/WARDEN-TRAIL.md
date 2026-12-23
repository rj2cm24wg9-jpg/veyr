# The Warden trail: Cookie to Bram in the world

A follow-on to the two missions on `claude/festive-cannon-hlbe59` (`q_chalk_hands`, `q_warden_oath`). It adds no quest,
item, save field or server row. It reads the quest book and the world flags, and adds:

- **Pickup at Cookie.** Four wooden children by her courtyard's way out, one facing the wall over a brass hand.
  Looking under the hand takes `q_chalk_hands` through the ordinary `vm_quest` start and
  follows it in the journal. Sera still offers it to anyone who walks past.
- **A lit hand** over the current objective: the child, each waystone, Sera, Bram. It leaves when the player is close.
- **A lasting change.** When this world's `bram` flag is set, lanterns light the fork to his grove, for everybody in it.

## After Bram

Once the oath is handed in, the lit hand has two more stops. None of it is a quest and nothing is granted.

1. **The maul.** Bram's reward puts it in the player's hand, as the game already does; no code here.
2. **Sera's last word.** The hand returns to her. She says her own shipped news of Bram, then one of Hearthfen's shipped
   remarks on the maul if it is in hand (`BOSS_NEWS`, `TROPHY_REMARKS` in `npc-reactions.ts`).
3. **The grove again.** The hand goes to the grove. Coming back to it sends embers up from each lantern and then from the
   shrine, with the words Bram's reward screen already uses. Then the hand goes out for good; the lanterns stay.

How far a character has got is one `localStorage` key on the device (`veyrmarch.wardenEpilogue.<character>`), beside
the followed quest. On another device they hear Sera once more. No save, server or shared-world state is touched.

## Story status

The Second Bell pages are not approved, so nothing here tells that story. The turned child's text says only what can be
seen. The **figure itself** (a wooden child facing the wall over a brass hand) was drawn from those pages and still
needs Charlie's yes or a different prop before merge. The missions' own dialogue belongs to the other branch.

## Merge order and seam

1. The missions first. Without them these files show nothing.
2. `node scripts/warden-trail/seam.mjs --write` (from `web/`) adds six pieces to `Game.ts`: the import, the
   `WardenTrail` with its host, one line in `buildInteracts`, Sera's last word in `talkTo`, one line in `worldUpdate`, one in `dispose`. The text is in
   that file; `seam.test.mjs` fails if an anchor in `Game.ts` moves.

Shared realms need the held `GP-missions-warden.sql` for the missions themselves. It is not approved, so nothing is
offered there; the wooden children still stand, and the lanterns still follow the `bram` flag.

## Cost

Children 1 draw call, lanterns 2, the hand 1. Children and lanterns are in different zones, so at most 3 at once.
No lights, no shadow casters, no textures, no new asset files: the shapes are built in code, like the waystones.
On Low the grove view measured 107 draws before Bram and 107 to 111 after (headless counts, wildlife moves them). The
forest views at the first and last stones are already over the Low budget without the trail, which adds one draw there.

## Check

`npm run mp:build && node scripts/warden-trail/play.mjs <folder>` plays the loop on the local realm with a real client
and `epilogue.mjs` the part after Bram
(six to eight minutes each; `PHONE=1` for a phone, `STOP=offer` for the pickup alone). It lists at its top what is set up and what is played.
