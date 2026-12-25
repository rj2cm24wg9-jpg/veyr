# Drive copies of the guides: which are out of date

**Use the guides in this repository.** The copies in Drive were uploaded early on 25 December 2026 and have not been
updated. Each was read on 25 December, about 13:02 UTC (modification times unchanged at 13:09), and compared with this folder. Nothing in Drive was changed.

| Drive document | Repository file | State | What is wrong in the Drive copy |
| --- | --- | --- | --- |
| **0 - Start here** | `README.md` | **Stale, misleading** | Says no package is ready. 0.1.6.0 is in Ready to Install. No first-install steps |
| 1 - Device Portal guide | `device-portal.md` | Current | |
| 2 - iPhone Safari install guide | `install-iphone.md` | Stale | Does not say to keep the report box up until a world loads; points to the old result form |
| 3 - Controller guide | `controller.md` | Current | |
| 4 - Update and reinstall | `update-reinstall.md` | Stale | Says an update is expected to keep saves. It is disputed and untested |
| 5 - Troubleshooting | `troubleshooting.md` | Stale | No install error codes or `.cer` advice; says no package has been built |
| Version info template | `version-info-template.md` | Stale | Lacks run number, artifact checksum, validator result and certificate expiry |

`INSTALL.txt` in Ready to Install came with the build and is not one of these copies.

The controller guide has one outdated line, here and in Drive: "The package starts Series X on High". Since 25 December
the first start on any Xbox is on Low, once. No button in it is wrong, so it was left as it is.

Corrected text for every stale document is ready in `drive-upload/`, with the steps for uploading it.

Checked again later on 25 December: no modification time had moved, and the text of the two current guides, read back
from Drive, matched the repository word for word (`drive-text.mjs`, `difference`).

Replacing a Drive copy means uploading a new document and removing the old one, because the connector cannot edit a
document's text. That needs the owner's permission.
