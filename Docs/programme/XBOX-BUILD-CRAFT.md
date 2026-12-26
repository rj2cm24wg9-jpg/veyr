# Xbox: building and crafting by controller

Lane note of branch `claude/dreamy-rubin-87rm8a` (no pull request). **Godot is the game, Xbox first.** What is listed here was made and
checked in the web game, now the backup and the reference. Nothing new starts there: the last part says what the port can use.

## What the branch adds to the web game, for a controller only
- **Building:** a piece that cannot be paid for says what is short and where to get it. The first-person hint names the salvage
  buttons. LB and RB keep the chosen piece in sight.
- **Building on a television:** the panel ends inside the screen and the list of pieces scrolls. On `main` the price and the reason
  run off the bottom once 26 of the 30 pieces are known. Above an interface size of 115% the settlement line gives way.
- **Crafting:** Y asks for one more, and goes round to one. The card's button line (#294) now names Y for it.
- **Backpack:** Y puts the chosen item in the first free hotbar slot, or takes it off.

These are additions. The web game on `main` does not have them, so they go into Godot only on Charlie's word.

## Files
- This lane: `web/scripts/xbox-build.mjs`, `xbox-boot.mjs`; `web/src/ui/PadBench.tsx`, `padBench.ts`, `Homestead.tsx`, `Crafting.tsx`,
  `craftPadGuide.ts` and their tests.
- Shared: `web/src/App.tsx` (one import, the `Homestead` props, one line in the backpack's action bar) and `native-godot/migration.jsonl`
  (the two new files named in `build-panel` and `hotbar`).
- Left alone: `input/`, `ui/PadLayer.tsx`, `ui/xbox.css`, the Xbox app.

## Checked
Simulated controller in Xbox mode, Chromium, software renderer; not a console. `VITE_MP_TEST=1 npm run build`, `vite preview`, then
`node scripts/xbox-build.mjs --only <part>`. Each part takes one to two minutes, and several can run at once.

| Part | What it checks | Result |
| --- | --- | --- |
| `panels` | what is short, quantity, the hotbar and a full one | 13/13 |
| `work` | holding RT to gather and to mine, letting go | 11/11 |
| `cancel` | B leaves a placement, Y turns the piece, salvage gives half back, B stops a batch | 9/9 |
| `invalid` | a refused spot says why and costs nothing; all 30 pieces known and nothing off the screen | 16/16 at 720p, at 1080p, and at 135% size |
| `slow-build` | two frames a second: one press acts once, B only closes | 13/13 |
| `slow-craft` | the same for recipes, the quantity and a batch stopped half way | 11/11 |
| `slow-taps` | a press counts when a frame falls inside it, and only then | 3/3 |

Run against a copy with three faults put in (A repeats while held, one craft too many after B, the old list), the checks caught each.
There is no crafting queue: "Craft N" makes one at a time, and B stops those not yet started. What was made is charged, the rest is not.

## Faults found in the web game, not to be carried over
Both are on `main` and in files of other lanes. A cure for each was tried in a copy: the fault goes, and everything above still passes.

- **Holding RT to gather does nothing at 30 frames a second or more** (four seconds held, nothing gathered, at 30, 33, 40, 50 and 60; at 25
  and below it works). RT asks again every 0.25 s (`input/padPlay.ts`, `step`), a hand gather lands after 0.28 s, and each request starts it
  anew (`game/Game.ts`, `gather`). X works, and so do seams and trees. Cure: start again only once the last one has landed (`P.hitDone`).
  Slow test browsers hid it.
- **A direction held while a screen opens counts as a new press in it** (`input/padMenu.ts`, `step`). D-pad down opens crafting on the second
  recipe, D-pad up opens the backpack on the Craft tab: 32 of 32 presses of 60 ms or more. With the stick held to the right, Menu opens and
  the highlight runs on to "Save and quit". Cure: what was down when the screen opened is no press until it has been let go. Godot has
  that rule already (`menu_repeat.gd`, `rest()`).

Smaller ones. **Quick presses:** at 503 ms a frame 1 of 8 presses of 50 ms counted, 3 of 200 ms, 6 of 400 ms, all of 800 ms; a cure is on
`claude/upbeat-darwin-ydseuf` (`shellTaps.ts`). **HUD:** at an interface size of 135% the compass covers the level number, and the bottom row
of hints does not list Y. **Combat:** a creature that attacks keeps `hud.combat` on, and RT then attacks instead of mining; X still mines.

## What the port can use (this lane's rows: `craft-page`, `build-panel`, `chest-panel`)
- The behaviour to match is in the table: one press acts once however slow the frame, build mode opens in placing and never in salvage,
  a refused spot costs nothing, B only closes, and the press that closes a screen does not also dodge.
- 30 pieces are too many for one television panel: the list scrolls by itself, and the price and the reason stay in sight.
- Godot's crafting page closes after every craft and makes one at a time. It has to stay open and make several.
- RT beside something to gather swings the weapon in Godot; in the web game it gathers, and goes on while held. The gathering is Lane 3's.

## Only a real Series X can show
The console's own controller and web view, 4K and the television's edges, reading from a sofa, how the triggers feel, the frame rate, and
suspending with RT held. Charlie's retest and photo (hold both sticks 1.5 s: GPU or SOFTWARE, frame rate, memory) are still awaited.
