# Chalkwake — East Quarry elite prototype

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864` (fresh `origin/main`).

The [Muse tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) ends at #53. #51 S07 is already on `devin-b3-s07` despite the blank tracker branch. [#52 Q08](https://app.notion.com/p/43c9e6f3587b81d9bac7ed757dd8ee00) is claimed by Astra; [#53 B09](https://app.notion.com/p/43c9e6f3587b81e8a14edce9e526584a) is held for a decision. The fallback is **Chalkwake**, a quarry deserter encounter, not a branch covering another lane’s enemy.

Prototype scope: test the East Quarry arena and readable thrust/recovery loop using the existing deserter actor and local benchmark spawn. No authored spawn, reward, new asset, or progression. This cannot ship as a world encounter without an authoritative spawn entry: the checked-in realm data is generated from `MOB_SPAWNS`, and `vm_loot` and `vm_mob_engage` reject unknown keys.

From `web/` with a production preview running, run `node scripts/chalkwake-quarry.mjs --out <evidence-dir>`; repeat with `--mobile`. Use `--url` for a different preview port.

Desktop and emulated mobile both observed one 110 HP deserter in the quarry entering a real windup and then recovering. The fixture moved the player out of the marked attack lane during windup; both lost zero HP and reported no browser errors. Screenshots: `{desktop,mobile}-chalkwake-{windup,recovery}.png`. This verifies the arena and the stock actor’s attack loop, not player-controlled dodging, custom elite tuning, availability through normal progression, loot, or multiplayer. The next step for a shipped encounter is approval to add the synchronized spawn alongside a distinct combat profile.
