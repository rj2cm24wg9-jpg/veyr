# Replacing the stale Drive documents: ordered checklist

**Not done. Start only after the owner says so**, because each old copy has to be removed afterwards: the Drive connector
cannot edit a document's text. The five files in the table are generated; edit the guides in `Docs/xbox/` and run
`node tools/xbox-release-audit/drive-text.mjs`. Do not edit them by hand.

Folders: Guides `1aVTbJzp1wcDeMgF64qsOwOarJwt4lUXd`, Ready to Install `12tSHCdTxBPmq3p9SVfCkwXhHzWtqJ6p8`.

`post-install-0.1.6.0.md` is written by hand for after the install. It is not part of this replacement.

## Before the first upload

- [ ] The owner has approved replacing these documents
- [ ] `node tools/xbox-release-audit/drive-text.mjs --check` says the upload texts are up to date
- [ ] `node --test tools/xbox-release-audit/audit.test.mjs` passes
- [ ] Each old copy below is still in its folder, and its modified time is still 25 December 2026, 12:21 to 12:23 UTC.
      A later time means someone edited it: stop and ask

## The five, in this order

| # | File here (also the Drive title, without `.md`) | Upload as | Folder | Old copy to remove |
| --- | --- | --- | --- | --- |
| 1 | `0 - Start here.md` | `text/markdown`, converted to a Google Doc | Guides | `1ZslRwqQDlUBFqTmI8wZ6xO2JZdEXREvRiyJljMDUOLM` |
| 2 | `5 - Troubleshooting.md` | the same | Guides | `1ej0YevO8vheNwTj4Yga1GFk4q-w0TtOy5cEvaPjJaeM` |
| 3 | `2 - iPhone Safari install guide.md` | the same | Guides | `1CWYDVxNwU7ud0wkNgHlLPtAMU0092i52iBcAV0b3Ip8` |
| 4 | `4 - Update and reinstall.md` | the same | Guides | `1FPzZhAzaOs3D2EHGvwLPRuWyATlH_O17L5wP2ylE4KU` |
| 5 | `Version info template.txt` (title keeps `.txt`) | `text/plain`, **not** converted | Ready to Install | `1ZMMZ2GTQsViOQdq8tuYK-WEzF0n2cyWuD9dDNZt8u-8` |

"0 - Start here" goes first because the old one says no package is ready. The template goes last because the release
audit fails while two blank templates exist.

"1 - Device Portal guide" and "3 - Controller guide" are current: leave them.

## For each one, before starting the next

- [ ] Upload the file's text unchanged, with that title, into that folder
- [ ] Read the **new** file back, save what the connector returns, and run (the output must say `SAME`):

```bash
node tools/xbox-release-audit/drive-text.mjs --verify "0 - Start here.md" readback.json
```

- [ ] Its parent is the folder above, and its only permission is the owner
- [ ] Only then move the old copy (by the ID above) to the Drive trash. Trash nothing else

If the check says `DIFFERENT`, keep the old copy, trash nothing, and report the line it prints.

## After the fifth

- [ ] Run the release audit (`../release-audit.md`) with `--template`: **PASS**, and no note about an old template
- [ ] Guides holds exactly six documents, numbered 0 to 5
- [ ] The package files were not moved, renamed or re-uploaded
- [ ] Update `../drive-copies.md`

"0 - Start here" names package 0.1.6.0 and its files. If a newer package is in Ready to Install by then, update the
guides first (`../release-checklist.md`, "Moving to a new version").
