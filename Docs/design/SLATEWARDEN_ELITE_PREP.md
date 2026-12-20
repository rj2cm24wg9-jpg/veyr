# Slatewarden — Black Keep crypt encounter

Base: `fd3d55642787dcfcf01a72c11d3dd0fedf89f864` (fresh `origin/main`).

The [Muse tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) saved view returned 53 rows. S07 already has `devin-b3-s07`; [Q08 #52](https://app.notion.com/p/43c9e6f3587b81d9bac7ed757dd8ee00) moved to Review and is still Astra’s; [B09 #53](https://app.notion.com/p/43c9e6f3587b81e8a14edce9e526584a) remains held. The older blank rows were checked against branch claims, including B1’s `devin-b1-w14-w06-prep` and `devin-b1-v01a-hud-crafting` (the [P07](https://app.notion.com/p/43c9e6f3587b81ca86efc14a7c31f852) HUD/crafting scope). The remote had no Slatewarden branch.

Slatewarden is a proposed variant of the existing Black Keep crypt-dead spawn `cd1`, not a keep knight or a new realm key. The browser fixture exercises the authored actor rather than creating a synthetic spawn. This branch does not rename, retune, or replace the shipped actor.

## Reproduce

From `web/`, serve the production build on preview, then run `node scripts/slatewarden-crypt.mjs --out <evidence-dir>` and repeat with `--mobile`. Use `--url` if preview is not on port 4173.

The fixture enters solo, teleports past the access gate, and waits for the live 130 HP `cd1` actor to wind up. Space on desktop and a dispatched pointer event on the visible Dodge control on emulated mobile each moved the player 2.99 m by recovery, with zero HP loss and no browser errors. Screenshots: `{desktop,mobile}-slatewarden-{tell,recovery}.png`. The tell shows the shipped ground warning; another crypt enemy partly obstructs the recovery view. Recovery is asserted from `cd1`'s state, not inferred from the screenshot.

This is an existing-encounter baseline, not a new playable elite. It does not test normal access, a no-dodge damage control, physical touch input, rewards, or hosted combat. A live variant at `cd1` needs agreement from the combat/spawn owner on a solo-scoped behavior change; a new spawn key would additionally require seed/realm-data approval. No access, combat, or reward data changed here.
