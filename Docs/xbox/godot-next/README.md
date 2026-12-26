# Texts for the Godot package that replaces 0.2.18.0

**These are the blanks, not a release.** Godot is the primary game, Xbox first. This folder holds the six texts that
lie beside the next package: `1 - INSTALL.txt`, `3 - CHARLIE TEST.txt` with the form to send back, `4 - REPORT.txt`, `CHANGELOG.txt`,
`KNOWN ISSUES.txt` and `ROLLBACK.txt`. A tool fills them in from the accepted package and adds the rest. `ROLLBACK.txt` goes with the way
back into a folder of its own, `ONLY FOR GOING BACK`, so that nobody installs the older game by mistake: its number is the higher one.

A paragraph is one line in these texts, however long, so that a phone can wrap it.

## Where it stands (26 December 2026, 12:10 UTC)

**0.2.51.0 is the one to install** (`main` at `1a765b4f`, xbox-native run 51939016906): sound, crash fixes and controller fix. Accepted, nothing held
in it, and Windows run 51939858527 passed. Its folder, "Veyrmarch Godot 0.2.51.0 - READY TO INSTALL - 26 Dec", is complete; put nothing more into it.
SHA-256 of the game file: `0eaf9d694b32faf66212367a9d112275c193cc5fdce51f1efbace0da1c255545` (63,385,082 bytes). No Godot version is confirmed to have
started on an Xbox; Charlie's word on this one is awaited.

## Package 2: the list before it goes to Drive

It holds the save fix, the co-op fix, the cave, the captions and the new hero clothes, and with them lane 6's menus, the host who is asked and the
friend who can be pulled up (`main` at `6a901f0e`, **0.2.61.0**, xbox-native run 51943408572 of that very commit; complete in Drive since 13:07 UTC on 26 December with its way back 0.2.61.1, all 17 files with the right sizes; 0.2.68.0 from the same commit goes to nobody). It cannot play together with 0.2.51.0: both consoles change at once. Until every line is true, 0.2.51.0 stays the one to install and
nothing of package 2 is put into Drive.

1. All five pieces are in `main`, and one xbox-native run built `main`'s very commit with every job green.
2. The validation session says ACCEPTED for its `.msix`, by SHA-256.
3. The bundling session's guard finds nothing held in it.
4. (Read at `6a901f0e`: `Docs/art/RIGHTS_PEOPLE.md` and `PersonLook.CREDITS` say all of it.) The character session says in writing that the skins of Corin and Isolde are cleared, that the old clothes and beard are gone, and that the maker
   of every garment is named in the game. Charlie: no skins whose files state no licence.
5. The two-console run on Windows is green for this package: playing together, the update over 0.2.51.0 with the journey kept, "may it ship"
   (run 51949967446).
6. The texts name the version that update was really tried from (`"TRIED OVER=..."`). The pipeline session tries the final package 2 over 0.2.51.0; its
   earlier run 51944154428, for 0.2.58.0, goes over 0.2.18.0 only.
7. The texts are filled in by the tool with exit 0, with `--after 0.2.51.0`, and read once as a whole.

Then a **new** folder in Ready to Install, first named "... NOT COMPLETE YET". In it: the `.msix`, its own `.cer`, the VCLibs `.appx`,
`1 - INSTALL.txt`, `2 - TWO CONSOLE TEST.txt`, `3 - CHARLIE TEST.txt`, `4 - REPORT.txt`, `5 - PLAY WITH A FRIEND.txt`, `ASSETS.txt`, `CHANGELOG.txt`,
`KNOWN ISSUES.txt`, `LICENCES.txt` and `SHA256SUMS.txt`: 13 files. **The Drive connector refuses files over about 7 MB**, so the `.msix` goes to
Charlie in the chat and is added by hand. Only when Drive lists all 13 with the right sizes is the folder named READY TO INSTALL. The folder of
0.2.51.0 stays as it is, name included, until Charlie says otherwise. The way back follows in a folder of its own, when it is accepted too;
it is then the game of 0.2.51.0 (`"OLDER=0.2.51.0"`).

These may not go to Drive:

| Package | Why not |
| --- | --- |
| 0.2.21.0, 0.2.24.0, 0.2.28.0, 0.2.29.0 and 0.2.39.0 (lane 6's branch) | They have the heroes' clothes. Charlie, 26 December: "Hold those clothes" |
| 0.2.20.0, 0.2.26.0, 0.2.27.0 (crash branch) | No playing together, no quests, and the ElevenLabs recordings held for the owner's licence decision. 0.2.20.0 (run 51848283493) is not the replacement |
| 0.2.33.0 (`main`) | Silent when it is really started: no music, wind, steps or clicks. The gate refused it. So is every package from `main` without the sound piece, such as 0.2.40.0 |
| 0.2.38.0 (`main`'s game with the newest crash fixes) | Silent too. It is the nearest: that is the only check it fails |
| 0.2.30.0 to 0.2.32.0, 0.2.34.0 to 0.2.37.0 | Trials of single lanes, never meant for Drive. 0.2.35.0 and 0.2.37.0 have the clothes too |

The clothes are the tunic, trousers and boots of all five heroes and Aldric's beard; their files name two licences (`Docs/art/RIGHTS_PEOPLE.md`,
characters lane). They are part of the bodies, so every package with those `art/heroes` has them.

A console is expected to refuse a lower number over a higher one, as Windows does (0x80073D06). So installing a refused build "to have a look"
would also block the way to the right one. 0.2.7.0 and 0.2.8.0, still loose in Ready to Install, have the crash at the start: never hand them out.

## Who does what

| | |
| --- | --- |
| Says in which order the lanes go into `main` | Integration session (`Docs/programme/XBOX-INTEGRATION.md`) |
| Puts the first three pieces in | Crash session, and only that one |
| Builds and signs | Pipeline session (`.github/workflows/xbox-native.yml`) |
| Tries the update over 0.2.18.0 on Windows and makes the way back | Pipeline session (`.github/workflows/xbox-two-consoles.yml`, artifact `rollback`) |
| Accepts or refuses the package and its way back | Validation session: `xbox/docs/ACCEPT_GODOT.md`, with `accept-native.mjs` and `way-back.mjs` in `xbox/validate/`. It must say ACCEPTED for the very file that goes to Drive, each time |
| Knows what is held | Bundling session: `Docs/programme/XBOX-BUNDLE.md`. Its guard must find nothing held in it (`tools/xbox-bundle/guard.mjs`) |
| Fills in these texts, makes the whole set ready, looks at the folder afterwards | Release session (this folder) |
| Uploads every package to the private Drive | Muse. Charlie only installs, from Safari on an iPhone, and is never asked to upload or add a file |

## One text for two games

`main` still has the menus of 0.2.18.0. Lane 6's newer game has others, and it will be joined. So that no step names a row nobody can
find, a line may begin with a mark. The tool looks at the package and keeps only the lines that are true of it:

| Mark | True when | `main` at `21fb6a4a` | Lane 6 at `5a94f718` |
| --- | --- | --- | --- |
| `[settings]` | The pause menu says Settings, not Options: newer menus, a code for the world, a host who is asked | no | yes |
| `[network]` | `PROTO` in `net.gd` is above 1: it cannot play together with 0.2.18.0 | no | yes |
| `[1440]` | The picture is up to 2560 x 1440 on a Series X, not 1920 x 1080 everywhere | no | yes |
| `[people]` | The five people are in the game file | no | yes |
| `[large]` | The game file is above 125,000,000 bytes, more than twice 0.2.18.0 | no | yes |
| `[down]` | With a friend about, a hero at 0 health is down, not dead (`scripts/net/downed.gd`, lane 6 at `f6d10090`) | no | no |
| `[free]` | Free recordings stand in for the held ones (`audio/free/`, sound lane at `30702cf2`): the birds are heard | no | no |
| `[back]` | The way back lies beside it. Without: the tool was run with `--way-back-later`, because the package was accepted first | no | no |
| `[captions]` | Captions: Off, Speech, All sounds (`settings.gd`, `70dddd36`) | no | no |
| `[calm]` | Play together: a knock on every page, a second A hits nothing, the letter board loses no letter (`together_page.gd`, `4c9ba063`; package 3) | no | no |
| `[loop]` | Hearthfen's rounds and the Second Bell (`scripts/story/second_bell.gd`; package 3) | no | no |
| `[home]` | Building, map, equipment, Bram and what came with them (`scripts/build/home.gd`; package 3) | no | no |
| `[mixer]` | The sound mixer finishes its step in every frame, so the game does not close by itself (`sound.gd`, `2c858dc3`; package 3) | no | no |
| `[one]` | The game asks the console for its shader model, and draws with the Compatibility renderer below 6.2, as on an Xbox One (`display_server_uwp.cpp`, `f8daef73`; first package 0.2.90.0, because 0.2.87.0 could crash at its first words). ANGLE's licence is in Godot's own list | no | no |
| `[late]` | The host takes a guest's blow that comes before the word of where they stand (`coop.gd`, `87803267`) | no | no |
| `[told]` | The game says when a journey was mended or cannot be read (`save_game.gd`) | no | no |
| `[saves]` | A save that does not open or cannot be written is told and tried again (`37a7de39`) | no | no |
| `[caves]` | One cave, Moss Hollow, can be walked into and the land can be dug (`scripts/dig/caves.gd`, mining lane at `d34b22aa`) | no | no |
| `[pad]` | A controller that comes back needs a fresh press (`scripts/input/pad_hold.gd`, controller lane at `afd94905`) | no | no |
| `[report]` | After a crash in play the next start opens the report page by itself (`xbox-native/host/last_start.h`, crash lane at `a1856d79`) | no | no |

`[not settings]` and so on stand for the opposite. Both sets were played step by step with a controller, two consoles at a time, in the game files
of 0.2.33.0, 0.2.28.0 and 0.2.29.0 on one computer (`[down]` in 0.2.39.0's), and then compared line by line with the code of both games. Every
correction from that is in the texts. A console has seen none of it, and nobody has listened to a game with `[free]` yet.

Look at these by hand, because no mark knows them:

- Tanic and the miner's wife twice on the map, and a boss's prizes on top of each other (`KNOWN ISSUES.txt`, package 3): cured in the core world lane's next
  join, the merge owner says. Take them out then.
- The streaks on the ore rocks (`KNOWN ISSUES.txt`, package 3): the merge owner says that the package after it holds the cure. Take it out then.
- The short stop when a friend is first seen (`KNOWN ISSUES.txt`): take it out when somebody has seen it gone.
- "Goblins, Cookie, houses … simple shapes" (`KNOWN ISSUES.txt`): true while `native-godot/ASSETS.md` says Greybox for them.
- The way to the goblins and the copper hill (`3 - CHARLIE TEST.txt`, steps 8 and 11): changes when lane 1's land is joined.
- "The ElevenLabs music (4 pieces) and effects and ambience (57 files) are left out" (`KNOWN ISSUES.txt`): true until Charlie has decided about them.
- Birds, but no word of crickets, rain or the stream: the hour in the village stands still by day, without weather, and its ground has no water until lane 1's
  land is joined (`village_sound.gd`).
- "Nobody speaks aloud yet" (`KNOWN ISSUES.txt`): true while no recording of a spoken line lies in `native-godot/audio`.
- "Tried on Windows with these very files" (`ROLLBACK.txt`): true when `SHA256SUMS.txt` in the artifact `ship` of the same pipeline run names the
  checksum of the new package. Neither check looks at that yet.
- The two `[not settings]` lines on a friend who drops out (`KNOWN ISSUES.txt`): tried by the readiness session in `main`'s game at `1d9553fa`. Lane 6
  may have cures for them; ask before its game goes out.
- "Everything in 0.2.18.0, and what follows" (`CHANGELOG.txt`): add the lines of every other lane joined since.

## Filling in

The validation session's two checks say accepted or refused, and which files they looked at: `accept-native.mjs --record next-package.json` for the
package, `way-back.mjs --record way-back.json` for the way back. From the top of the repository:

```bash
node tools/xbox-release-audit/godot-texts.mjs ./next-package next-package.json ./way-back way-back.json --folder "NAME IN DRIVE" --date "26 December 2026" --licences LICENCES.txt --friend play-with-a-friend.txt --out ./for-drive
```

`./way-back` is the artifact `rollback` of the pipeline session's run for this very package: the game of 0.2.18.0, to the byte, under the next
number (0.2.50.1 for a package 0.2.50.0). It is there only when the update over 0.2.18.0 and the way back both kept the journey on Windows.

The tool writes nothing unless both were accepted, the files are the very ones that the two checks looked at, and the way back is for this package. It
puts into `for-drive` everything that goes to Drive: the package, these six texts with their blanks filled, `2 - TWO CONSOLE TEST.txt` and
`ASSETS.txt` from the package's own commit, `LICENCES.txt`, the way back in its folder, and `SHA256SUMS.txt` over all of them. It names a blank that
needs words; give them as `"BLANK=words"`. What the package answers itself (version, size, checksum and the like) cannot be typed over. A text keeps
its DRAFT line until its last blank is filled.

`play-with-a-friend.txt` is the multiplayer diagnostics session's page (`Docs/handover/`, `4c4f8e75` on `claude/sharp-fermat-gjchrd`, written for `6a901f0e`); it is taken as it is,
and belongs to them. With other menus, ask them again. The older one, `76ae2bbb`, fits 0.2.51.0's menus only, and the tool refuses it for package 2. With `--after 0.2.51.0` the texts name the package that Charlie may have by then, and the tool asks for `"NEW=..."`,
`"TRIED OVER=..."` and, with a way back, `"OLDER=..."`.

`LICENCES.txt` is the one in the 0.2.18.0 folder, as long as the engine and its parts are the same. The tool adds the licences of the game's own fonts.

## Drive

Muse uploads. The gate: `godot` green on the packaged commit, every "like a console" job of its `xbox-native` run passed, the package accepted, and the Windows run over the version before passed. Until all of it holds, nothing goes to Drive and nothing is called ready.

Upload only after the hand-over, into a **new** folder in Ready to Install, with `ONLY FOR GOING BACK` as a folder inside it. Upload the game file
first and check its size, so that no "missing file" note is needed. Then **read Drive itself**: list the folder, compare every size, read the texts
back, and compare the `.msix`, `.cer` and `.appx` with the records. A session's word that it uploaded something is not enough. Move, rename, replace
and delete nothing that is there. Deleting anything needs Charlie.

Read on 26 December at 06:06 UTC: the newest in Ready to Install is the 0.2.18.0 folder, named "READY TO INSTALL". The game file in it has
62,404,758 bytes, the size of the build's own file; its checksum was not computed from Drive.

## When Charlie's report comes back

Copy it to `../results/godot-<version>-attempt-<n>.md`, word for word; blank means unknown. Nothing is called fixed or
playable before that. In `start.log` the line "Graphics check: … memory X of N MiB" tells whether the app type was right: N near 5000 is Game, near
1000 is App (from the code and Microsoft's figures, not seen on a console yet).
