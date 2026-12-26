# Drafts for the Godot package that replaces 0.2.18.0

**Nothing here is released, and nothing goes to Drive yet.** Godot is the primary game, Xbox first. Lane 6 (branch
`claude/sharp-archimedes-g0u5b1`) is the only packager. This folder holds three texts for its next package, to be filled in
when lane 6 hands over a validated one: `1 - INSTALL.txt`, `CHANGELOG.txt`, `KNOWN ISSUES.txt`.

## Where it stands (26 December 2026, 00:31 UTC)

- Lane 6 is at `76bb0eea` (0.2.18.0). `3e27787f` from the crash lane is **not merged** there. A trial merge has no conflict.
- **0.2.20.0 (run 51848283493) is not the replacement.** It proves the fix: all seven jobs passed. But it was built on the crash
  branch, without 39 of lane 6's commits. It has no play together, and not the villagers or
  their quests, and it **contains the ElevenLabs
  recordings held for the owner's licence decision**, which lane 6's export leaves out. Its number is higher than 0.2.18.0,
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
```

Then delete the DRAFT line of each text. This must print nothing:

```bash
grep -nE '\{|DRAFT' "1 - INSTALL.txt" CHANGELOG.txt "KNOWN ISSUES.txt"
```

## The other files of the folder are lane 6's

`2 - TWO CONSOLE TEST.txt`, `ASSETS.txt`, `LICENCES.txt`, `ROLLBACK.txt` and `SHA256SUMS.txt` come from lane 6 for the same build.
`ROLLBACK.txt` needs two changes: the previous version becomes 0.2.18.0, and 0.2.15.0 is also in Drive.

## Drive

Upload only after the hand-over, into a **new** folder in Ready to Install. Upload the game file first and check its size and
checksum, so that no "missing file" note is needed. Move, rename, replace and delete nothing that is there. The 0.2.18.0 folder is
complete; the note in it that says the game file is missing is out of date and stays. Deleting anything needs Charlie.
