# B05 · Wildlife and livestock — WIP audit

[B05 #42](https://app.notion.com/p/43c9e6f3587b81659ee2fb58c31dc3c2) is Queued with no agent or branch in Notion. Its next action is to track one animal through taming, feeding and breeding, then check population limits after reload. E07 #40 remains paused for E06 to land. W09 #41 already has B3's branch-only weather checkpoint, `d7a184f44f675f5129d8f08241bcf1a98b35395c`; no elite fallback is needed.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice exercises the shipped wild spawn roster and its population limits across solo reload, without depending on the unlanded W09 caller. It does not introduce a livestock care loop. Existing wildlife implementation and scripts, B1 farming, B06 companions, and W09 weather are out of scope. No gameplay files, assets, migrations, or seed changes.
