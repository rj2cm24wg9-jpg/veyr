# HOME-ARMS: the three weapons a player forges at home

**What a player sees.** The weapons made at the Home Forge and Home Anvil stop being the family's plain shapes. The
**Hearthforged Blade** is hammered copper over a coal-black heart with a hearth flame punched into its foot; the **Riveted War
Axe** is a bright plate let over a black one, every rivet showing, with a hammer poll; the **Ember-Tip Spear** is a smith's tongs
shut for good on a point that never cooled. In the hand, in first person, on the back, in the bag, the hotbar and the craft list.

**Why these.** Grave Iron (armour, weapons and Ward), bronze, silver, gold, the shields and the amethyst staff are on
`claude/tier-trinkets-visible`; nobody had touched the forged three. Drive has other daggers, shields and staves, but nothing that
is these three, so they are modelled here in Blender from nothing: no Meshy, no third party, £0.

| Item (id unchanged) | Model | Triangles | Low tier | Plain shape before |
| --- | --- | --- | --- | --- |
| `wpn_home_forged_blade` | `shared_weapon_sword_hearthforged.glb`, 69 KB | 944 | 100 | 120 |
| `wpn_home_forged_axe` | `shared_weapon_axe_riveted.glb`, 101 KB | 1,480 | 72 | 76 |
| `wpn_home_tongspear` | `shared_weapon_spear_embertip.glb`, 47 KB | 920 | 30 | 32 |

One draw each on every tier. Low never loads the models. Looks only, but for the hotbar below: no item, recipe, stat, save, message or database change.

**A bug this found, fixed in the seam.** `systems/hotbar.ts` looks items up in `ITEMS`, which leaves out everything made at home,
so no homemade weapon, pick, salve or meal can be put on the hotbar, and a homemade weapon never shows on the back. The bag offers
the slots and silently does nothing. One word mends it (`PLAY_ITEMS as ITEMS`); saved hotbars read as before.
`systems/combat/weapon-swap.ts` has the same import, behind the `cb16` flag that is off: for its owner, not touched here.

## Putting it in

`weapons.ts`, `icons.tsx` and `hotbar.ts` belong to other lanes, so the lines wait in a script; it also copies the models and adds their
register rows. Independent of the other weapons' seams, in any order.

    node web/scripts/home-arms/seam.mjs            # does it still fit?
    node web/scripts/home-arms/seam.mjs --write    # the one step left at merge

## Checking it

`web/scripts/home-arms/loop.mjs` plays it in Single Player on the game's own save: builds and improves the forge and the anvil,
makes all three, looks at each (front, first person, behind, mid-blow), equips from the bag, puts them on the hotbar and swaps,
reloads, puts one away for another, sells the two not held, and reloads again. The materials, level 8 and the walking are set up,
not played.

- **The game has no "take off" for a weapon.** One is put away by taking up another; the stall and the chest refuse what is in hand.
- **Friends:** these are made only at a Single Player homestead, so there is no friend's view to show yet. If they ever reach the
  online realm, friends draw them through the same `weaponModel`.
- **Reloading in the very second of a sale undoes it**, goods and crowns together: Single Player saves run a little behind the
  game. The check waits 15 seconds first, and then the sale holds. That is how the save already worked; not touched here.
