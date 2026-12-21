import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const icons = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
const sheet = readFileSync(new URL("./Sheet.tsx", import.meta.url), "utf8");

// The design sheet kept its own glyph list, which had already
// drifted: map and steed exist in Glyph but never showed on the
// sheet. One GLYPH_NAMES const in icons.tsx now owns the list,
// the GlyphName type derives from it, and the sheet reads it.
test("glyph names are owned once in icons and read by the sheet", () => {
  assert.ok(icons.includes("export const GLYPH_NAMES = ["), "GLYPH_NAMES const missing");
  assert.ok(icons.includes("export type GlyphName = (typeof GLYPH_NAMES)[number];"), "GlyphName must derive from GLYPH_NAMES");
  assert.ok(icons.includes("name: GlyphName"), "Glyph must take GlyphName");
  assert.ok(!sheet.includes("const GLYPHS"), "sheet must not keep its own glyph list");
  assert.ok(sheet.includes("GLYPH_NAMES.map"), "sheet must render GLYPH_NAMES");
});

// ItemIcon branched the rarity glow gate and built its fill inline
// in JSX beside resolved rar; resolve showGlow/glowFill once.
test("item icon resolves rarity glow once", () => {
  assert.ok(icons.includes('const showGlow = rar && rar !== "common";'), "showGlow const missing");
  assert.ok(icons.includes("const glowFill = `url(#vm-glow-${rar})`;"), "glowFill const missing");
  assert.ok(icons.includes("{showGlow && <circle"), "glow circle does not read showGlow");
  assert.ok(icons.includes("fill={glowFill}"), "glow circle does not read glowFill");
});

// Wheat grains recomputed 20 - i * 5 three times per row (both cy
// attrs and both rotate transforms); resolve grain cy once per row.
test("wheat grains resolve row cy once", () => {
  assert.ok(icons.includes("const cy = 20 - i * 5;"), "grain cy const missing");
  assert.equal(icons.split("20 - i * 5").length - 1, 1, "grain cy recomputed");
  assert.ok(icons.includes("cy={cy}"), "grain ellipse does not read cy");
});

// Cookie-core teeth recomputed 24 + cos/sin(a) * 15 twice each per
// tooth (x/y attrs and rotate transform); resolve tx/ty/deg once.
test("cookie core teeth resolve centre once", () => {
  assert.ok(icons.includes("const tx = 24 + Math.cos(a) * 15;"), "tooth tx const missing");
  assert.ok(icons.includes("const ty = 24 + Math.sin(a) * 15;"), "tooth ty const missing");
  assert.equal(icons.split("Math.cos(a)").length - 1, 1, "tooth cos recomputed");
  assert.equal(icons.split("Math.sin(a)").length - 1, 1, "tooth sin recomputed");
  assert.ok(icons.includes("x={tx - 2.5}"), "tooth rect does not read tx");
  assert.ok(icons.includes("y={ty - 2.5}"), "tooth rect does not read ty");
});

// Herb petals built their rotate transform inline in JSX beside
// resolved petal/core; resolve petalRows once.
test("herb petals resolve rows once", () => {
  assert.ok(icons.includes("const petalRows = [0, 60, 120, 180, 240, 300].map((r) => ({ r, transform: `rotate(${r} 24 15)` }));"), "petalRows const missing");
  assert.ok(icons.includes("{petalRows.map((row) => ("), "petals do not read petalRows");
  assert.ok(icons.includes("transform={row.transform}"), "petal does not read row transform");
  assert.ok(!icons.includes("{[0, 60, 120, 180, 240, 300].map"), "petal angles still inline in JSX");
});

// The material lump built its fallback colour inline in JSX beside
// resolved lumpCol; resolve lumpFill once.
test("material lump resolves fallback fill once", () => {
  assert.ok(icons.includes('const lumpFill = lumpCol ?? "#a39888";'), "lumpFill const missing");
  assert.ok(icons.includes("fill={lumpFill}"), "lump path does not read lumpFill");
  assert.ok(!icons.includes('fill={lumpCol ??'), "lump fallback still inline in JSX");
});

// Timber indexed its bark/end-grain pair three times inline in JSX
// beside resolved timber; destructure bark/endGrain once.
test("timber resolves bark and end grain once", () => {
  assert.ok(icons.includes("const [bark, endGrain] = timber;"), "bark/endGrain destructure missing");
  assert.ok(icons.includes("fill={bark}"), "log body does not read bark");
  assert.ok(icons.includes("fill={endGrain}"), "log end does not read endGrain");
  assert.ok(icons.includes("stroke={bark}"), "log ring does not read bark");
  assert.ok(!icons.includes("timber["), "timber pair still indexed in JSX");
});

// The sword guard branched its stroke colour inline in JSX beside
// resolved smacko/blade; resolve guard once.
test("sword guard resolves stroke once", () => {
  assert.ok(icons.includes('const guard = smacko ? "#b5893a" : "#55595e";'), "guard const missing");
  assert.ok(icons.includes("stroke={guard}"), "guard path does not read guard");
  assert.ok(!icons.includes('stroke={smacko ?'), "guard stroke still inline in JSX");
});

// The stew/roast top branched its fill inline in JSX beside
// resolved stew; resolve roastFill once.
test("stew roast resolves top fill once", () => {
  assert.ok(icons.includes('const roastFill = stew ? "#a06030" : "#8a3e22";'), "roastFill const missing");
  assert.ok(icons.includes("fill={roastFill}"), "roast top does not read roastFill");
  assert.ok(!icons.includes('fill={stew ?'), "roast fill still inline in JSX");
});

// The spear tip branched its fill inline in JSX beside resolved
// ember/metal; resolve tipFill once.
test("spear tip resolves fill once", () => {
  assert.ok(icons.includes('const tipFill = ember ? "#ff8a30" : metal;'), "tipFill const missing");
  assert.ok(icons.includes("fill={tipFill}"), "spear tip does not read tipFill");
  assert.ok(!icons.includes('fill={ember ?'), "spear tip fill still inline in JSX");
});

// The bow string branched stroke and width inline in JSX beside
// resolved ember; resolve stringStroke/stringWidth once.
test("bow string resolves stroke and width once", () => {
  assert.ok(icons.includes('const stringStroke = ember ? "#ff8a30" : "#d8d0c0";'), "stringStroke const missing");
  assert.ok(icons.includes("const stringWidth = ember ? 2.2 : 1.6;"), "stringWidth const missing");
  assert.ok(icons.includes("stroke={stringStroke}"), "bow string does not read stringStroke");
  assert.ok(icons.includes("strokeWidth={stringWidth}"), "bow string does not read stringWidth");
  assert.ok(!icons.includes('stroke={ember ?'), "bow string stroke still inline in JSX");
  assert.ok(!icons.includes("strokeWidth={ember ?"), "bow string width still inline in JSX");
});

// The staff orb built its gem fallback inline in JSX beside
// resolved gem/metal; resolve orbFill once.
test("staff orb resolves fallback fill once", () => {
  assert.ok(icons.includes("const orbFill = gem ?? metal;"), "orbFill const missing");
  assert.ok(icons.includes("fill={orbFill}"), "staff orb does not read orbFill");
  assert.ok(!icons.includes("fill={gem ?? metal}"), "staff orb fallback still inline in JSX");
});

// The trinket gem branched its path/shine and built its fallback
// fill inline in JSX beside resolved ring/gem; resolve once.
test("trinket gem resolves paths and fill once", () => {
  assert.ok(icons.includes('const gemPath = ring ? "M24 10 L30 17 L24 22 L18 17 Z" : "M24 20 L32 29 L24 40 L16 29 Z";'), "gemPath const missing");
  assert.ok(icons.includes('const shinePath = ring ? "M21 15 L24 12" : "M20 27 L24 23";'), "shinePath const missing");
  assert.ok(icons.includes('const gemFill = gem ?? "#9b6fd0";'), "gemFill const missing");
  assert.ok(icons.includes("d={gemPath} fill={gemFill}"), "trinket gem does not read gemPath/gemFill");
  assert.ok(icons.includes("d={shinePath}"), "trinket shine does not read shinePath");
  assert.ok(!icons.includes('d={ring ?'), "trinket paths still inline in JSX");
});

// The cut gem built its shade fallback inline in JSX beside
// resolved gem; resolve gemStroke once.
test("cut gem resolves shade stroke once", () => {
  assert.ok(icons.includes('const gemStroke = shade(gem ?? "#888888", 0.6);'), "gemStroke const missing");
  assert.ok(icons.includes("stroke={gemStroke}"), "cut gem does not read gemStroke");
  assert.ok(!icons.includes('stroke={shade(gem ??'), "cut gem shade still inline in JSX");
});

// The sword/greatsword branched blade and guard paths inline in
// JSX beside resolved big; resolve bladePath/guardPath once.
test("sword resolves blade and guard paths once", () => {
  assert.ok(icons.includes('const bladePath = big ? "M10 38 L36 8 L40 8 L40 12 L14 42 Z" : "M12 36 L34 12 L38 12 L38 16 L16 38 Z";'), "bladePath const missing");
  assert.ok(icons.includes('const guardPath = big ? "M8 32 L18 42 M6 44 L10 40" : "M10 30 L18 38 M8 40 L12 36";'), "guardPath const missing");
  assert.ok(icons.includes("d={bladePath}"), "blade does not read bladePath");
  assert.ok(icons.includes("d={guardPath}"), "guard does not read guardPath");
  assert.ok(!icons.includes("d={big ?"), "sword paths still inline in JSX");
});

// The metal bar built its top/side shade fills inline in JSX
// beside resolved metal; resolve topFill/sideFill once.
test("metal bar resolves shade fills once", () => {
  assert.ok(icons.includes("const topFill = shade(metal, 1.15);"), "topFill const missing");
  assert.ok(icons.includes("const sideFill = shade(metal, 0.7);"), "sideFill const missing");
  assert.ok(icons.includes("fill={topFill}"), "bar top does not read topFill");
  assert.ok(icons.includes("fill={sideFill}"), "bar side does not read sideFill");
  assert.ok(!icons.includes("fill={shade(metal,"), "bar shade still inline in JSX");
});

// The steel/black-iron ingot read raw lumpCol in JSX beside
// resolved lumpFill; read the fallback-safe fill once.
test("ingot resolves fallback fill once", () => {
  assert.equal(icons.split("fill={lumpFill}").length - 1, 2, "ingot and lump must both read lumpFill");
  assert.ok(!icons.includes("fill={lumpCol}"), "ingot still reads raw lumpCol");
});

// Herb head branched widowsveil by raw id inline in JSX beside
// resolved marigold/rotcap; resolve widowsveil once.
test("herb resolves widowsveil once", () => {
  assert.ok(icons.includes('const widowsveil = id === "herb_widowsveil";'), "widowsveil const missing");
  assert.ok(icons.includes(") : widowsveil ? ("), "herb head does not read widowsveil");
  assert.ok(!icons.includes('id === "herb_widowsveil" ?'), "widowsveil still branched inline in JSX");
});

// Consumable meat branched jerky by raw id inline beside resolved
// skewer/haunch; resolve jerky once.
test("consumable resolves jerky once", () => {
  assert.ok(icons.includes('const jerky = id === "cons_jerky";'), "jerky const missing");
  assert.ok(icons.includes("if (jerky || skewer || haunch)"), "meat branch does not read jerky");
  assert.ok(!icons.includes('id === "cons_jerky" ||'), "jerky still branched inline");
});

// Material lump branched king-marrow by raw id inline in JSX beside
// resolved ingot/lumpFill; resolve kingMarrow once.
test("material resolves king marrow once", () => {
  assert.ok(icons.includes('const kingMarrow = id === "mat_king_marrow";'), "kingMarrow const missing");
  assert.ok(icons.includes("{kingMarrow && <circle"), "lump does not read kingMarrow");
  assert.ok(!icons.includes('{id === "mat_king_marrow" &&'), "king marrow still branched inline in JSX");
});

// Consumable pie branched two raw ids inline beside resolved
// stew/jerky/skewer/haunch; resolve pie once.
test("consumable resolves pie once", () => {
  assert.ok(icons.includes('const pie = id === "cons_marrow_pie" || id === "cons_home_miner_pie";'), "pie const missing");
  assert.ok(icons.includes("if (pie)"), "pie branch does not read pie");
  assert.ok(!icons.includes('if (id === "cons_marrow_pie"'), "pie still branched inline");
});

// Consumable bread branched by raw id beside resolved stew/pie/jerky; resolve bread once.
test("consumable resolves bread once", () => {
  assert.ok(icons.includes('const bread = id === "cons_bread";'), "bread const missing");
  assert.ok(icons.includes("if (bread)"), "bread branch does not read bread");
  assert.ok(!icons.includes('if (id === "cons_bread")'), "bread still branched inline");
});

// Consumable roast branched two raw ids beside resolved stew/bread; resolve roast once.
test("consumable resolves roast once", () => {
  assert.ok(icons.includes('const roast = id === "cons_roast" || id === "cons_boar_roast";'), "roast const missing");
  assert.ok(icons.includes("if (roast || stew)"), "roast branch does not read roast");
  assert.ok(!icons.includes('if (id === "cons_roast"'), "roast still branched inline");
});

// Consumable flatbread branched by raw id beside resolved bread/roast/pie; resolve flatbread once.
test("consumable resolves flatbread once", () => {
  assert.ok(icons.includes('const flatbread = id === "cons_home_flatbread";'), "flatbread const missing");
  assert.ok(icons.includes("if (flatbread)"), "flatbread branch does not read flatbread");
  assert.ok(!icons.includes('if (id === "cons_home_flatbread")'), "flatbread still branched inline");
});

// Consumable broth branched by raw id beside resolved flatbread/pie; resolve broth once.
test("consumable resolves broth once", () => {
  assert.ok(icons.includes('const broth = id === "cons_bone_broth";'), "broth const missing");
  assert.ok(icons.includes("if (broth)"), "broth branch does not read broth");
  assert.ok(!icons.includes('if (id === "cons_bone_broth")'), "broth still branched inline");
});

// Consumable feast branched by raw id beside resolved broth/flatbread; resolve feast once.
test("consumable resolves feast once", () => {
  assert.ok(icons.includes('const feast = id === "cons_home_hearth_feast";'), "feast const missing");
  assert.ok(icons.includes("if (feast)"), "feast branch does not read feast");
  assert.ok(!icons.includes('if (id === "cons_home_hearth_feast")'), "feast still branched inline");
});

// Generic coin branched by raw id beside resolved metal/trim; resolve coinCrown once.
test("generic resolves coin crown once", () => {
  assert.ok(icons.includes('const coinCrown = id === "coin_crown";'), "coinCrown const missing");
  assert.ok(icons.includes("if (coinCrown)"), "coin branch does not read coinCrown");
  assert.ok(!icons.includes('if (id === "coin_crown")'), "coin crown still branched inline");
});

// Sword blade branched copper/iron by raw id beside resolved smacko; resolve both once.
test("sword resolves copper and iron blade once", () => {
  assert.ok(icons.includes('const copperSword = id === "wpn_copper_sword";'), "copperSword const missing");
  assert.ok(icons.includes('const ironSword = id === "wpn_iron_sword";'), "ironSword const missing");
  assert.ok(icons.includes("const blade = copperSword ?"), "blade does not read copperSword");
  assert.ok(!icons.includes('id === "wpn_copper_sword" ?'), "copper blade still branched inline");
});

// Pick head branched copper by raw id beside resolved cookiePick; resolve copperPick once.
test("pick resolves copper head once", () => {
  assert.ok(icons.includes('const copperPick = id === "wpn_copper_pick";'), "copperPick const missing");
  assert.ok(icons.includes("cookiePick ? \"#b5893a\" : copperPick ?"), "head does not read copperPick");
  assert.ok(!icons.includes('id === "wpn_copper_pick" ?'), "copper head still branched inline");
});

// Consumable liquid fallback branched draught/tonic by substring inline; resolve both once.
test("consumable resolves draught and tonic liquid once", () => {
  assert.ok(icons.includes('const draught = id.includes("draught");'), "draught const missing");
  assert.ok(icons.includes('const tonic = id.includes("tonic");'), "tonic const missing");
  assert.ok(icons.includes("liquids[id] ?? (draught ?"), "liquid does not read draught");
  assert.ok(!icons.includes('(id.includes("draught") ?'), "draught still branched inline");
});

// Generic trim branched unique/legendary rarity inline; resolve gilt once.
test("generic resolves gilt trim once", () => {
  assert.ok(icons.includes('const gilt = rarity === "unique" || rarity === "legendary";'), "gilt const missing");
  assert.ok(icons.includes('const trim = gilt ? "#d7a441"'), "trim does not read gilt");
  assert.ok(!icons.includes('const trim = rarity ==='), "trim still branched inline");
});

// Generic trinket-armour branched slot/kind inline beside resolved gilt; resolve once.
test("generic resolves trinket armour once", () => {
  assert.ok(icons.includes('const trinketArmour = slot === "trinket" && kind === "armour";'), "trinketArmour const missing");
  assert.ok(icons.includes("if (trinketArmour) {"), "branch does not read trinketArmour");
  assert.ok(!icons.includes('if (slot === "trinket"'), "trinket armour still branched inline");
});

// Armour soft branched leather set inline beside resolved dark/lite; resolve leather once.
test("armour resolves leather soft once", () => {
  assert.ok(icons.includes('const leather = set === "leather";'), "leather const missing");
  assert.ok(icons.includes("const soft = leather || tier <= 1;"), "soft does not read leather");
  assert.ok(!icons.includes('const soft = set ==='), "soft still branched inline");
});

// Generic mat branched kind inline beside resolved isGem/isBar; resolve mat once.
test("generic resolves mat kind once", () => {
  assert.ok(icons.includes('const mat = kind === "mat";'), "mat const missing");
  assert.ok(icons.includes("if (mat && matSpecial) {"), "branch does not read mat");
  assert.ok(!icons.includes('if (kind === "mat"'), "mat still branched inline");
});

// Generic weapon branched kind inline beside resolved mat; resolve weapon once.
test("generic resolves weapon kind once", () => {
  assert.ok(icons.includes('const weapon = kind === "weapon";'), "weapon const missing");
  assert.ok(icons.includes("if (weapon) {"), "branch does not read weapon");
  assert.ok(!icons.includes('if (kind === "weapon")'), "weapon still branched inline");
});

// Generic herb branched id prefix inline beside resolved marigold/rotcap; resolve herb once.
test("generic resolves herb prefix once", () => {
  assert.ok(icons.includes('const herb = id.startsWith("herb_");'), "herb const missing");
  assert.ok(icons.includes("if (herb) {"), "branch does not read herb");
  assert.ok(!icons.includes('if (id.startsWith("herb_"))'), "herb still branched inline");
});

// Generic armour branched kind inline beside resolved weapon; resolve armour once.
test("generic resolves armour kind once", () => {
  assert.ok(icons.includes('const armour = kind === "armour";'), "armour const missing");
  assert.ok(icons.includes("if (armour) {"), "branch does not read armour");
  assert.ok(!icons.includes('if (kind === "armour")'), "armour still branched inline");
});

// Generic trinket branched kind inline beside resolved armour; resolve trinket once.
test("generic resolves trinket kind once", () => {
  assert.ok(icons.includes('const trinket = kind === "trinket";'), "trinket const missing");
  assert.ok(icons.includes("if (trinket)"), "branch does not read trinket");
  assert.ok(!icons.includes('if (kind === "trinket")'), "trinket still branched inline");
});

// Generic consumable branched kind inline beside resolved trinket; resolve consumable once.
test("generic resolves consumable kind once", () => {
  assert.ok(icons.includes('const consumable = kind === "consumable";'), "consumable const missing");
  assert.ok(icons.includes("if (consumable) {"), "branch does not read consumable");
  assert.ok(!icons.includes('if (kind === "consumable")'), "consumable still branched inline");
});

// Generic mat gate branched six resolved flags inline; resolve matSpecial once.
test("generic resolves mat special gate once", () => {
  assert.ok(icons.includes("const matSpecial = isGem || ORE_IDS.has(id) || isBar || brick || glass || plank;"), "matSpecial const missing");
  assert.ok(icons.includes("if (mat && matSpecial) {"), "gate does not read matSpecial");
  assert.ok(!icons.includes("if (mat && (isGem"), "mat gate still branched inline");
});
