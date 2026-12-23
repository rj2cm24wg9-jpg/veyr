# Stevie's Flipper and Finlay's Longsword: the reward looks like what the boss was holding

Two boss rewards were drawn as the plain shape of their family. The flipper, "a grill flipper the size of a shovel, still
warm", was a grey mace, in Stevie's hand and in yours. The captain's longsword was the plain greatsword painted dark.

| Item | Now |
| --- | --- |
| `wpn_stevie_flipper` | ash handle, bent neck, a slotted plate still orange along the edge, his red and cream apron tied to it |
| `wpn_finlay_longsword` | black blade with a ground edge and worn gold letters, parrying lugs, a winged guard, gold lozenge and pommel |

The boss, your hand, your back, first person and a friend's hand all ask `weaponModel`, so each has the one look. Both have
their own icon on the reward card, in the bag and on the hotbar. Looks only: items, numbers, reach, saves, the server and
what players send each other are untouched.

## Seam

All files are new, and nothing uses them until, from `web/`:

    node scripts/boss-arms/seam.mjs --write

One import and two lines each in `weapons.ts` and `icons.tsx`, two models, two rows in `ASSET_REGISTER.csv`. It goes in
alone, or with `scripts/worn-trinkets/seam.mjs` in either order (tested).

## Cost

| | Low | Medium and High |
| --- | --- | --- |
| Flipper | 156 triangles (plain: 176), 1 draw (1) | 820 triangles, 1 draw, 87 kB |
| Longsword | 120 triangles (plain: 120), 1 draw (1) | 1,264 triangles, 1 draw, 62 kB |

## A friend's screen needs `models.ts` mended first

On `main` a friend's hands are empty whatever they hold: `engine/models.ts` looks for the hand bones by the wrong name.
The cause and a tested patch are in `Docs/programme/REMOTE-WEAPON-HANDS.md` on `claude/cookie-bram-quest-followon`. With that
patch in a throwaway build, a second client drew the flipper in the Warden's hand on Low and High; without it, nothing.
No change to `remote.ts` is needed for either weapon.

## Source and licence

Project-made in Blender by `scripts/boss-arms/make_boss_arms.py` (it borrows the maker in `worn-trinkets/make_smacko.py`). The
Drive library was searched first: it has no flipper or spatula, and its longswords and greatswords are generic, most 0.5 to 2 MB.
No generation, no spend.

## Check

`npm run mp:build && node scripts/boss-arms/loop.mjs <folder>` plays it with two clients on the local realm: Stevie falls to
the player's own blows, the reward card shows the flipper, it goes to the hand, a reload keeps it, a friend joins and looks.
Then Finlay with his sword, and the hero with it (given, not won). `PHONE=1`, `QUALITY=`, `PART=stevie|finlay`, and `HANDS=1`
once `models.ts` is mended, when a friend must see it.

Noticed, not changed: leaving a boss's arena in the few seconds while it falls means no reward card, and the bag does not
show the prize until it next refreshes. The server has it.
