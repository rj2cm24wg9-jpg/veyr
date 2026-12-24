# Crownbreaker Axe: made of the Grave King's marrow, and looks like it

The Soulbreaker Pickaxe, his other prize, is drawn with the rest of the picks (`tier-tools.ts`).

| Item | How it is had (unchanged) | Now |
| --- | --- | --- |
| `wpn_crownbreaker_axe` | made at Holt's smithy from the king's marrow | bearded grave-iron blade veined dark red, on his own thigh bone, his split crown round the top |

Hand, back, first person and a friend's hand all ask `weaponModel`, so it has the one look. It has its own icon in the bag, at the smithy and on the hotbar. Looks only: items, numbers, reach, recipe, saves, the server and
what players send each other are untouched.

## In the game

`weapons.ts` and `icons.tsx` ask for each by its item id; `own-look.test.ts` fails if one is left out.

## Cost

| | Low | Medium and High |
| --- | --- | --- |
| Axe | 74 triangles (plain: 76), 1 draw (1) | 1,204 triangles, 1 draw, 108 kB |

## A friend's screen

On `main` a friend's hands are empty whatever they hold. `claude/remote-gear-complete` mends that. With these put on that
branch in a throwaway build, a second client saw the axe in the Warden's hand on Low and on High, with nothing further to change in
`remote.ts` or `models.ts`. So the older patch in `REMOTE-WEAPON-HANDS.md` is not needed once that branch is in.

## Source and licence

Project-made in Blender by `scripts/king-arms/make_king_arms.py` (it borrows the maker in `worn-trinkets/make_smacko.py`). The
Drive library was searched first: its battle axes are generic, most of the axes 0.35 to 2 MB, and none has the
bone, crown and marrow the item describes. No generation, no spend.

## Check

`npm run mp:build && node scripts/king-arms/loop.mjs <folder>` plays it with two clients on the local realm: the king falls to the
player's own blows, the smithy makes the axe of the marrow he left and it goes
to the hand, a reload keeps it, a friend joins and looks. `GIVEN=1` skips the fight, `PHONE=1`, `QUALITY=`, and `HANDS=1` where friends'
hands are mended, when a friend must see it.
