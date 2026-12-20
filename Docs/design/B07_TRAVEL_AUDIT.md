# B07 · Mounts and travel — shipped-game audit

[B07 #44](https://app.notion.com/p/43c9e6f3587b814f9703fb730fe2a4de) is Queued with no agent or branch in Notion. It follows B06 #43 and depends on B05. The tracker calls for dismounting near hazards, testing boat exit, and checking that locked destinations stay locked after reconnect. A remote branch search found no B07 gameplay claim; B4's `devin-b4-steed-water-sfx` owns audio, not this audit.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This slice tests the shipped steed and a locked road in solo play without depending on the full B05 loop. Boats in Drear are set dressing in this build; there is no rideable boat exit to test.

From `web/` with a production preview running, use `node scripts/b07-travel-audit.mjs --out <evidence-dir>` and repeat with `--mobile`. Pass `--url` for a non-default port. The fixture grants level five in a fresh solo save and uses G on desktop and the touch whistle button on mobile.

Both runs accepted the whistle and reported `riding=false, calling=false, modelReady=true` after 48 fixed steps. Both also verified that the Kingsroad into the Medieval Kingdom remains blocked by the Green Gate before and after re-entering the same character and world. Both reported no browser errors. That check uses the shipped portal action from a test waypoint; it does not test a hosted reconnect.

The script intentionally exits nonzero at the mount assertion. `mount()` creates the steed and sets `riding = true`, then the next check in the same `playerUpdate()` immediately dismounts whenever `online` is set. Persisted solo sessions also populate `online`, even though `steedCtx()` correctly allows solo at whistle and mount time. The horse model was loaded on both runs, ruling out a missing model as the cause. To unblock hazard-dismount testing, the Game owner needs to make that check distinguish solo from hosted sessions, retaining the existing death and indoor checks. No gameplay fix or gate change is included here.
