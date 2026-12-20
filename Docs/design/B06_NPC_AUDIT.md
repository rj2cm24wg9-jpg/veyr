# B06 · NPCs and companions — WIP audit

[B06 #43](https://app.notion.com/p/43c9e6f3587b81958cb0e5cbeacba90c) is Queued with no agent or branch in Notion. Its next action is to follow a villager through day and night, change reputation, and verify dialogue and recruitment persist. B05 #42 has a B3 audit at `d3be7b0`; both full items still list W09 as a dependency. No elite fallback is needed.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This audit uses the shipped clock, villager routes and dialogue on a fresh solo save. It does not add a reputation or recruitment system, change gameplay, or require the unlanded W09 caller.
