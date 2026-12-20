# W12 — underground transport prep

Base: `cb866a3fe6b39af73717a909012827a72ee5b993`. The [tracker](https://app.notion.com/p/43c9e6f3587b8108ab97ff474037ce64) lists B03 (#23) as Astra-owned, W11 (#24) as queued but assigned to a separate lane, and [W12](https://app.notion.com/p/43c9e6f3587b81ef8887f899ff1b0e3c) (#25) as unowned, Queued, and dependent on W05 and B03.

This checkpoint scopes a solo pilot using existing world geometry and interaction/save paths. Start with one fixed vertical route; defer player-built routes, progression, rails, carts, lifts, and chunk edits. Reuse the existing saved position rather than adding a schema or a second position record.

W05 and B03 must supply the excavated space and base lifecycle before routes can attach to editable terrain. Shared routes need authoritative endpoints, occupancy and support checks, a safe exit on invalidation, and a reconnect test before enabling them in multiplayer.
