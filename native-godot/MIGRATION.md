# The web game in Godot: what is here, what is not, what differs

The Godot game is **the same game** as the web one, moved: the same world, places, story, people, names, rules, numbers, look and
feel. Only a decision of Charlie's or the design notes in Notion ("Veyrmarch — Game Brain") may make it differ. Where the web game
and the notes disagree, say so and ask; do not make up a third version.

`migration.jsonl` says it for every system: one row a line, and every source file of `web/src` is in at least one row. Do not read
it whole; ask it (Node, from the repository root, nothing to install):

```sh
node native-godot/tools/migration.mjs find weather rain    # is it here already? Always ask before building
node native-godot/tools/migration.mjs show land-loader     # everything known about a row
node native-godot/tools/migration.mjs lane mining missing  # a lane's rows, by state if one is named
node native-godot/tools/migration.mjs differs mining       # where Godot is not the web game: file and line on both sides
node native-godot/tools/migration.mjs plan                 # every ticket of the roadmap: how far, whose, after which
node native-godot/tools/migration.mjs plan 10              # one ticket as a checklist
node native-godot/tools/migration.mjs plan mining          # all a lane has left to bring over, ticket by ticket
node native-godot/tools/migration.mjs waits                # Godot branches that are not in main yet, and what each brings
node native-godot/tools/migration.mjs unmerged chest       # web work the live game never had: by word, by lane, or all of it
node native-godot/tools/migration.mjs counts               # how far it is
node native-godot/tools/migration.mjs --check              # is the map still true? Runs on every push
node native-godot/tools/migration.mjs join                 # a merge stopped at migration.jsonl: takes both sides' changes
```

## The plan

`migration_plan.jsonl` lays the rows over the tickets of the roadmap in Notion, in the order they are picked up. A number such as 10
is `GB-GODOT-10` there: a planning number, the tracker stays the one list of work. The plan says of each row

- **whose it is.** The lanes are the ones Charlie gave out on 26 Dec 2026, by name. The number in a row's own `lane` is the older
  division; where the two disagree the plan is right.
- **which ticket brings it.** Ticket 0 holds what is in the web game and in no ticket, and says which ticket each goes best with.
  Those are part of the same game too: they need a ticket, or Charlie's word to leave them out.
- **how its 3D is made**, if it needs a shape: a finished model from Charlie's Drive or from the web game, named; Blender; or code,
  with the reason. The best result decides, and Drive is looked through first. Register what you use in `ASSETS.md`.
- **what already stands on a branch.** `waits` names the Godot branches that are not in `main` yet, each read at one commit, and how
  far each row is there. `find`, `plan` and `differs` say it beside the row: look there before you begin. Whoever puts a branch into
  `main` puts its rows right in the same go and takes its line out of the plan, or tells the migration lane the facts.

In which order the branches go into `main` is not here: the integration session keeps that.

## Reading a row

| Field | Says |
| --- | --- |
| `state` | `works`: in the running game, and tested. `partial`: some of it, or it is not used by the running game, or not tested. `half-only`: on a branch that is not joined. `missing`: nowhere. `not-needed`: a browser matter, or the engine does it |
| `route` | The cheapest honest way over. `reuse` the file or table as it is; `tool`: convert by a script; `adapt`: port by hand and keep the rules; `engine`: a Godot feature does it; `rewrite` only where nothing can be carried over (six rows); `drop` |
| `gap` | What a player still misses, and what to watch when closing it |
| `web`, `godot` | Where it is on both sides. `trunk` is this tree, `half` the branch `claude/intelligent-feynman-qapok4`, `lane3` the branch `claude/sharp-ritchie-gqzoaf` |
| `wired`, `test` | Who calls it in the running game, and what proves it. A row may only say `works` with both |
| `diff` | Where the two are not the same, or where Godot has something nobody asked for. `notes` is what the design notes in Notion say of it: `silent` or `as web`, and the web's value stands; anything else is a value of their own. `by` says who wanted Godot's way. "For Charlie to confirm" stands on a draft page only: leave it as it is, and do not build more on it |
| `plain` | Functions of the web game that touch neither screen nor engine: these can be converted and compared by tool |

**A change is finished when its rows are.** Put a number right: delete its `diff` entry. Decided otherwise: add `"by"` with who, when
and where it stands. Something new that differs: write it down here the same day, with its `notes`. Built and wired: `state`,
`godot`, `wired`, `test`. The check fails when a row that says `works` points at something that is gone, or a web file is in no row.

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

## The same line, another answer

Measured in Godot 4.8 and Node 22. Everything not listed gave the same answer in both.

| Written | TypeScript | GDScript | So |
| --- | --- | --- | --- |
| `5 / 2` | 2.5 | 2 | `5.0 / 2` |
| `2 ** -1` | 0.5 | 0 | `2.0 ** -1` |
| `Math.round(-2.5)` | -2 | `round(-2.5)` is -3 | `floor(x + 0.5)` |
| `-7.5 % 5` | -2.5 | an error: `%` is for whole numbers | `fmod(x, y)` |
| `1 << 31` | -2147483648 | 2147483648 | keep 32 bits: `& 0xffffffff`, take off 2^32 above 2^31 |
| `Math.imul(a, b)`, `x >>> 0` | 32 bits | 64 bits | `(a * b) & 0xffffffff` |
| `String(3)` where 3 is a decimal | `3` | `3.0` | `str(int(x))` |
| `String(0.1 + 0.2)` | `0.30000000000000004` | `0.3` | never compare by text |
| `Number("12abc")` | NaN | `int("12abc")` is 12 | ask `is_valid_int()` first |
| `[3, 10, 1].sort()` | 1, 10, 3 (as text) | 1, 3, 10 | the web nearly always gives its own compare |
| equal rows in `sort` | stay in order | may change places | compare the place in the list last |
| keys of `{b, a, 10, 9}` | 9, 10, b, a | b, a, 10, 9 | sort where the order matters |
| `if ([])`, `if ({})` | true | false | say what is meant: `== null`, `is_empty()` |
| `list[-1]` | undefined | the last one | look at the index first |
| the length of a flame sign (one emoji) | 2 | 1 | count letters, not halves |
| a local changed inside a function in it | changes | does not | an array, a dictionary, a member |
| `[1].includes(1)`, the list from JSON | true | `[1.0].has(1)` is false | `int()` on the way in |
| 0.1 in a position | 0.1 | 0.10000000149 | `is_equal_approx` |

## Web work that the live game never had

Some 350 branches hold work on the web game that never went into its `main`. What of it is worth knowing stands in
`migration_plan.jsonl`, one line for each find: what a player would get, branch, commit and files, whose it would be, and what is to
become of it. `migration.mjs unmerged` lists it, and `find` names it beside the row it belongs to.

- **The live game comes first.** Nobody who plays it knows any of this. `chosen` is asked for by its ticket already. `recommended`
  and `ask` wait for Charlie's yes: do not build them before, and do not build your own version of them either.
- **Read it in its commit**, not at the branch's end: `git show 99c011b17:web/src/ui/Storage.tsx`. Bring it straight to Godot, not
  to the web game first. Where several branches did the same thing, the line names the one to use and the others after it.
- **A lane that merges `main` keeps `main`'s `web/`** from then on (`git checkout origin/main -- web`, and take out what only its
  branch added). What it had made for the web game stays in the commit that its line names.
- Left out is what only a browser needs: the offline copy, panels for phones, repairs of the web's own save and pages, names of
  buttons for a mouse.

The whole web game as it was before the move is on `legacy/threejs`.
