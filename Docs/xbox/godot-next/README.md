# Texts for the Godot package that replaces 0.2.18.0

**Nothing here is released, and nothing goes to Drive yet.** Godot is the primary game, Xbox first. There is one package at a
time, built from lane 6's branch (`claude/sharp-archimedes-g0u5b1`). This folder holds five texts for the next one, to be filled in
when a validated one is handed over: `1 - INSTALL.txt`, `CHANGELOG.txt`, `KNOWN ISSUES.txt`, and Charlie's test pack,
`3 - CHARLIE TEST.txt` with the form to send back, `4 - REPORT.txt`. (`2 - TWO CONSOLE TEST.txt` is lane 6's own, longer one:
the test in `native-godot/TOGETHER.md`.)

A paragraph is one line in these texts, however long, so that a phone can wrap it.

## Where it stands (26 December 2026, 01:25 UTC)

**0.2.18.0 is the only package to install.** Nothing newer is in Drive, and nothing built so far may go there:

- **The heroes' clothes are held.** Charlie decided on 26 December: "Hold those clothes". That is the tunic, trousers and boots of all
  five heroes and Aldric's beard; their files name two licences (`Docs/art/RIGHTS_PEOPLE.md`, characters lane). They are part of the
  bodies, so every package with `art/heroes` has them: 0.2.21.0, 0.2.24.0, 0.2.28.0 and 0.2.29.0. Which package holds what, and the
  check for it: `Docs/programme/XBOX-BUNDLE.md` on branch `claude/focused-hamilton-yx8hu0`.
- **0.2.20.0 (run 51848283493) is not the replacement**, and neither are 0.2.26.0 and 0.2.27.0. They come from the crash branch: no
  playing together, no quests, and they **contain the ElevenLabs recordings held for the owner's licence decision**.

The replacement is the first package from lane 6's branch after the characters lane has changed those clothes. Its number will be 0.2.30.0
or higher. The texts are written for that: lane 6's 0.2.29.0 (commit `5a94f718`) as it is played, in other clothes. They are being tried
step by step in the game file of 0.2.28.0; corrections from that follow.

A console is expected to refuse a lower number over a higher one. So installing a held build "to have a look" would also block the way
to the right one.

## Before the blanks are filled

The package is judged by the gate of the validation session, not by this page: `xbox/docs/ACCEPT_GODOT.md` and
`xbox/validate/accept-native.mjs` on branch `claude/affectionate-dirac-55qgkx`. It must say ACCEPTED for the very file that goes to Drive.
The bundling session's guard must find nothing held in it (`tools/xbox-bundle/guard.mjs`).
What the texts need besides: the run and commit, and which other lanes were joined since, with their own lines.

These lines depend on the commit. Look before you keep them:

| Line | True when |
| --- | --- |
| All menu words, the world's code, the host's answer, five Settings pages (all five texts) | The commit contains `7d83db1a`. **`main` does not.** For a package from `main` start from these texts as they were at `5642041c` |
| The five heroes (`CHANGELOG.txt`; "Models" and "chosen by the save" in `KNOWN ISSUES.txt`) | `art/heroes` is in the game file and the guard passes. If the heroes were left out instead, the hero is a simple shape as in 0.2.18.0: say that |
| "More than twice as large as 0.2.18.0" (`1 - INSTALL.txt`) | `{SIZE}` is above 125,000,000 |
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
checksum, so that no "missing file" note is needed. Move, rename, replace and delete nothing that is there. Deleting anything needs Charlie.

Read on 26 December at 01:19 UTC: the 0.2.18.0 folder is now named "READY TO INSTALL" and its "missing file" note is gone. That was not
done from here. The game file is in it with 62,404,758 bytes, the size of the build's own file; its checksum was not computed from Drive.

## When Charlie's report comes back

Copy it to `../results/godot-<version>-attempt-<n>.md`, word for word; blank means unknown. Nothing is called fixed or
playable before that.
