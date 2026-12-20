# W12 — underground transport prep

Base: `cb866a3fe6b39af73717a909012827a72ee5b993`. The [tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) lists B03 (#23) as Astra-owned, W11 (#24) as queued but assigned to a separate lane, and [W12](https://app.notion.com/p/43c9e6f3587b81ef8887f899ff1b0e3c) (#25) as unowned, Queued, and dependent on W05 and B03.

Open the Lanternvein Mine with `?w12=1` to enable a fixed two-way haulage shortcut between the mouth and the upper gallery. Use the existing interaction control at either landing. This is an endpoint transition, not animated climbing or player-built transport. There is no new art: both endpoints use the existing cave and the interaction prompt. The normal walking route remains available.

The W12 zone-registration adapter consumes the hook actually exported at W05 `9283e18`: `ZoneEnv.movePlayer`. It handles solo-only admission, blocked landings (including the upper seal with `?w05=1`), and saving the existing position before relocation. No new save record or schema and no W05 file edits. In a shared realm the opt-in prompt can appear, but the hook cannot move or save the player.

W05 and B03 must supply the excavated space and base lifecycle before routes can attach to editable terrain. Shared routes need authoritative endpoints, occupancy and support checks, a safe exit on invalidation, and a reconnect test before enabling them in multiplayer.
