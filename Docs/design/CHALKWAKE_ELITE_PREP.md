# Chalkwake — East Quarry elite prototype

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864` (fresh `origin/main`).

The [Muse tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) ends at #53. #51 S07 is already on `devin-b3-s07` despite the blank tracker branch. [#52 Q08](https://app.notion.com/p/43c9e6f3587b81d9bac7ed757dd8ee00) is claimed by Astra; [#53 B09](https://app.notion.com/p/43c9e6f3587b81e8a14edce9e526584a) is held for a decision. The fallback is **Chalkwake**, a quarry deserter encounter, not a branch covering another lane’s enemy.

Prototype scope: test the East Quarry arena and readable thrust/recovery loop using the existing deserter actor and local benchmark spawn. No authored spawn, reward, new asset, or progression. This cannot ship as a world encounter without an authoritative spawn entry: the checked-in realm data is generated from `MOB_SPAWNS`, and `vm_loot` and `vm_mob_engage` reject unknown keys. Do not add a client-only production spawn.
