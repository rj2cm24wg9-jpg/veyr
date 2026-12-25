# The web game in Godot: what is here, what is not, what differs

The Godot game is **the same game** as the web one, moved: the same world, places, story, people, names, rules, numbers, look and
feel. Only a decision of Charlie's or the design notes in Notion ("Veyrmarch — Game Brain") may make it differ. Where the web game
and the notes disagree, say so and ask; do not make up a third version.

`migration.jsonl` says it for every system: one row a line, and every source file of `web/src` is in at least one row. Do not read
it whole; ask it (Node, from the repository root, nothing to install):

```sh
node native-godot/tools/migration.mjs find weather rain    # is it here already? Always ask before building
node native-godot/tools/migration.mjs show land-loader     # everything known about a row
node native-godot/tools/migration.mjs lane 4 missing       # a lane's rows, by state if one is named
node native-godot/tools/migration.mjs differs 2            # where Godot is not the web game: file and line on both sides
node native-godot/tools/migration.mjs counts               # how far it is
node native-godot/tools/migration.mjs --check              # is the map still true? Runs on every push
```

## Reading a row

| Field | Says |
| --- | --- |
| `state` | `works`: in the running game, and tested. `partial`: some of it, or it is not used by the running game, or not tested. `half-only`: on a branch that is not joined. `missing`: nowhere. `not-needed`: a browser matter, or the engine does it |
| `route` | The cheapest honest way over. `reuse` the file or table as it is; `tool`: convert by a script; `adapt`: port by hand and keep the rules; `engine`: a Godot feature does it; `rewrite` only where nothing can be carried over (six rows); `drop` |
| `gap` | What a player still misses, and what to watch when closing it |
| `web`, `godot` | Where it is on both sides. `trunk` is this tree, `half` the branch `claude/intelligent-feynman-qapok4`, `lane3` the branch `claude/sharp-ritchie-gqzoaf` |
| `wired`, `test` | Who calls it in the running game, and what proves it. A row may only say `works` with both |
| `diff` | Where the two are not the same. An entry with `by` is meant to differ and says who decided it; every other one is drift to put right |
| `plain` | Functions of the web game that touch neither screen nor engine: these can be converted and compared by tool |

**A change is finished when its rows are.** Put a number right: delete its `diff` entry. Decided otherwise: add `"by"` with who, when
and where it stands. Built and wired: `state`, `godot`, `wired`, `test`. The check fails when a row that says `works` points at
something that is gone, or a web file is in no row.

## What to know before touching anything

- **Two of several things.** The running game (`scripts/main.gd`) uses a small first version of the hero (`scripts/player/player.gd`),
  the foes (`scripts/combat/foe.gd`), the blows (`scripts/core/combat_rules.gd`), the village (`scripts/world/hearthfen.gd`) and the
  save (`scripts/core/save_game.gd`). Beside them stand faithful ports of the web's own that nothing in the game calls yet:
  `scripts/hero/hero.gd`, `scripts/foes/`, `scripts/rules/realm*.gd` with `scripts/core/game.gd`. Most of what differs in fighting
  comes from that alone. The faithful one stays, the small one goes: do not polish the small one, and do not write a third.
- **Two directions.** `ARCHITECTURE.md` says positions are the web's own, unchanged, +Z north. The village and all that stands in it
  turn them half round: `GameData.from_web(x, z)` gives `(-x, 0, -z)`. Until the village is made from the web's own layout, ask of
  every position which of the two it is in.
- **Numbers and words** come from `web/src` through `tools/export_data.mjs`, places and stations through the same builders the web
  game runs, rules through `tools/rules/`. A number typed by hand is how drift starts. `tests/tables` holds the tables to the web.
- **The web's own mistakes are not carried over.** Its comments sometimes disagree with its code: the code that runs decides. Things
  behind a switch that is off in the live game (axe, greatsword, equipment load, charged runs, finisher) are off here too.

## Web work that is not on `main`

It stays on its branches and is not lost; bring it straight to Godot, not to the web game first.

| Branch | Holds |
| --- | --- |
| `claude/busy-bohr-4zvn3y` | People, armour and hands: 83 files |
| `claude/vibrant-mayer-bxok4k` | Graphics and foes' bodies: 110 files |
| `claude/sharp-ritchie-gqzoaf` | Digging anywhere in the starter land: 73 files. Its `seed.sql` holds item and recipe ids that wait for a decision |
| `claude/great-heisenberg-2wyst2` | Spoken lines and audio: 67 files. Recordings are held until their licence is confirmed |
| `claude/sharp-fermat-gjchrd` | Voice chat for the browser: 17 files, for reference |
| `claude/quest-panel-phone` | Panels on small screens: 7 files |

The whole web game as it was before the move is on `legacy/threejs`.
