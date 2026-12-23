# Worn trinkets and Smacko: what you equip is what you see

Four trinkets could be worn and none showed on the hero. The most visible case is a story reward: Boe falls, his red
collar goes home to Elspeth, she gives you his bell, you put it on, and nothing changed on screen. Now:

| Item | On the hero |
| --- | --- |
| `trk_hound_bell` | hangs on red leather at the left hip, outside the cloak, and swings as you move |
| `trk_home_sapphire_amulet`, `trk_home_ruby_amulet` | a jewelled collar over the cloak (over the steel of a breastplate), a cut stone before and behind |
| `trk_home_amethyst_ring` | a ring strapped to a jewelled cuff on the sword arm; the ring alone on the hand in first person |
| `wpn_smacko` | a chewed blade with Boe's red collar for a guard, its bell still on; was a plain sword with a ball on it. New icon too |

Looks only. Items, numbers, saves, the server and what players send each other are untouched.

## Seam

All files are new, and nothing uses them until, from `web/`:

    node scripts/worn-trinkets/seam.mjs --write

It adds one import and two lines to `Game.ts`, one import and one line each to `weapons.ts` and `icons.tsx`, copies one
model to `public/models/` and appends its row to `ASSET_REGISTER.csv`. The test fails if an anchor moves. It fits beside
`scripts/thorn-maul/seam.mjs` (Bram's and Cookie's gifts) and needs nothing from either Cookie to Bram road.
`held-look.ts` is the same file, byte for byte, as on `claude/cookie-bram-quest-followon`.

## Cost

| | Low | Medium and High |
| --- | --- | --- |
| Smacko | 116 triangles (was 140), 1 draw (was 1) | 1,216 triangles, 1 draw, 104 kB |
| A trinket | 92 to 132 triangles, **no extra draw** | the same |

The hidden body the hero is posed by still issues a draw call with no triangles in it. While a trinket is worn that empty
call is skipped, which pays for the trinket's own. For the owner of `engine/realskin.ts`: `rig.mesh.layers.disable(0)`
once the skin is on would save that call for every hero, all the time (its children still draw; layers are not inherited).

## Not covered: other players' screens

Friends do not see your trinket: the shared state carries armour, not trinkets. For the owner of `play/remote.ts`: the bell
could show with no change to what is sent, because its wearer already sends `cm: 1` (calm). The jewels would need a new field.

## Source and licence

Everything here is project-made: Smacko by `scripts/worn-trinkets/make_smacko.py` in Blender, the trinkets in code
(`worn-trinket.ts`), being too small to be worth a download. The Drive library was searched first: its bell is Quaternius
(quarantined), and its necklaces are 60 kB to 1.8 MB for something 10 cm across. No generation, no spend.

## Check

`npm run mp:build && node scripts/worn-trinkets/loop.mjs <folder>` plays it on the local realm: Boe falls to the player's
own blows, Elspeth takes the collar, the bell is worn from the bag, a reload keeps it, then the jewels (`PHONE=1`,
`QUALITY=`, `FROM=bell` skips the fight; about three minutes on Low in a software renderer).
