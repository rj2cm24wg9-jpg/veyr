// Draws the web game's own picture of every item (web/src/ui/icons.tsx, with its light and its rarity glow) into one sheet:
//   art/ui/items.png          CELL pixels to a picture, COLUMNS to a row
//   data/item_icons.json      which place in the sheet belongs to which item
// Reads web/; never writes there. Run it again when an item or its drawing changes.
//   node tools/icons/export_icons.mjs            write
//   node tools/icons/export_icons.mjs --check    fail if an item has no place, or the drawings changed since
// Needs what export_data.mjs needs, and Playwright with Chromium to write.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DATA, findModules, web } from "../export_data.mjs";

const CELL = 96;
/** Clear on every side, so that a small copy of one picture takes nothing from the next. */
const CLEAR = 4;
const COLUMNS = 16;

const { ItemIcon, IconDefs } = await web("ui/icons.tsx");
const { PLAY_ITEMS } = await web("game/data/items.ts");
const need = createRequire(join(findModules(), "_.js"));
const { createElement } = need("react");
const { renderToStaticMarkup } = need("react-dom/server");

const ids = Object.keys(PLAY_ITEMS).sort();
const rows = Math.ceil(ids.length / COLUMNS);
const cells = ids.map((id, i) => {
  const at = `left:${(i % COLUMNS) * CELL + CLEAR}px;top:${Math.floor(i / COLUMNS) * CELL + CLEAR}px`;
  return `<div style="position:absolute;${at}">${renderToStaticMarkup(createElement(ItemIcon, { id, size: CELL - CLEAR * 2 }))}</div>`;
});
const page = `<!doctype html><style>*{margin:0}svg{display:block}</style>${renderToStaticMarkup(createElement(IconDefs))}${cells.join("")}`;
const drawn = createHash("sha256").update(page).digest("hex").slice(0, 16);
const table = `{\n"cell":${CELL},\n"columns":${COLUMNS},\n"drawn":"${drawn}",\n"ids":[\n${ids.map((id) => JSON.stringify(id)).join(",\n")}\n]\n}\n`;
const list = join(DATA, "item_icons.json");
const sheet = join(dirname(fileURLToPath(import.meta.url)), "../../art/ui/items.png");

if (process.argv.includes("--check")) {
  const same = existsSync(sheet) && existsSync(list) && readFileSync(list, "utf8") === table;
  console.log(same ? `${ids.length} pictures match web/src` : "out of date: run node native-godot/tools/icons/export_icons.mjs");
  process.exit(same ? 0 : 1);
}
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: COLUMNS * CELL, height: rows * CELL }, deviceScaleFactor: 1 });
await tab.setContent(page);
await tab.screenshot({ path: sheet, omitBackground: true });
await browser.close();
writeFileSync(list, table);
console.log(`${ids.length} pictures, ${COLUMNS * CELL} x ${rows * CELL}`);
process.exit(0);
