# Drafts for the Godot package that replaces 0.2.18.0

**Nothing here is released, and nothing goes to Drive yet.** Godot is the primary game, Xbox first. Lane 6 (branch
`claude/sharp-archimedes-g0u5b1`) is the only packager. This folder holds five texts for its next package, to be filled in
when lane 6 hands over a validated one: `1 - INSTALL.txt`, `CHANGELOG.txt`, `KNOWN ISSUES.txt`, and Charlie's test pack,
`3 - CHARLIE TEST.txt` with the form to send back, `4 - REPORT.txt`. (`2 - TWO CONSOLE TEST.txt` is lane 6's own, longer one.)

## Where it stands (26 December 2026, 00:47 UTC)

- Lane 6 is at `76bb0eea` (0.2.18.0). `3e27787f` from the crash lane is **not merged** there. A trial merge has no conflict.
- **0.2.20.0 (run 51848283493) is not the replacement.** It proves the fix: all seven jobs passed. But it was built on the crash
  branch, without 39 of lane 6's commits. It has no play together, and not the villagers or
  their quests, and it **contains the ElevenLabs recordings held for the owner's licence decision**, which lane 6's export
  leaves out. Its number is higher than 0.2.18.0,
  so once installed the console is expected to refuse 0.2.18.0 over it.
- The replacement is lane 6's own build after the merge. Run numbers are shared, so it will be **0.2.21.0 or higher**.

## What lane 6 must hand over

- [ ] The run id and commit, on lane 6's branch, containing both `76bb0eea` and `3e27787f`
- [ ] All seven jobs passed, including the three "like a console" starts: plays, loses-the-card, refuses-shaders
- [ ] The `Veyrmarch_xbox` artifact: `.msix`, `.cer` and `Microsoft.VCLibs.x64.14.00.appx`, with SHA-256 of each
- [ ] Identity `Veyrmarch.Game`, `CN=Veyrmarch`, version above 0.2.20.0, no microphone capability
- [ ] The held ElevenLabs files are still left out (`exclude_filter` in `native-godot/export_presets.cfg`)
- [ ] Which other lanes were joined since 0.2.18.0, with their changelog and known-issues lines

## Filling in

Blanks are in braces. Fill them from the handed-over files, never from memory:

```bash
openssl x509 -inform der -in Veyrmarch_*.cer -noout -fingerprint -sha1
sha256sum *
stat -c '%s %n' *
```

`{DRIVE FOLDER}` and `{SIZE}` are filled in last, from **reading Drive itself**: list the folder, compare the size, and compare
the SHA-256 of the file downloaded from Drive. A session's word that it uploaded something is not enough.

That the held recordings are out is read from the package itself, with the commit it was built from. It cannot be heard, and a
console's `start.log` does not name the sounds it loads. This must print `0`, then `1` or more:

```bash
unzip -p Veyrmarch_*.msix Veyrmarch.pck > game.pck
git show COMMIT:native-godot/export_presets.cfg | grep -oE 'audio/[^,"]+\.ogg' | sort -u > held.txt
grep -aoFf held.txt game.pck | wc -l
grep -aoF audio/synth/wind.ogg game.pck | wc -l
```

`held.txt` must have 61 lines unless the owner has released some. Read this way on 26 December, 0.2.18.0 holds none of the 61.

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
