# Ready-to-upload text for the stale Drive documents

**Not uploaded. Upload only after the owner approves**, because each old copy has to be removed afterwards: the Drive
connector cannot edit a document's text. The other files here are generated; edit the guides in `Docs/xbox/` and run
`node tools/xbox-release-audit/drive-text.mjs`. Do not edit them by hand.

Folders: Guides `1aVTbJzp1wcDeMgF64qsOwOarJwt4lUXd`, Ready to Install `12tSHCdTxBPmq3p9SVfCkwXhHzWtqJ6p8`.

| File here | Drive title | Upload as | Folder | Old copy it replaces |
| --- | --- | --- | --- | --- |
| `0 - Start here.md` | 0 - Start here | `text/markdown`, converted to a Google Doc | Guides | `1ZslRwqQDlUBFqTmI8wZ6xO2JZdEXREvRiyJljMDUOLM` |
| `2 - iPhone Safari install guide.md` | 2 - iPhone Safari install guide | the same | Guides | `1CWYDVxNwU7ud0wkNgHlLPtAMU0092i52iBcAV0b3Ip8` |
| `4 - Update and reinstall.md` | 4 - Update and reinstall | the same | Guides | `1FPzZhAzaOs3D2EHGvwLPRuWyATlH_O17L5wP2ylE4KU` |
| `5 - Troubleshooting.md` | 5 - Troubleshooting | the same | Guides | `1ej0YevO8vheNwTj4Yga1GFk4q-w0TtOy5cEvaPjJaeM` |
| `Version info template.txt` | Version info template.txt | `text/plain`, **not** converted | Ready to Install | `1ZMMZ2GTQsViOQdq8tuYK-WEzF0n2cyWuD9dDNZt8u-8` |

"1 - Device Portal guide" and "3 - Controller guide" are current: leave them.

## Order, once approved

1. Check each old copy is still in the folder above, then upload the new file there, verbatim.
2. Read it back.
3. Move only the old copy it replaces to the Drive trash. Touch nothing else: the package files stay as they are.
4. Run the release audit (`../release-audit.md`). Two blank templates make it fail, so finish step 3 for the template.

"0 - Start here" names package 0.1.6.0 and its files. If a newer package is in Ready to Install by then, update the
guide first.
