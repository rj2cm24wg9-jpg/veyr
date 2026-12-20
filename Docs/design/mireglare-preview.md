# Mireglare — solo elite preview

Fresh main: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.

## Tracker

The [tracker's unfiltered default view](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64?v=43c9e6f3587b81a180cb000cfe9d96cd) returned 53 active rows and no next page. In dependency order, no eligible unowned work remained:

| Orders | Why not picked |
| --- | --- |
| 1–10 | Q01 delivered at `58b422d`; Q03 is on main. Q05, W01 and P02 are blank in the tracker but have B3/A1/A3 branches at `2ffadd5`, `5baa392`, and `769576d`. W02 has B1 work at `456c862`; the other rows are assigned. |
| 11–29 | P04/E01/S01/E02 have Lane A branches. W10 and W04 overlap branches `3c118bf` and `4c149df`. W11 moved to Astra Review at `29b3c14`; E03 `cc2848b` and E04 `e78334e` both fail main ancestry. Other blank rows overlap prior lane work or depend on unfinished terrain, equipment or realm work. |
| 30–53 | P06, S03 and W07 are in Astra Review. W14/W06 overlap B1 prep. Later unowned rows need unfinished terrain, tier, weather or finale work. B09 needs Charlie’s settlement/trade decision. |

Flintfang, Siltbound, Waylay, Dirge, Kennel Echo, Veinmend and Stillwake are delivered previews. Patternkeeper (`666c000`) remains proposal-only; Charlie owns its identity, art and database decisions. No tracker edit.

## Encounter

`?mireglare=1` will apply only in Single Player to the existing Drowned One `md4` (Mire-local 40, 30), outside boss arenas. Siltbound uses `md3`. Mireglare warns “Turn away” before checking the player's **character facing** once. A character looking toward Mireglare can be hit; turn sideways or away before the tell ends, then turn back during recovery. The ground marker shows reach, not a mandatory exit. Neither camera orbit alone (in third person) nor staying still while facing Mireglare is the counter. Ordinary close attacks, loot and XP are retained. No spawn, seed, migration, authority or save change.

Rechecked remote heads. Loosehem `f5b2e4a` now has a real-among-decoys interrupt; Twice-Oathed `3cd4623` changes attacks by phase; Cart Hall Wolf `17ff7d5` pounces; Lanternvein Deep Wolf `2fb59ba` has cave snap. Patternkeeper reads a player's previous melee class. Stillwake samples displacement over time; Mireglare samples orientation at resolution. Tollbreaker guards from its own front and ripostes; Mireglare checks the **player's** facing without requiring a hit or guard. Siltbound's ring depends only on spacing. The [previous comparison](https://github.com/rj2cm24wg9-jpg/veyr/blob/666c000/Docs/design/patternkeeper-proposal.md#distinction-audit) covers the other prior encounters (sweeps, beams, lane pulses, ground fields, heals, tethers, rituals and terrain traps), none of which resolve on player facing.

Drive was searched first. Use the existing procedural Drowned One rig and its animations, not a third-party GLB; no licence claim on search hits and no asset intake or Blender processing. £0.
