// Every person in every suit, in every move, measured (scripts/people/matrix.ts says how).
//   node scripts/people/matrix.mjs run <full|light|single|mixed> <part>/<parts> <folder> [--port 5180]
//   node scripts/people/matrix.mjs report <folder> [--pictures 12] [--port 5180]
// `run` leaves a file of counts in the folder for each part, so that parts can run side by side or again; `report` puts them
// together as table.md and worst.json and draws the worst looks. Needs a dev server whose files nobody changes meanwhile.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Head over heels or flat on the ground: open hems are looked into from below, for half a second or once dead. */
const TUMBLING = ["dodge", "dead"];
const PEOPLE = ["hallam", "edric", "aldric", "corin", "isolde"], SUITS = "lishbgzvo", SLOTS = ["head", "chest", "hands", "legs", "feet"];
const NAME = { l: "leather", i: "iron", s: "steel", h: "hound", b: "blackened", g: "grave", z: "bronze", v: "silver", o: "gilded", "-": "own clothes", c: "circlet" };
/** What a view may show before it counts as a fault: parts of the whole figure, in per cent. */
export const LIMIT = { through: 0.3, under: 0.3, open: 0.3 };

/** 121 suits in which every piece meets every other piece of every other slot exactly once, bare slots included. */
function mixed() {
  const out = [];
  for (let a = 0; a < 11; a++) for (let b = 0; b < 11; b++) {
    const code = [a, b, a + b, a + 2 * b, a + 3 * b].map((n, slot) => (SUITS + "-" + (slot ? "-" : "c"))[n % 11]).join("");
    out.push({ who: PEOPLE[(a + 2 * b) % 5], code });
  }
  return out;
}
const everyone = (codes) => PEOPLE.flatMap((who) => codes.map((code) => ({ who, code })));
const SETS = {
  full: () => everyone([...SUITS, "-"].map((l) => l.repeat(5))),
  light: () => everyone([...SUITS, "-"].map((l) => l.repeat(5))).map((j) => ({ ...j, light: true, others: true, most: 2 })),
  single: () => everyone([...SUITS].flatMap((l) => SLOTS.map((_, i) => "-".repeat(i) + l + "-".repeat(4 - i)))).map((j) => ({ ...j, most: 2, turns: true })),
  mixed: () => mixed().map((j) => ({ ...j, most: 2, turns: true })),
};

const [what, ...rest] = process.argv.slice(2), option = (name, or) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : or; };
async function open() {
  const pw = await import(process.env.PLAYWRIGHT || "playwright");
  const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), page = await browser.newPage();
  page.setDefaultTimeout(240000);
  page.on("pageerror", (e) => console.log("page error:", e.message.slice(0, 400)));
  await page.goto(`http://127.0.0.1:${option("port", 5180)}/scripts/people/matrix.html`);
  await page.waitForFunction(() => document.title === "ready");
  return { browser, page };
}
const share = (s, k) => (100 * s[k]) / s.figure;

if (what === "run") {
  const [set, part, folder] = rest, [n, of] = part.split("/").map(Number), jobs = SETS[set]().filter((_, i) => i % of === n - 1), done = [], from = Date.now();
  mkdirSync(folder, { recursive: true });
  const { browser, page } = await open();
  for (const job of jobs) {
    const shots = await page.evaluate((j) => window.matrix.run(j), job);
    if (!shots.length || shots.some((s) => s.figure < 5000)) throw new Error(`${job.who} ${job.code} was not in the picture`);
    done.push({ set, ...job, looks: shots.length, shots: shots.filter((s) => s.through || s.under || s.open) });
    writeFileSync(join(folder, `${set}-${n}of${of}.json`), JSON.stringify({ planned: jobs.length, done }));
  }
  await browser.close();
  console.log(`${set} ${part}: ${done.length} dressed, ${done.reduce((a, d) => a + d.looks, 0)} looks in ${Math.round((Date.now() - from) / 1000)} s`);
} else if (what === "report") {
  const [folder] = rest, all = [];
  let planned = 0;
  for (const f of readdirSync(folder).filter((f) => /^(full|light|single|mixed)-\d+of\d+\.json$/.test(f)).sort()) { const j = JSON.parse(readFileSync(join(folder, f), "utf8")); planned += j.planned; all.push(...j.done); }
  const worst = (list, k) => list.flatMap((d) => d.shots.filter((s) => s[k]).map((s) => ({ who: d.who, code: d.code, set: d.set, light: !!d.light, others: !!d.others, most: d.most, move: s.move, shot: s.shot, yaw: s.yaw, per: share(s, k), what: k, by: k === "open" ? s.rods : k === "under" ? s.hung : s.pairs }))).sort((a, b) => b.per - a.per);
  const pct = (list, k) => !list.length ? "not run" : (worst(list, k)[0]?.per ?? 0).toFixed(2), over = (list, k) => worst(list, k).filter((s) => s.per > LIMIT[k]).length;
  const lines = [`${all.length} of ${planned} dressed people, ${all.reduce((a, d) => a + d.looks, 0)} looks.`, ""];
  const table = (title, head, rows) => lines.push(`### ${title}`, "", `| ${head.join(" | ")} |`, `|${head.map(() => " --- |").join("")}`, ...rows.map((r) => `| ${r.join(" | ")} |`), "");
  const at = (list, tumbling) => list.map((d) => ({ ...d, shots: d.shots.filter((s) => TUMBLING.includes(s.move) === tumbling) }));
  for (const set of ["full", "light"]) for (const tumbling of [false, true]) {
    const of = at(all.filter((d) => d.set === set), tumbling);
    if (of.length) table(`Full suits, ${set === "full" ? "near" : "light versions"}, ${tumbling ? "rolling or fallen" : "standing, moving, fighting, riding"}: worst look, wearer through / inside open`, ["suit", ...PEOPLE], [...SUITS, "-"].map((l) => [NAME[l], ...PEOPLE.map((w) => { const d = of.filter((d) => d.who === w && d.code[0] === l); return `${pct(d, "through")} / ${pct(d, "open")}`; })]));
  }
  const single = at(all.filter((d) => d.set === "single"), false);
  if (single.length) table("One piece alone, not rolling or fallen: worst look over all five people, wearer through / inside open", ["suit", ...SLOTS], [...SUITS].map((l) => [NAME[l], ...SLOTS.map((_, i) => { const d = single.filter((d) => d.code[i] === l); return `${pct(d, "through")} / ${pct(d, "open")}`; })]));
  const legs = (set, l) => pct(at(all.filter((d) => d.set === set && d.code[3] === l), false), "under");
  table("Leg piece through the skirt or tunic over it, or legs through the wearer's boots, not rolling or fallen: worst look", ["leg piece", "alone, under the wearer's own tunic", "in its full suit", "the same, light", "under another suit's skirt"], [...[...SUITS].map((l) => [NAME[l], ...["single", "full", "light", "mixed"].map((set) => legs(set, l))]), ["the wearer's own trousers", "", legs("full", "-"), legs("light", "-"), ""]]);
  const rows = Object.keys(SETS).flatMap((set) => [false, true].map((tumbling) => { const d = at(all.filter((d) => d.set === set), tumbling); return [set, tumbling ? "rolling, fallen" : "all other", d.length, over(d, "through"), pct(d, "through"), over(d, "under"), pct(d, "under"), over(d, "open"), pct(d, "open")]; }));
  table("Looks over the limit", ["set", "moves", "dressed", `wearer over ${LIMIT.through}%`, "worst", `leg over ${LIMIT.under}%`, "worst", `inside over ${LIMIT.open}%`, "worst"], rows);
  const moves = [...new Set(all.flatMap((d) => d.shots.map((s) => s.move)))], by = (m) => all.map((d) => ({ ...d, shots: d.shots.filter((s) => s.move === m) }));
  table("By move, all of the above: worst look", ["move", "wearer through", "leg through", "inside open"], moves.map((m) => [m, pct(by(m), "through"), pct(by(m), "under"), pct(by(m), "open")]));
  // the worst look of each fault: the same two sections, or the same limb, count once
  const list = [], seen = new Set();
  for (const s of [...worst(all, "through"), ...worst(all, "under"), ...worst(all, "open")].sort((a, b) => TUMBLING.includes(a.move) - TUMBLING.includes(b.move) || b.per / LIMIT[b.what] - a.per / LIMIT[a.what])) {
    const top = Object.entries(s.by).sort((a, b) => b[1] - a[1])[0][0], over = Number(top.split("/")[0]);
    const slot = over >= 40 ? 4 : over >= 30 ? 3 : over >= 20 ? 2 : over >= 10 ? 1 : 0, limb = top.replace(/Left|Right/g, "");
    // seen from inside, what the hole is in is told by the limb: leg pieces, or breastplate and helm
    const key = [s.what, limb, TUMBLING.includes(s.move), s.what === "through" ? s.code[slot] : s.what === "under" ? s.code[1] + s.code[3] : /Leg|Foot/.test(limb) ? s.code.slice(3) : s.code.slice(0, 2)].join();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ ...s, top });
  }
  writeFileSync(join(folder, "table.md"), lines.join("\n"));
  const pictures = Number(option("pictures", 12));
  if (pictures) {
    const { browser, page } = await open();
    for (const [i, s] of list.slice(0, pictures).entries()) {
      const r = await page.evaluate((j) => window.matrix.show(j), s);
      s.picture = join(folder, `worst-${String(i + 1).padStart(2, "0")}-${s.who}-${s.code}-${s.move}.jpg`);
      writeFileSync(s.picture, Buffer.from(r.url.split(",")[1], "base64"));
    }
    await browser.close();
  }
  writeFileSync(join(folder, "worst.json"), JSON.stringify(list, null, 1));
  console.log(lines.join("\n"));
  for (const s of list.slice(0, Math.max(pictures, 20))) console.log(`${s.per.toFixed(2)}% ${s.what} ${s.who} ${s.code}${s.light ? " light" : ""} ${s.move}#${s.shot} yaw ${s.yaw} ${JSON.stringify(s.by)} ${s.picture ?? ""}`);
} else console.log("run <full|light|single|mixed> <part>/<parts> <folder>, or report <folder>");
