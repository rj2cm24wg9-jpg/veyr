# S05 · Boss and tier batches — shipped Stevie baseline

[S05 #48](https://app.notion.com/p/43c9e6f3587b810481e4f9c4e69d9264) is Queued, with no assignee or branch, immediately after S04. It needs S04, S03 and the first W06 batch, paired with E08/W06. No prior S05 branch was found. The dependency work remains separate: `codex/s03-first-boss-pilot-prep`, `codex/e08-tier-pilot-prep`, and B1's `devin-b1-w14-w06-prep`.

Fresh main base: `0dc5edd55ba663520d0974d11dbf07e976c2bb55`. This audit measures shipped Stevie access and rewards independently of the future equipment batches. It does not change the boss roster, campaigns, materials or gates.

The shipped quest data references four bosses in quest steps (Cookie, Boe, Finlay, and the Grave King) and lists two separately as optional (Bram and Stevie). This counts the shipped `BOSSES` registry, not all unique enemies or future campaign slots.

From `web/` with a production preview running, use `node scripts/s05-stevie-audit.mjs --out <evidence-dir>` and repeat with `--mobile`. Pass `--url` for a non-default port. The solo fixture supplies a Copper Sword, uses waypoints and invulnerability, and calls the shipped strike hook rather than playing the fight by hand. The normal solo boss-hit and reward paths still determine the result.

Both runs entered Burger Land before victory, registered 36 strikes to deplete Stevie's 900 HP, and received one Flipper and two Greater Draughts. After reopening the same save, both still had one Flipper and could return to Burger Land with Stevie marked defeated. Neither run recorded browser console or page errors. This is not a balance or touch-combat test.

The shipped Flipper is a tier-4 unique weapon; the audited portal opens before victory in solo. This is not the post-victory material unlock requested by the tracker. Pair approved bosses with the E08 3–6, 7–10, and 11–14 batches and W06 materials before testing new access rules; keep optional rewards out of main-path requirements. This audit does not test hosted access or future tier batches.
