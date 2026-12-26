# Texts for the Godot package that replaces 0.2.18.0

**Nothing here is released, and nothing goes to Drive yet.** Godot is the primary game, Xbox first. Lane 6 (branch
`claude/sharp-archimedes-g0u5b1`) is the only packager. This folder holds five texts for its next package, to be filled in
when lane 6 hands over a validated one: `1 - INSTALL.txt`, `CHANGELOG.txt`, `KNOWN ISSUES.txt`, and Charlie's test pack,
`3 - CHARLIE TEST.txt` with the form to send back, `4 - REPORT.txt`. (`2 - TWO CONSOLE TEST.txt` is lane 6's own, longer one:
the test in `native-godot/TOGETHER.md`.)

A paragraph is one line in these texts, however long, so that a phone can wrap it.

## Where it stands (26 December 2026, 01:18 UTC)

- **0.2.24.0** (run [51874249152](https://github.com/rj2cm24wg9-jpg/veyr/actions/runs/51874249152), commit `6dc9199c`) is lane 6's first
  package with both playing together and the crash lane's fixes (`3e27787f`). All eight jobs passed.
- Lane 6 goes on: its changelog names **0.2.29.0** (run [51876195162](https://github.com/rj2cm24wg9-jpg/veyr/actions/runs/51876195162),
  commit `5a94f718`, still running) as the next package. That is 0.2.24.0, the sounds of Hearthfen, a larger picture on a Series X and
  smoother co-op. The texts here are written for it. Every push starts a build with a higher number, so the number can still change.
- **0.2.20.0 (run 51848283493) is not the replacement.** It was built on the crash branch, without playing together, the villagers
  or their quests, and it **contains the ElevenLabs recordings held for the owner's licence decision**.

## Before the blanks are filled

The package is judged by the gate of the validation session, not by this page: `xbox/docs/ACCEPT_GODOT.md` and
`xbox/validate/accept-native.mjs` on branch `claude/affectionate-dirac-55qgkx`. It must say ACCEPTED for the very file that goes to Drive.
What the texts need from lane 6 besides: the run and commit, and which other lanes were joined since, with their own lines.

These lines depend on the commit. Look before you keep them:

| Line | True when |
| --- | --- |
| Picture up to 2560 x 1440 on a Series X (`CHANGELOG.txt`, `KNOWN ISSUES.txt`) | The commit contains `b7d55ba7` and `ad4164a3`. Without them: at most 1920 x 1080 on every console |
| Goblins, Cookie, houses and weapons are simple shapes (`KNOWN ISSUES.txt`) | `native-godot/ASSETS.md` still says Greybox for them |
| No birds or crickets (`3 - CHARLIE TEST.txt` step 8, `CHANGELOG.txt`, `KNOWN ISSUES.txt`) | The held recordings are still left out |
| A friend no longer stands still (`CHANGELOG.txt`) | The commit contains `5a94f718` |
| It cannot play together with 0.2.18.0 | `PROTO` in `native-godot/scripts/net/net.gd` is above 1 |

## Filling in

Blanks are in braces. Fill them from the handed-over files, never from memory:

```bash
openssl x509 -inform der -in Veyrmarch_*.cer -noout -fingerprint -sha1
sha256sum *
stat -c '%s %n' *
```

`{DRIVE FOLDER}` and `{SIZE}` are filled in last, from **reading Drive itself**: list the folder, compare the size, and compare
the SHA-256 of the file downloaded from Drive. A session's word that it uploaded something is not enough.

Then delete the DRAFT line of each text, and in the same change the test that says the drafts must stay drafts
(`tools/xbox-release-audit/audit.test.mjs`). This must print nothing:

```bash
grep -nE '\{|DRAFT' *.txt
```

## The other files of the folder are lane 6's

`2 - TWO CONSOLE TEST.txt`, `ASSETS.txt`, `LICENCES.txt`, `ROLLBACK.txt` and `SHA256SUMS.txt` come from lane 6 for the same build.
`ROLLBACK.txt` needs two changes: the previous version becomes 0.2.18.0, and 0.2.15.0 is also in Drive.

## Drive

Upload only after the hand-over, into a **new** folder in Ready to Install. Upload the game file first and check its size and
checksum, so that no "missing file" note is needed. Move, rename, replace and delete nothing that is there. The 0.2.18.0 game
file is in its folder: Drive was read on 26 December at 00:49 UTC and lists it with 62,404,758 bytes, the size of the build's
own file. (Its checksum was not computed from Drive in that reading.) The folder's name and the note in it that say the game
file is missing are out of date; both stay. Deleting anything needs Charlie.

## When Charlie's report comes back

Copy it to `../results/godot-<version>-attempt-<n>.md`, word for word; blank means unknown. Nothing is called fixed or
playable before that.
