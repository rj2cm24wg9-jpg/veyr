# Meshy library models: licence decision (MESHY-19)

**Decision (Charlie, 11 Dec 2026, 14:38, recorded in writing):** proceed on library-plus-Terms. Every model taken from the
Meshy library for this batch is recorded as **CC-BY-4.0**, credited "Model created with Meshy – CC BY 4.0 License"
(`CREDITS.md`). This supersedes the per-file verification hold in the MESHY-19 prompt.

**What this is evidence of, and what it is not.**

- It is a policy decision by the project owner, resting on the Meshy Terms and the Meshy library's published terms for
  free-library downloads. It is **not** per-file proof: the Meshy manifest (`meshy-1500-manifest.json`, 717 entries)
  reads "licence unverified — check before shipping" for every file, and no per-asset licence page or receipt was captured.
- A file is excluded only on positive conflicting licence evidence, a gate failure, or an optimisation failure.
  None of the eight files in MESHY-19 was excluded for lack of per-file proof.
- CC0 is **never** recorded for these files.
- The files are AI-generated (Meshy) and were downloaded from the library on 8 Dec 2026 (the download stamp is part of each
  original's file name, kept in `Docs/art/ASSET_REGISTER.csv`).

If Meshy's terms or the licence of any file turn out to differ, remove the file and its register row, and delete the model
from `web/public/models`; nothing in the game rules depends on any of them.
