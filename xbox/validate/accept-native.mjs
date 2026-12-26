#!/usr/bin/env node
// Decides whether a new package of the Godot game (the primary game, Xbox first) may replace 0.2.18.0. It only reads:
// nothing is built, uploaded or put on a console.
//   node xbox/validate/accept-native.mjs <folder> --run <CI run id> --godot <Godot 4.8 for this computer> [--record <file.json>]
// With --run the package is downloaded from that run into <folder>, which must be new. Without --run or --godot part of
// the checks cannot be made, and then the answer is never "accepted". Exit: 0 accepted, 1 refused, 2 not decided.
// What it measures against is native-baseline.json; what each line means is in xbox/docs/ACCEPT_GODOT.md.
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import zlib from "node:zlib";
import { checkNative, heldIn, openNative } from "./validate-native.mjs";
import { blockMapProblem, nodeProblem, plain, versionAtLeast, zipEntries } from "./validate-package.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const REPO = "repos/rj2cm24wg9-jpg/veyr";
export const BASELINE = JSON.parse(readFileSync(join(HERE, "native-baseline.json"), "utf8"));
const OLD_SAVE = join(HERE, "native-saves", BASELINE.current.version);
export const hash = (data, kind = "sha256") => createHash(kind).update(data).digest("hex");
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
export const few = (list, n = 5) => `${list.slice(0, n).join(", ")}${list.length > n ? `, and ${list.length - n} more` : ""}`;
export const say = (name, problem, good = "") => ({ name, ok: !problem, note: plain(problem || good) });

export const aside = (name, note) => ({ name, ok: true, info: true, note });
/** What somebody made and may have a licence for; an imported one is there as its note. */
const ART = /\.(ogg|wav|mp3|opus|glb|gltf|obj|fbx|res|scn|mesh|png|jpe?g|webp|svg|exr|hdr|dds|ktx2?|woff2?|ttf|otf|ogv|webm)(\.import|\.remap)?$/i;

/** What no package may carry. The first six are long enough that no picture, sound or program hits them by accident; the others are asked only of what people write. */
const PRIVATE = [
  ["a service's key", /(?<![A-Za-z0-9])(?:sb_secret_[\w-]{16,}|sbp_[0-9a-f]{40}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{22,}|glpat-[\w-]{20}|(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Za-z])|AIza[\w-]{35}|GOCSPX-[\w-]{20,}|sk-(?:ant-|proj-)?[\w-]{32,}|[rs]k_(?:live|test)_[A-Za-z0-9]{16,}|sk_[0-9a-f]{40,}|msy_[A-Za-z0-9]{20,}|xox[abeoprs]-[A-Za-z0-9-]{20,}|(?:ntn|secret)_[A-Za-z0-9]{40,}|vc[apikr]_[A-Za-z0-9]{24,}|npm_[A-Za-z0-9]{36})/],
  ["a signed token", /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{16,}/],
  ["a private key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----(?:\\[nr]|\s)*(?:[A-Za-z0-9+/=]|\\[nr]|\s){64,}/],
  ["a private key", /\x30(?:\x82[^]{2}|\x81[^])\x02\x01(?:\x00\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00\x04|\x00\x30\x13\x06\x07\x2a\x86\x48\xce\x3d\x02\x01|\x00\x02\x82\x01[\x00\x01]\x00|\x03\x30\x82[^]{2}\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x07)/], // as bytes, and as a .pfx
  ["an address with a password", /(?<![A-Za-z0-9])(?:https?|wss?|ftp|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/"'<>%\\\0]{1,64}:[^\s:@/"'<>%\\\0]{6,}@[A-Za-z0-9]/],
  ["somebody's home folder", /(?:\/home\/|\/Users\/|[A-Za-z]:\\{1,2}Users\\{1,2})(?!runner|Public|Default|user\/|%)[A-Za-z][\w.-]{1,30}[/\\]/],
  ["an e-mail address", /[\w.+-]@(?:[A-Za-z0-9-]+\.)+(?:com|net|org|io|dev|me|gg|co|uk|eu|app|games?|info|biz|[a-z]{2})(?![A-Za-z0-9])/, "written", /(^|\/)(OFL|LICEN[CS]E|COPYING|COPYRIGHT|NOTICE)[^/]*$/i], // a licence may say how to reach its maker
  ["a password", /(?:(?:api_?key|passw(?:or)?d|access_?token|auth_?token|service_role|private_?key)s?["']?\s*[:=]\s*["'][^"'\s]{8,}|(?:secret|credential)s?["']?\s*[:=]\s*["'](?=[^"'\s]*\d)[^"'\s]{16,})["']/i, "written"],
];
/** A file as text: compiled scripts and compressed scenes are opened, and a program is read with two bytes a letter as well. */
function textsOf(name, d) {
  const kind = d.toString("latin1", 0, 4), flat = d.toString("latin1");
  if (kind === "GDEC") throw new Error("encrypted");
  if (kind === "GDSC") { // the names in a script lie before its texts, four bytes a letter, crossed with 0xb6
    const b = d.readUInt32LE(8) ? zlib.zstdDecompressSync(d.subarray(12)) : d.subarray(12); let at = 16, names = "";
    for (let i = b.readUInt32LE(0); i > 0; i--) { const end = at + 4 + 4 * b.readUInt32LE(at); for (at += 4; at < end; at += 4) names += String.fromCharCode(b[at] ^ 0xb6); names += "\n"; }
    return [names, b.toString("latin1", at)];
  }
  if (kind === "RSCC") {
    const n = Math.floor(d.readUInt32LE(12) / d.readUInt32LE(8)) + 1, parts = []; let at = 16 + 4 * n;
    for (let i = 0; i < n; i++) parts.push(zlib.zstdDecompressSync(d.subarray(at, at += d.readUInt32LE(16 + 4 * i))));
    return [Buffer.concat(parts).toString("latin1")];
  }
  return /\.(exe|dll|cat|p7x)$/.test(name) ? [flat, flat.replace(/([\t\n\r\x20-\x7e])\0/g, "$1")] : [flat];
}
/** Where a key or something private lies; what it says is not repeated. */
function privateIn(p) {
  const files = [...p.entries.filter((e) => e.name !== "Veyrmarch.pck").map((e) => [e.name, () => e.data()]), ...[...p.pck.files.keys()].map((f) => [f, () => p.pck.read(f)])];
  return files.flatMap(([name, read]) => {
    let texts; try { texts = textsOf(name, read()); } catch { return [`${name} cannot be opened`]; }
    const written = !/\.(ctex|oggvorbisstr|fontdata|exe|dll|png|cat|p7x)$/.test(name);
    return [...new Set(PRIVATE.filter(([, re, only, but]) => (written || !only) && !but?.test(name) && texts.some((t) => re.test(t))).map(([what]) => `${what} in ${name}`))];
  });
}

/** The recordings that the game's own list of sounds names, and what can be heard with those that are in the package: by the
 *  rules of its scripts/audio/sound_bank.gd, a sound plays its layers, or its own ones when a layer has no recording. */
function soundsOf(pck, full) {
  const text = pck.read("audio/data/audio.json").toString("utf8"), asked = new Set([...text.matchAll(/"([^"]+\.ogg)"/g)].map((m) => `audio/${m[1]}.import`)), plays = new Set();
  let list = null; try { list = JSON.parse(text); } catch { /* then nothing plays */ }
  const has = (f) => full(`audio/${f}.import`), whole = (layers) => layers?.length > 0 && layers.every((l) => l.files.some(([f]) => has(f)));
  for (const [id, c] of Object.entries(list?.cues ?? {})) if (whole(c.layers) || whole(c.own)) plays.add(id);
  for (const [id, [f]] of Object.entries(list?.beds ?? {})) if (has(f) || has(list.own_beds?.[id]?.[0])) plays.add(`the loop ${id}`);
  for (const [id, t] of Object.entries(list?.music?.themes ?? {})) if ([t.base, t.fight].every((x) => !x || has(x[0]))) plays.add(`the theme ${id}`);
  return { asked, plays };
}

/** The recordings that are held, in the words of export_presets.cfg; "" when none is held any more. */
export const notAllowed = (base) => { const held = Object.keys(base.held).filter((f) => !base.released[f]); return held.length ? `exclude_filter="${held.join(",")}"` : ""; };

/** What a game drawn with the Compatibility renderer may bring to reach the graphics card: Google's ANGLE and Microsoft's compiler. */
const GRAPHICS = ["libEGL.dll", "libGLESv2.dll", "d3dcompiler_47.dll"];
/** All that the package workflow puts into a package. */
const PACKED = /^(Veyrmarch\.(exe|pck)|veyrmarch_engine\.dll|libEGL\.dll|libGLESv2\.dll|d3dcompiler_47\.dll|Assets\/[\w.-]+\.png|AppxManifest\.xml|AppxBlockMap\.xml|\[Content_Types\]\.xml|AppxSignature\.p7x|AppxMetadata\/CodeIntegrity\.cat)$/;

/** What the game was exported for. Godot keeps it in the game's settings: the name, a length, a kind (4 is a text), the text's length, the text. */
function madeFor(pck) {
  const d = pck.read("project.binary"), at = d.indexOf("_custom_features") + 16;
  return at < 16 || at + 12 > d.length || d.readUInt32LE(at + 4) !== 4 ? [] : d.toString("utf8", at + 12, at + 12 + d.readUInt32LE(at + 8)).split(",").map((x) => x.trim());
}

/** An engine that a real console refused starts nothing there, whatever game lies beside it. */
export const startsThere = (engine, base = BASELINE) => say("not an engine that a console has refused", base.refused[hash(engine)]);

/** What can be told from the files alone. `newer`: it is built from Lane 6's newest game, so all of that game must be in it. */
export function checkFiles(p, { base = BASELINE, now = new Date(), newer = false } = {}) {
  const presets = notAllowed(base), out = checkNative(p, { presets, now });
  const id = p.app.identity, app = p.app.applications[0] ?? {}, family = p.app.families[0] ?? {};
  const pck = p.get("Veyrmarch.pck") ?? Buffer.alloc(0), engine = p.get("veyrmarch_engine.dll") ?? Buffer.alloc(0);

  out.push(say("starts the app itself", p.app.applications.length === 1 && app.Id === "App" && app.Executable === "Veyrmarch.exe" && app.EntryPoint === "Veyrmarch.App" ? "" : `Id ${app.Id}, Executable ${app.Executable}, EntryPoint ${app.EntryPoint}`, app.EntryPoint));
  out.push(say("made for the console's Windows", p.app.families.length === 1 && family.Name === "Windows.Universal" && versionAtLeast("10.0.17763.0", family.MinVersion) ? "" : `${family.Name} ${family.MinVersion}`, `${family.Name} from ${family.MinVersion}`));
  const wrong = ["Veyrmarch.exe", "veyrmarch_engine.dll", ...GRAPHICS.filter((f) => p.get(f))].filter((f) => machine(p.get(f)) !== 0x8664);
  out.push(say("app and engine are x64", wrong.length && `${wrong.join(", ")} is not`));

  const beside = p.entries.map((e) => e.name).filter((f) => !PACKED.test(f));
  out.push(say("nothing else lies in the package", beside.length && `${beside.length} that nobody asked for: ${few(beside)}`));
  out.push(say("the game knows that it is on an Xbox", madeFor(p.pck).includes("xbox") ? "" : "it was exported without the feature xbox, so a Series S would get the graphics of a Series X"));

  const barred = base.rejected.find((r) => r.version === id.Version || r.msix === hash(p.game.data) || r.pck === hash(pck));
  out.push(say(`newer than ${base.current.version}`, versionAtLeast(base.current.version, id.Version) && `it is ${id.Version}`, id.Version));
  out.push(say("not a rejected package or its game", barred && `it is ${barred.version}: ${barred.why}`));
  const absent = base.crashFixes.filter((s) => !engine.includes(s));
  out.push(say("the engine has the crash fixes", hash(engine) === base.current.engine ? `it is the engine of ${base.current.version}` : absent.length && `it never says "${absent.join('", "')}"`));

  out.push(startsThere(engine, base));

  const map = blockMapProblem(zipEntries(p.dep.data));
  out.push(say("the dependency is whole", map));
  if (hash(p.dep.data) !== base.dependency) out.push(aside("dependency", `another file than ${base.current.version}'s: look on Windows that Microsoft signed it (Properties, Digital Signatures)`));

  const there = p.pck.files, names = [...there.keys()], worn = Object.keys(base.clothes.files).filter((f) => !base.released[f]);
  // a file, or a folder with a / at its end: that one may be missing whole, and not in part
  const may = Object.keys(base.gone).filter((g) => !g.endsWith("/") || !names.some((f) => f.startsWith(g))), off = (f) => worn.includes(f.replace(/\.(import|remap)$/, "")) || may.some((g) => f === g || (g.endsWith("/") && f.startsWith(g)));
  const listed = Object.entries(base.files).flatMap(([d, names]) => names.map((f) => (d ? `${d}/${f}` : f))), full = (f) => Number(there.get(f)?.split(" ")[0]) > 0;
  // another recording may take a sound's place: then the game's own list of sounds no longer names the older one
  const { asked, plays } = soundsOf(p.pck, full), other = listed.filter((f) => /^audio\/.*\.ogg\.import$/.test(f) && !full(f) && !asked.has(f));
  const known = listed.filter((f) => !other.includes(f) && !off(f));
  const none = known.filter((f) => !full(f)), later = none.filter((f) => !newer && base.newest.added.includes(f)), lost = none.filter((f) => !later.includes(f));
  const part = (name, re) => { const all = known.filter((f) => re.test(f) && !later.includes(f)), no = lost.filter((f) => re.test(f)); out.push(say(name, no.length && `${no.length} of ${all.length} are missing or empty: ${few(no)}`, `all ${all.length} files`)); };
  const MP = /^scripts\/net\/|^data\/net_rules/, QUESTS = /^scripts\/story\/|^data\/(quest|dialogues|people|npc|second_bell)/;
  part("multiplayer is in it", MP);
  part("quests and people are in it", QUESTS);
  part(`everything else of ${(newer ? base.newest : base.current).version} is in it`, new RegExp(`^(?!${MP.source.replaceAll("^", "")}|${QUESTS.source.replaceAll("^", "")})`));

  const lack = [...asked].filter((f) => !full(f) && !base.held[f.slice(0, -7)]).map((f) => f.slice(0, -7)), { cues, beds, themes } = base.sounds;
  const all = [...cues, ...beds.map((s) => `the loop ${s}`), ...themes.map((s) => `the theme ${s}`)], silent = all.filter((s) => !plays.has(s));
  out.push(say("every sound has its recording", [lack.length && `its list names ${lack.length} that are not in it: ${few(lack)}`, silent.length && `${silent.length} of ${all.length} are silent: ${few(silent)}`].filter(Boolean).join("; "), `${all.length} sounds, loops and themes`));
  if (other.length) out.push(aside("other recordings than before", `${other.length} of the older ones are out, and its list of sounds has others in their place: ${few(other)}`));

  if (later.length) out.push(aside(`an older game than ${base.newest.version}`, `${later.length} of its files are not in yet: ${few(later)}`));
  const fresh = names.filter((f) => ART.test(f) && !f.startsWith(".godot/") && !listed.includes(f));
  if (fresh.length) out.push(aside("new sounds, pictures or models", `${fresh.length} that ${base.newest.version} did not have: ${few(fresh)}. Nobody here knows whose they are: look for them in the asset register and the credits`));

  const torn = [...there].filter(([f, v]) => hash(p.pck.read(f), "md5") !== v.split(" ")[1]).map(([f]) => f);
  out.push(say("every file of the game is whole", torn.length && `${torn.length} of ${there.size} are not: ${few(torn)}`, `${there.size} files`));
  // a model, picture or sound is a short note that says where its data lies; without the data the game has a hole and says nothing
  // a table of words is the exception: what was made of it lies beside it, one file a language
  const targets = (f) => { const text = p.pck.read(f).toString("utf8"); return /^importer="csv_translation"/m.test(text) ? names.filter((t) => t.startsWith(f.replace(/csv\.import$/, "")) && t.endsWith(".translation")) : [...text.matchAll(/^path(?:\.\w+)?="res:\/\/([^"]+)"/gm)].map((m) => m[1]); };
  const phones = /\.(etc2|astc)\.ctex$/; // two kinds of picture that a console's graphics card cannot read
  const notes = names.filter((f) => /\.(import|remap)$/.test(f)), bare = notes.filter((f) => { const to = targets(f); return to.some((t) => !p.pck.read(t).length) || to.every((t) => phones.test(t)); });
  out.push(say("every model, picture and sound has its data", bare.length && `${bare.length} of ${notes.length} have none: ${few(bare)}`, `${notes.length} of them`));

  const open = privateIn(p);
  out.push(say("no key, password or personal address", few(open)));

  // Godot writes the place of a sound into the file it makes of it, so a recording that was moved is another file: 32 of its own bytes tell
  const own = new Set(heldIn(there, presets).found), again = Object.keys(base.held).filter((f) => !base.released[f] && !own.has(f)).map((f) => [f, p.pck.holder(Buffer.from(base.heldBytes[f], "hex"))]).filter(([, at]) => at);
  out.push(say("no held recording under another name", again.length && `${again.length}: ${few(again.map(([f, at]) => `${f} in ${at}`), 2)}`));

  // Clothes are part of a body and its pictures. A body that was made smaller or moved wears the same, so its name counts in any folder.
  // One that was dressed anew may come back under that name once `remade` says so; the old one may not
  const { files: was, remade, why } = base.clothes, content = new Map([...there].map(([f, v]) => [v.split(" ")[1], f])), plainly = new Map(names.filter((f) => !f.startsWith(".godot/")).map((f) => [basename(f).replace(/\.(import|remap)$/, ""), f]));
  const named = heldIn(there, `exclude_filter="${worn.join(",")}"`).found.filter((f) => !remade[f]);
  const same = worn.filter((f) => !named.includes(f)).map((f) => [f, content.get(was[f]) ?? (remade[f] ? undefined : plainly.get(basename(f)))]).filter(([, at]) => at);
  const on = [...named, ...same.map(([f, at]) => `${f} as ${at}`)];
  out.push(say("none of the clothes that are held", on.length && `${on.length} of ${worn.length} files: ${few(on, 4)}. ${why}`, `none of ${worn.length} files`));
  const { files: painted, remade: anew } = base.skins, skins = Object.keys(painted).filter((f) => !base.released[f]).map((f) => painted[f].map((m) => content.get(m)).find(Boolean) ?? (anew[f] ? undefined : names.find((n) => basename(n).startsWith(basename(f))))).filter(Boolean);
  out.push(say("no skin whose licence nobody has stated", skins.length && `${few(skins)}. ${base.skins.why}`));
  return out;
}

function machine(exe) {
  if (!exe || exe.length < 64 || exe.toString("latin1", 0, 2) !== "MZ") return 0;
  const at = exe.readUInt32LE(60);
  return at + 6 <= exe.length ? exe.readUInt16LE(at + 4) : 0;
}

/** What to keep about the package: this is what the copy in Drive is compared with, by hand. */
export function record(p) {
  const files = {};
  for (const f of readdirSync(p.dir).filter((n) => /\.(msix|cer|appx)$/i.test(n)).sort()) {
    const data = readFileSync(join(p.dir, f));
    files[f] = { bytes: data.length, sha256: hash(data), md5: hash(data, "md5") };
  }
  const inside = Object.fromEntries(["Veyrmarch.exe", "veyrmarch_engine.dll", "Veyrmarch.pck"].map((f) => [f, { bytes: p.get(f)?.length, sha256: hash(p.get(f) ?? "") }]));
  return { version: p.app.identity.Version, certificate: p.cert.fingerprint.replaceAll(":", ""), files, inside };
}

/** The first place where `now` no longer holds what `was` held, or "". Things may be added after, never lost, changed or moved. */
export function lostFrom(was, now, path = "") {
  if (!was || typeof was !== "object") return Object.is(was, now) ? "" : `${path} was ${JSON.stringify(was)}, is ${JSON.stringify(now) ?? "gone"}`;
  if (!now || typeof now !== "object") return `${path || "all of it"} is gone`;
  for (const [k, v] of Object.entries(was)) {
    const lost = lostFrom(v, now[k], path ? `${path}.${k}` : k);
    if (lost) return lost;
  }
  return "";
}

/** How many of each thing a hero has, in the bag or still owed: what is owed goes into the bag as soon as there is room. */
function owned(player) {
  const n = { ...player?.progress?.owed };
  for (const s of player?.bag ?? []) n[s.def] = (n[s.def] ?? 0) + s.count;
  return n;
}

/** A hero without a body still walks, saves and joins: only looking tells. `tall` is what there is of them to see, in metres. */
const seen = (name, ...tall) => { const not = tall.map((m) => m ?? 0).find((m) => m <= 1.2 || m >= 4); return say(name, not !== undefined && `${not} m of a body`, `${Math.min(...tall)} m tall`); };

export const without = (o, ...names) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !names.includes(k)));

export const lostSettings = (r, old) => lostFrom(old.settings.values, r.settings?.values ?? null) || lostFrom(old.settings.buttons, r.buttons ?? null, "button") || (r.name !== old.name ? `the name is ${r.name}` : "");

/** What the packaged game itself did with a save of the package before it: `r` is what native_probe.gd's "keep" says. */
export function checkSave(r, old, base = BASELINE) {
  const was = without(old.save, "version"), out = [];
  const bad = r.path !== "user://saves/slot_1.json" ? `it looks in ${r.path}` : r.saving !== true ? "saving is off" : !(r.version >= old.save.version) ? `save version ${r.version}, was ${old.save.version}` : "";
  out.push(say("saves stay in the same place", bad, `${r.path}, version ${r.version}`));
  out.push(say(`a ${base.current.version} journey is kept`, r.saved !== 0 ? `it could not be saved (${r.saved})` : lostFrom(was, r.first), "place, bag, quests, marks, kills, owed things, digging"));
  // a little later the hero has settled on the ground, and what was owed may be in the bag
  const settled = (d) => ({ ...d, player: { ...without(d?.player, "pos", "yaw", "hp", "bag"), progress: without(d?.player?.progress, "owed"), owned: owned(d?.player) } });
  out.push(say("and still there after playing on", lostFrom(settled(was), settled(r.later))));
  out.push(say("the save before is kept as a copy", isDeepStrictEqual(r.backup, old.save) ? "" : "slot_1.json.bak is not the old save"));
  out.push(say("a save of a newer game is left alone", isDeepStrictEqual(r.newer?.read, {}) && r.newer.refused && r.newer.same ? "" : "it was opened or written over"));
  out.push(say("a damaged save gives way to its copy", r.damaged?.read?.kept === true && r.damaged.written && r.damaged.copy?.kept === true ? "" : "the copy was not used, or was lost"));
  out.push(say("settings, moved buttons and name are kept", lostSettings(r, old)));
  const gone = Object.entries(base.knows).flatMap(([kind, ids]) => ids.filter((i) => !r[kind]?.includes(i)).map((i) => `${kind} ${i}`));
  out.push(say("every item, quest, boss and person is known", gone.length && few(gone)));
  if (r.credits !== undefined) {
    const missing = base.clothes.credit.filter((w) => !r.credits.includes(w));
    out.push(say("the credits page names the makers of the heroes' clothes", missing.length ? `not there: ${few(missing)}` : r.credits.includes("Polanski") && "it still names those of the clothes that are held"));
  }
  out.push(seen("the hero can be seen", r.tall));
  if (r.version > old.save.version) out.push(aside("save version", `goes from ${old.save.version} to ${r.version}: ${base.current.version} will refuse these saves, so back them up before updating`));
  return out;
}

/** The game as it starts by itself, with an old journey in it: `r` is what native_start.gd says. Loudness is in dB, silence is -200. */
export function checkStart(r, old, base = BASELINE) {
  const xp = old.save.player.progress.xp, quiet = (db) => !(db > -60), none = [quiet(r.music) && "no music", quiet(r.air) && "no wind, no fire"].filter(Boolean).join(", ");
  const silent = r.driver === "Dummy" ? "its settings choose the sound driver that plays nothing" : none || (quiet(r.standing) ? "the village is silent" : quiet(r.steps) ? "the hero's steps are silent" : quiet(r.later) && "it falls silent after a while");
  const fewer = Object.entries(base.village).filter(([who, n]) => r[who] < n).map(([who, n]) => `${r[who]} ${who}, there were ${n}`);
  return [
    say("started by itself, it opens the old journey", r.scene !== "res://scenes/main.tscn" ? `it is in ${r.scene ?? "no village"}` : r.xp !== xp && `the experience was ${xp}, is ${r.xp}`),
    say("the controller moves the hero and opens the menu", !(r.walked > 2) ? `the hero went ${r.walked ?? 0} m` : r.paused !== true ? "the Menu button does nothing" : !r.resumed && "the game stands still when the menu is closed again"),
    say("the game is heard", silent, `music ${r.music} dB, wind and fire ${r.air} dB, steps ${r.steps} dB`),
    ...(fewer.length ? [aside("fewer in the village than before", fewer.join("; "))] : []),
  ];
}

/** Two copies of the packaged game: one opens the world of an old journey, one comes from a world of its own, saves there and goes home. */
export function checkTogether(host, guest, newer = false) {
  const bad = [["the host", host], ["the guest", guest]].filter(([, r]) => r.error || r.roster?.length !== 2 || !r.friends).map(([who, r]) => `${who}: ${r.error || r.closed || `${r.roster?.length ?? 0} here, ${r.friends ?? 0} seen`}`);
  const out = [say("two games join each other", bad.join("; "), "on this computer, not on consoles")];
  if (bad.length) return out;
  if (!newer && !host.asked) out.push(aside("nobody asks the host", `whoever finds the world comes in, as in ${BASELINE.current.version}`));
  else out.push(say("nobody comes in unasked", !host.asked?.length ? "the host was not asked" : host.unasked && "the guest was in before the host said yes"));
  out.push(seen("they can see each other", host.tall, guest.tall));
  out.push(say("both stand on the same hill", !guest.visiting || !isDeepStrictEqual(guest.hill, host.hill) ? "the guest does not see the host's digging" : ""));
  const own = (d) => ({ dig: d?.dig, progress: d?.player?.progress }), place = (d) => d?.player?.pos ?? [];
  const lost = (d) => lostFrom(own(guest.home), own(d)) || (Math.hypot(place(d)[0] - place(guest.home)[0], place(d)[2] - place(guest.home)[2]) < 1 ? "" : `the place was ${place(guest.home)}, is ${place(d)}`);
  out.push(say("a visit leaves the guest's own world alone", guest.saved !== 0 ? `it could not be saved there (${guest.saved})` : [["saved there", guest.during], ["back home", guest.after]].filter(([, d]) => lost(d)).map(([when, d]) => `${when}: ${lost(d)}`)[0], "hill, place and story"));
  const more = owned(guest.home.player); more.mat_fibre = (more.mat_fibre ?? 0) + 1;
  out.push(say("the guest keeps what they gathered there", lostFrom(more, owned(guest.during?.player)) || lostFrom(more, owned(guest.after?.player))));
  return out;
}

/** The CI run: `run`, `jobs` and `holds` (commit -> whether the run's commit contains it) are GitHub's own answers. */
/** What a commit holds for the team and not for the package: tests, tools, papers, and what only the editor reads. */
const AT_HOME = /^(tests|tools|builds)\/|\.(md|uid|jsonl)$|(^|\/)\.\w+$|^(export_presets\.cfg|project\.godot)$/;

/** Whether the game file is the game of its commit, whole and unchanged. `tree`: each file of native-godot there, and git's name for what is in it.
 *  Godot packs a script or a scene in another form, and of a picture or a sound only the note; everything else goes in as it is. */
export function checkSource(p, tree, base = BASELINE) {
  const there = p.pck.files, forms = (f) => [f, `${f}.import`, `${f}.remap`, f.replace(/\.gd$/, ".gdc")], from = new Set([...tree.keys()].flatMap(forms));
  const out = (f) => [f, f.replace(/\.import$/, "")].some((x) => x in base.held || x in base.clothes.files || x in base.gone), meant = [...tree.keys()].filter((f) => !AT_HOME.test(f) && !out(f));
  const lack = meant.filter((f) => !forms(f).some((x) => there.has(x))), strange = [...there.keys()].filter((f) => !from.has(f) && !f.startsWith(".godot/") && f !== "project.binary");
  const other = [...there.keys()].filter((f) => tree.has(f) && !f.endsWith(".import") && hash(Buffer.concat([Buffer.from(`blob ${p.pck.read(f).length}\0`), p.pck.read(f)]), "sha1") !== tree.get(f));
  return say("it is the game of its commit", [lack.length && `${lack.length} of its files are not in it: ${few(lack)}`, strange.length && `${strange.length} are not from it: ${few(strange)}`, other.length && `${other.length} are not as it has them: ${few(other)}`].filter(Boolean).join("; "), `all ${meant.length} files, and nothing else`);
}

export function checkRun(run, jobs, holds, version, base = BASELINE) {
  const out = [];
  out.push(say("built by the package workflow", run.path !== ".github/workflows/xbox-native.yml" && `it is ${run.path}`, `run ${run.run_number} of ${run.head_branch}, commit ${run.head_sha?.slice(0, 9)}`));
  if (!base.branches.includes(run.head_branch)) out.push(aside("another branch", `${run.head_branch} is neither ${base.branches.join(" nor ")}: ask integration prep whether this build is meant for the console`));
  out.push(say("the version is that run's", version !== `0.2.${run.run_number}.0` && `${version} is not run ${run.run_number}`));
  const no = Object.entries(base.commits).filter(([c]) => !holds[c]).map(([c, what]) => `${what} (${c.slice(0, 9)})`);
  out.push(say("both halves are merged in it", no.length && `without ${no.join(" and ")}`, Object.values(base.commits).join(" and ")));
  // the jobs we know of must be there; whatever else was added must have passed too
  const names = [...new Set([...base.jobs, ...jobs.map((j) => j.name)])], failed = names.filter((n) => !jobs.some((j) => j.name === n) || jobs.some((j) => j.name === n && j.conclusion !== "success"));
  out.push(say("every CI job passed", failed.length ? `not passed: ${failed.join(", ")}` : run.conclusion !== "success" && `the run ended as ${run.conclusion}`, `${names.length} jobs`));
  const old = jobs.filter((j) => new RegExp(base.olderCard, "i").test(j.name));
  out.push(say("tried on a card with shader model 5.1, as Charlie's console has", !old.some((j) => j.conclusion === "success") && (old.length ? `"${old[0].name}" ended as ${old[0].conclusion}` : "no job \"like a console: ...\" names shader model 5.1"), old[0]?.name));
  return out;
}

export const gh = (path, binary = false) => execFileSync("gh", ["api", `${REPO}/${path}`], { maxBuffer: 1 << 29, encoding: binary ? "buffer" : "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** The files that a run left behind under this name, checked against the hash GitHub keeps of them. */
export function left(id, name) {
  const { artifacts } = JSON.parse(gh(`actions/runs/${id}/artifacts?per_page=100`)), found = artifacts.filter((a) => a.name === name);
  if (found.length !== 1) throw new Error(`run ${id} has ${found.length} packages called ${name}: it is still running, or the job that makes it failed`);
  const zip = gh(`actions/artifacts/${found[0].id}/zip`, true);
  if (`sha256:${hash(zip)}` !== found[0].digest) throw new Error("the download is not what GitHub says it is");
  return zipEntries(zip).filter((e) => !e.name.endsWith("/"));
}

/** Puts a run's package into a new folder. */
export function download(id, dir, name = "Veyrmarch_xbox") {
  if (existsSync(dir)) throw new Error(`${dir} is there already: give a new folder, so that nothing old is in it`);
  const files = left(id, name);
  mkdirSync(dir, { recursive: true });
  for (const e of files) writeFileSync(join(dir, basename(e.name)), e.data());
}

function askRun(id) {
  const run = JSON.parse(gh(`actions/runs/${id}`)), { jobs } = JSON.parse(gh(`actions/runs/${id}/jobs?per_page=100`));
  const holds = Object.fromEntries([...Object.keys(BASELINE.commits), BASELINE.newest.commit].map((c) => [c, ["ahead", "identical"].includes(JSON.parse(gh(`compare/${c}...${run.head_sha}?per_page=1`)).status)]));
  const { tree, truncated } = JSON.parse(gh(`git/trees/${run.head_sha}:native-godot?recursive=1`));
  if (truncated) throw new Error("GitHub gave only a part of the commit's list of files");
  return { run, jobs, holds, tree: new Map(tree.filter((e) => e.type === "blob").map((e) => [e.path, e.sha])) };
}

/** A script or shader that does not work, something the game wanted and that is not in it, and whatever the game itself calls an error. */
const BROKEN = /(SCRIPT|SHADER) ERROR: .*|ERROR: (Failed loading resource|Resource file not found): .*|ERROR: .*(?=\r?\n +at: push_error )/;

/** Starts the packaged game without a screen, with a home folder of its own, and returns what the probe says, and what else the engine calls an error. */
export function probe(godot, pck, home, env, how = ["-s", join(HERE, "native_probe.gd")]) {
  return new Promise((done, fail) => execFile(godot, ["--headless", "--main-pack", pck, ...how],
    { env: { PATH: process.env.PATH, HOME: home, XDG_DATA_HOME: home, ...env }, timeout: 120000, maxBuffer: 1 << 27, cwd: home }, (error, out, err) => {
      const said = /^PROBE (.*)$/m.exec(out)?.[1], wrong = BROKEN.exec(out + err)?.[0];
      if (!said || error || wrong) fail(new Error(`the game (${env.VEYR_PROBE}) ${wrong ?? (error?.killed ? "hung" : "stopped before it answered")}: ${plain((out + err).trim().split("\n").slice(-3).join(" | "))}`));
      else done({ ...JSON.parse(said), errors: [...new Set((out + err).match(/^ERROR: .*/gm) ?? [])].filter((e) => !/ at exit\b/.test(e)).map(plain) }); // what is still open when a game ends is no fault of the game's
    }));
}

/** Lays the journey of the package before into a home folder, and says what is in it. */
export function seed(home) {
  cpSync(OLD_SAVE, join(home, "VeyrmarchNative"), { recursive: true });
  return { save: json(join(OLD_SAVE, "saves", "slot_1.json")), settings: json(join(OLD_SAVE, "settings.json")), name: /^name="(.*)"$/m.exec(readFileSync(join(OLD_SAVE, "net.cfg"), "utf8"))[1] };
}

export function sameGodot(p, godot) {
  const version = execFileSync(godot, ["--headless", "--version"], { encoding: "utf8" }).trim();
  if (!`${version}.`.startsWith(`${p.pck.engine.replace(/\.0$/, "")}.`)) throw new Error(`this Godot is ${version}, the game was made with ${p.pck.engine}: use the same one`);
}

async function playIt(p, godot, newer) {
  sameGodot(p, godot);
  const work = mkdtempSync(join(tmpdir(), "veyr-accept-")), home = (n) => { mkdirSync(join(work, n)); return join(work, n); };
  try {
    const pck = join(work, "Veyrmarch.pck");
    writeFileSync(pck, p.get("Veyrmarch.pck"));
    const keep = home("keep"), host = home("host"), start = home("start"), door = join(work, "open"), port = String(20000 + 2 * (process.pid % 10000)); // and the one after it, so that two gates can run at once
    // The engine reads override.cfg from beside the game file. A game that is told to keep its errors to itself must say them here;
    // and started without a script of ours it begins with its own first scene
    const aloud = "[application]\nrun/disable_stdout=false\nrun/disable_stderr=false\n";
    writeFileSync(join(work, "override.cfg"), aloud);
    linkSync(pck, join(start, "Veyrmarch.pck"));
    writeFileSync(join(start, "override.cfg"), `${aloud}[autoload]\nNativeStart="*${join(HERE, "native_start.gd")}"\n`);
    const [old] = [keep, host, start].map((h) => seed(h));
    const asked = await Promise.allSettled([
      probe(godot, pck, keep, { VEYR_PROBE: "keep" }),
      probe(godot, pck, host, { VEYR_PROBE: "host", VEYR_NAME: "Ash", VEYR_PORT: port, VEYR_DOOR: door }),
      probe(godot, pck, home("join"), { VEYR_PROBE: "join", VEYR_NAME: "Bea", VEYR_PORT: port, VEYR_DOOR: door }),
      probe(godot, join(start, "Veyrmarch.pck"), start, { VEYR_PROBE: "start" }, []),
    ]);
    const broke = (rs) => rs.find((r) => r.status === "rejected")?.reason.message, errors = [...new Set(asked.flatMap((r) => r.value?.errors ?? []))];
    return [
      ...(broke(asked.slice(3)) ? [say("started by itself, it opens the old journey", broke(asked.slice(3)))] : checkStart(asked[3].value, old)),
      ...(broke(asked.slice(0, 1)) ? [say(`a ${BASELINE.current.version} journey is kept`, broke(asked.slice(0, 1)))] : checkSave(asked[0].value, old)),
      ...(broke(asked.slice(1, 3)) ? [say("two games join each other", broke(asked.slice(1, 3)))] : checkTogether(asked[1].value, asked[2].value, newer)),
      ...(errors.length ? [aside("errors of the engine", `${errors.length}: ${few(errors)}. Ask the lane that built it what they mean`)] : []),
    ];
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Takes "--name value" out of the arguments; "" for one that is not there. */
export const options = (args, ...names) => names.map((n) => { const at = args.indexOf(n); if (at < 0) return ""; const v = args.splice(at, 2)[1]; if (!v || v.startsWith("--")) throw new Error(`${n} needs a value`); return v; });
/** Prints what was found and returns how much of it failed. */
export const show = (rs) => { for (const r of rs) console.log(`${r.info ? "note" : r.ok ? "ok  " : "FAIL"} ${r.name}${r.note ? `: ${r.note}` : ""}`); return rs.filter((r) => !r.ok).length; };
export const showFiles = (kept) => { console.log(`-- ${kept.version}, certificate ${kept.certificate}`); for (const [f, v] of Object.entries(kept.files)) console.log(`   ${f}: ${v.bytes} bytes\n     SHA-256 ${v.sha256}\n     MD5     ${v.md5}`); };

async function main(args) {
  const [id, godot, keep] = options(args, "--run", "--godot", "--record");
  if (args.length !== 1 || args[0].startsWith("--") || (id && !/^\d+$/.test(id))) throw new Error("use: accept-native.mjs <folder> --run <CI run id> --godot <Godot 4.8> [--record <file.json>]");
  if (id) download(id, args[0]);
  const p = openNative(args[0]), kept = record(p), not = [], from = id && askRun(id), newer = Boolean(from && from.holds[BASELINE.newest.commit]);
  let failed = 0;
  showFiles(kept);
  console.log("-- its files");
  failed += show(checkFiles(p, { newer }));
  console.log("-- where it was built");
  if (from) { kept.run = { id: Number(id), commit: from.run.head_sha, branch: from.run.head_branch }; failed += show([...checkRun(from.run, from.jobs, from.holds, kept.version), checkSource(p, from.tree)]); } else { not.push("--run"); console.log("SKIP no --run: nobody says which build this is"); }
  console.log("-- the game itself, without a screen");
  if (godot) failed += show(await playIt(p, godot, newer)); else { not.push("--godot"); console.log("SKIP no --godot: no save was opened and nobody joined"); }
  kept.answer = failed ? "refused" : not.length ? "not decided" : "accepted";
  if (keep) writeFileSync(keep, `${JSON.stringify(kept, null, 2)}\n`);
  console.log(failed ? `\nREFUSED: ${failed} failed. Do not upload or install it. Send this whole output to the lane that built it.`
    : not.length ? `\nNOT DECIDED: run it again with ${not.join(" and ")}.`
      : "\nACCEPTED for Charlie's console test. It has not run on a console, and this does not say it is in Drive.");
  return failed ? 1 : not.length ? 2 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const old = nodeProblem(process.versions.node, zlib.zstdDecompressSync, "22.15");
    if (old) throw new Error(old);
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    console.log(`FAIL ${plain(e.stderr?.toString().trim() || e.message)}\n\nREFUSED: the checks could not be finished. Do not upload or install it.`);
    process.exitCode = 1;
  }
}
