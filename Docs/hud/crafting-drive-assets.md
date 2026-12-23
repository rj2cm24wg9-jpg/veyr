# Crafting UI — Drive asset audit

Checked [START_HERE_FOR_CLAUDE.md](https://drive.google.com/file/d/1gqlnW42K8MGfqUFRbck2IyVUQ1Px2j11/view), the [master catalogue](https://drive.google.com/file/d/1Cvgry6wcC7ROW-NGa-PTvqMcepx46cVj/view), the UI catalogues and both icon archives under [14 — UI, Icons and Fonts / icons](https://drive.google.com/drive/folders/1xqn90uE1zLoo9dDI9bRxWcF1Rc1mzfL5), and [Meshy stuff / Veyrmarch Free Assets / 20_UI_AND_ICONS](https://drive.google.com/drive/folders/1kbal82_R6cHWiMm8xjCveZ7EcsJtinMu). The Meshy folder points to licence-review files, not approved first picks.

Selected from [icons-game-icons-v2.zip](https://drive.google.com/file/d/1Ka5vEI2YNU_2vHC6EZl2yERq-Qxf8Ufc/view); individual licences and authors checked against catalog-G.csv and credited in [CREDITS.md](../../CREDITS.md). All five are CC BY 3.0.

| Use | Exact path inside the archive |
| --- | --- |
| All filter (replaces the shared Book glyph in Crafting only) | `session-G/icons/crafting-tools/bronze-transparent/anvil.svg` |
| Structures filter and station upgrade art (replaces the shared Door glyph in Crafting only) | `session-G/icons/minimap-markers/bronze-transparent/guarded-tower.svg` |
| Quantity increase | `session-G/icons/ui-symbols/bronze-transparent/plus.svg` |
| Quantity decrease | `session-G/icons/ui-symbols/bronze-transparent/minus.svg` |
| Enough materials | `session-G/icons/ui-symbols/bronze-transparent/check-mark.svg` |

- Weapons, Armour, Tools, Consumables, Materials, Misc, and recipe/material artwork already use inventory item icons. Kept to preserve the link with Backpack and Hotbar; none was drawn for this branch.
- Shortage amounts remain signed text (e.g. −3), not an image.
- No suitable Drive asset for the existing HUD-style panel and button state treatments. The [Kenney Fantasy UI Borders pack](https://drive.google.com/file/d/1lEPf-8CpaTl8Ybbso0jomKz-TE9ZzKVe/view) is CC0 but supplies ornamental borders/dividers, not matching gold/muted Craft controls. Kept the responsive CSS gradients, borders and shadows. No texture or font files were added.
