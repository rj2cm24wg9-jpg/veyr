# What other players see you wearing

Each network tick carries `w` (weapon id), `sh` (shield) and `ar` (five letters: head, chest, hands, legs, feet).
`play/remote.ts` draws them; `scripts/remote-gear-mp-check.mjs` proves with two players that the peer's body equals the wearer's
own; `scripts/remote-gear-cost.mjs` counts what one more geared player costs.

## Fixes that belong to the files' owners

1. **`Game.ts`, the network tick (`sh: P.shield ? 1 : 0`).** It says that a shield is worn, not which. Today every shield is
   drawn as the same round wooden one for its wearer too, so nothing looks wrong yet. `claude/tier-helms-visible` gives each
   shield its own look and already sends `shieldCode(...)`: that is the right fix. `remote.ts` here accepts any number.
2. **Merging `claude/tier-helms-visible` (90c65e8b).** Conflicts: `Game.ts`, `play/gear.ts`, `play/remote.ts`.
   - `Game.ts`: keep this side (`loadShield({ id: shield.def, ... })`). Their `resolveMeshy18Held` limits the wooden model to
     wooden shields, and `play/held.ts` now centres it the way their code did.
   - `play/gear.ts`: take their `LETTERS`, keep `const WOOL = "c"` and the line about it.
   - `play/remote.ts`: keep this side whole. Theirs gives the realistic body only to players with armour on, which is where "a
     shield with no armour is invisible" comes from. Then in `gear()`: import `shieldSent` from `./weapons`, set
     `const id = shieldSent(sh)`, and use `weaponModel(id)` and `loadShield({ id, family: "shield", moveset: "shield" })`.
   A trial merge done this way type-checked, and the two-player shield part passed with a different shield drawn for each tier.
3. **Realm: no call takes an item off online.** Single player has "Take off"; online a piece can only be swapped. It needs a new
   server function, so a migration that has to be approved. The check uses a test-only route in `server/dev-server.mjs`.
4. **`Game.ts`, the weapon stowed on the back.** It is a hotbar item, not equipped gear, and is not sent, so peers do not see it.

Trinkets have no model on the wearer either.
