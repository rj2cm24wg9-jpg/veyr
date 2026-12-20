# A3 fresh-start smoke evidence (WIP)

Base: fetched `origin/main` at `0dc5edd55ba663520d0974d11dbf07e976c2bb55`.
Branch: `devin/devin-a3-fresh-start-smoke`.

The W01 caveat mentions a main-menu **Begin** timeout and a toast that never
clears. On a production preview from this base, fresh Playwright desktop
(1280×720) and touch/mobile (844×390) contexts both rendered the title menu.
Its buttons were **Play**, **Single Player**, and **Settings**; there were zero
buttons whose accessible name was exactly **Begin**. The in-game first-play
hint is a separate surface labelled **Tap to begin**. This reproduces the missing
selector, not the original end-to-end failure: the original script, command
and stack are not identified yet. The unchanged CI smoke and the real solo
entry/hint/toast flow are being checked separately.

No product code, tests, save schema or live database changes. No PR or deployment.
