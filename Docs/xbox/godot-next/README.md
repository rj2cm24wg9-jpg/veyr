# Texts for the Godot package that replaces 0.2.18.0

**Nothing here is released, and nothing goes to Drive yet.** Godot is the primary game, Xbox first. This folder holds the six texts that
lie beside the next package: `1 - INSTALL.txt`, `3 - CHARLIE TEST.txt` with the form to send back, `4 - REPORT.txt`, `CHANGELOG.txt`,
`KNOWN ISSUES.txt` and `ROLLBACK.txt`. A tool fills them in from the accepted package and adds the rest.

A paragraph is one line in these texts, however long, so that a phone can wrap it.

## Where it stands (26 December 2026, 06:10 UTC)

**0.2.18.0 is the only package to install.** Nothing newer is in Drive, and nothing built so far may go there:

| Package | Why not |
| --- | --- |
| 0.2.21.0, 0.2.24.0, 0.2.28.0 and 0.2.29.0 (lane 6's branch) | They have the heroes' clothes. Charlie, 26 December: "Hold those clothes" |
| 0.2.20.0, 0.2.26.0, 0.2.27.0 (crash branch) | No playing together, no quests, and the ElevenLabs recordings held for the owner's licence decision. 0.2.20.0 (run 51848283493) is not the replacement |
| 0.2.33.0 (`main`) | Silent when it is really started: no music, wind, steps or clicks. The gate refused it |
| 0.2.30.0 to 0.2.32.0, 0.2.34.0 to 0.2.38.0 | Trials of single lanes, never meant for Drive. 0.2.35.0 and 0.2.37.0 have the clothes too |

The clothes are the tunic, trousers and boots of all five heroes and Aldric's beard; their files name two licences (`Docs/art/RIGHTS_PEOPLE.md`,
characters lane). They are part of the bodies, so every package with those `art/heroes` has them.

The replacement is the first package from `main` that has the sound fix (`927ffb40`) and that the validation session accepts. Its number
will be 0.2.39.0 or higher.

A console is expected to refuse a lower number over a higher one. So installing a refused build "to have a look" would also block the way
to the right one.

## Who does what

| | |
| --- | --- |
| Joins the lanes in `main`, one after the other | Integration session |
| Builds and signs | Pipeline session (`.github/workflows/xbox-native.yml`) |
| Accepts or refuses the package | Validation session: `xbox/docs/ACCEPT_GODOT.md` and `xbox/validate/accept-native.mjs`. It must say ACCEPTED for the very file that goes to Drive |
| Knows what is held | Bundling session: `Docs/programme/XBOX-BUNDLE.md`. Its guard must find nothing held in it (`tools/xbox-bundle/guard.mjs`) |
| Fills in these texts and uploads | Release session (this folder) |

## One text for two games

`main` still has the menus of 0.2.18.0. Lane 6's newer game has others, and it will be joined. So that no step names a row nobody can
find, a line may begin with a mark. The tool looks at the package and keeps only the lines that are true of it:

| Mark | True when | `main` at 06:10 | Lane 6 at `5a94f718` |
| --- | --- | --- | --- |
| `[settings]` | The pause menu says Settings, not Options: newer menus, a code for the world, a host who is asked | no | yes |
| `[network]` | `PROTO` in `net.gd` is above 1: it cannot play together with 0.2.18.0 | no | yes |
| `[1440]` | The picture is up to 2560 x 1440 on a Series X, not 1920 x 1080 everywhere | no | yes |
| `[people]` | The five people are in the game file | no | yes |
| `[large]` | The game file is above 125,000,000 bytes, more than twice 0.2.18.0 | no | yes |
| `[free]` | Free recordings stand in for the held ones (`audio/free/`, sound lane at `30702cf2`): birds, crickets, rain and the stream are heard | no | no |

`[not settings]` and so on stand for the opposite. Both sets were played step by step with a controller, two consoles at a time, in the game files
of 0.2.33.0, 0.2.28.0 and 0.2.29.0 on one computer, and then compared line by line with the code of both games. Every correction from that is in
the texts. A console has seen none of it, and nobody has listened to a game with `[free]` yet.

Look at these by hand, because no mark knows them:

- "Goblins, Cookie, houses … simple shapes" (`KNOWN ISSUES.txt`): true while `native-godot/ASSETS.md` says Greybox for them.
- The way to the goblins and the copper hill (`3 - CHARLIE TEST.txt`, steps 8 and 11): changes when lane 1's land is joined.
- "The ElevenLabs music (4 pieces) and effects and ambience (57 files) are left out" (`KNOWN ISSUES.txt`): true until Charlie has decided about them.
- "Everything in 0.2.18.0, and what follows" (`CHANGELOG.txt`): add the lines of every other lane joined since.

## Filling in

The gate's `--record next-package.json` says accepted or refused, and which files it looked at. From the top of the repository:

```bash
node tools/xbox-release-audit/godot-texts.mjs ./next-package next-package.json --folder "NAME IN DRIVE" --date "26 December 2026" --licences LICENCES.txt --out ./for-drive
```

It writes nothing if the gate did not accept the package, or if a file is not the one that the gate looked at. It puts into `for-drive` everything
that goes to Drive: the package, these six texts with their blanks filled, `2 - TWO CONSOLE TEST.txt` and `ASSETS.txt` from the package's own
commit, `LICENCES.txt`, and `SHA256SUMS.txt` over all of them. It names a blank that needs words; give them as `"BLANK=words"`. What the package
answers itself (version, size, checksum and the like) cannot be typed over. A text keeps its DRAFT line until its last blank is filled.

`LICENCES.txt` is the one in the 0.2.18.0 folder, as long as the engine and its parts are the same. The tool adds the licences of the game's own fonts.

## Drive

Upload only after the hand-over, into a **new** folder in Ready to Install. Upload the game file first and check its size, so that no "missing
file" note is needed. Then **read Drive itself**: list the folder, compare every size, and read the texts back. A session's word that it uploaded
something is not enough. Move, rename, replace and delete nothing that is there. Deleting anything needs Charlie.

Read on 26 December at 05:43 UTC: the newest in Ready to Install is the 0.2.18.0 folder, named "READY TO INSTALL". The game file in it has
62,404,758 bytes, the size of the build's own file; its checksum was not computed from Drive.

## When Charlie's report comes back

Copy it to `../results/godot-<version>-attempt-<n>.md`, word for word; blank means unknown. Nothing is called fixed or
playable before that.
