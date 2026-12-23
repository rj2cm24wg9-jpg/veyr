# Soulbreaker Pickaxe and Crownbreaker Axe: what the Grave King leaves looks like it

Two Tier 7 rewards were drawn as the plain shape of their family: "a pick with a priest's blessing on the haft" was a dark
rod on a stick, "grave iron folded round the king's marrow" a plain black axe.

| Item | How it is had (unchanged) | Now |
| --- | --- | --- |
| `wpn_soulbreaker_pick` | falls with the Grave King | steel beak and chisel, a grave-iron eye with an amber light, inked linen and a wax seal on the haft |
| `wpn_crownbreaker_axe` | made at Holt's smithy from the king's marrow | bearded grave-iron blade veined dark red, on his own thigh bone, his split crown round the top |

Hand, back, first person and a friend's hand all ask `weaponModel`, so each has the one look. Both have their own icon on the
reward card, in the bag, at the smithy and on the hotbar. Looks only: items, numbers, reach, recipe, saves, the server and
what players send each other are untouched.

## Seam (held: for whoever merges)

All files are new, and nothing uses them until, from `web/`:

    node scripts/king-arms/seam.mjs --write

One import and two lines each in `weapons.ts` and `icons.tsx`, two models, two rows in `ASSET_REGISTER.csv`. It goes in alone,
or with the seams of `boss-arms` and `worn-trinkets` in any order (tested), and it fits `claude/remote-gear-complete` too.

## Cost

| | Low | Medium and High |
| --- | --- | --- |
| Pickaxe | 44 triangles (plain: 44), 1 draw (1) | 1,144 triangles, 1 draw, 110 kB |
| Axe | 74 triangles (plain: 76), 1 draw (1) | 1,204 triangles, 1 draw, 108 kB |

## A friend's screen

On `main` a friend's hands are empty whatever they hold. `claude/remote-gear-complete` mends that. With this seam put on that
branch in a throwaway build, a second client saw the axe in the Warden's hand on Low and on High, with nothing further to change in
`remote.ts` or `models.ts`. So the older patch in `REMOTE-WEAPON-HANDS.md` is not needed once that branch is in.

## Source and licence

Project-made in Blender by `scripts/king-arms/make_king_arms.py` (it borrows the maker in `worn-trinkets/make_smacko.py`). The
Drive library was searched first: its pickaxe and battle axes are generic, most of the axes 0.35 to 2 MB, and none has the
bone, crown and marrow or the blessing the items describe. No generation, no spend.

## Check

`npm run mp:build && node scripts/king-arms/loop.mjs <folder>` plays it with two clients on the local realm: the king falls to the
player's own blows, the card shows the pick, it is taken in hand, the smithy makes the axe of the marrow he left and it goes
to the hand, a reload keeps it, a friend joins and looks. `GIVEN=1` skips the fight, `PHONE=1`, `QUALITY=`, and `HANDS=1` where friends'
hands are mended, when a friend must see it.
