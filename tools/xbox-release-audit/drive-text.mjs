#!/usr/bin/env node
// Writes the text for the Drive copies of the stale guides, from the repository guides. It never touches Drive.
//   node drive-text.mjs           write Docs/xbox/drive-upload/
//   node drive-text.mjs --check   exit 1 if those files are out of date
//   node drive-text.mjs --verify <prepared file> <text read back from Drive>   exit 1 if the upload differs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const DOCS = new URL("../../Docs/xbox/", import.meta.url);
const OUT = new URL("drive-upload/", DOCS);
const read = (url) => readFileSync(url, "utf8").replace(/\r\n/g, "\n");

/** How a repository file is named to someone reading in Drive. */
const NAMES = {
  "README.md": "\"0 - Start here\"",
  "device-portal.md": "\"1 - Device Portal guide\"",
  "install-iphone.md": "\"2 - iPhone Safari install guide\"",
  "controller.md": "\"3 - Controller guide\"",
  "update-reinstall.md": "\"4 - Update and reinstall\"",
  "troubleshooting.md": "\"5 - Troubleshooting\"",
};

/** One passage that must be there exactly once, so that an edit to a guide cannot silently slip past. */
function swap(text, from, to, file) {
  if (text.split(from).length !== 2) throw new Error(`${file}: expected exactly once: ${from}`);
  return text.replace(from, () => to);
}

const START_TAIL = `## Other guides

In **Veyrmarch / Xbox Development / Guides**:

| Guide | For |
| --- | --- |
| 1 - Device Portal guide | Developer Mode and Device Portal in detail |
| 2 - iPhone Safari install guide | Installing a later package, including from GitHub |
| 3 - Controller guide | Buttons |
| 4 - Update and reinstall | Before installing a second package, or uninstalling |
| 5 - Troubleshooting | Errors and problems |

## About this package and the Drive folder

The file list and checksums are in "Version info 0.1.6.0.txt", in Ready to Install. Keep the folders private. **Never
put a private key there** (\`.pfx\`, \`.pvk\`, \`.p12\`, \`.key\`, \`.pem\`, \`.snk\`), nor a password, player key or \`.env\` file.
`;

export const UPLOADS = [
  {
    source: "README.md",
    file: "0 - Start here.md",
    edit: (t, swapIn) => {
      t = swapIn(t, " The full form is \"Console result intake\" in\n`release-checklist.md`.", "");
      const at = t.indexOf("## Other guides");
      if (at < 0) throw new Error("README.md: no 'Other guides' heading");
      return t.slice(0, at) + START_TAIL;
    },
  },
  { source: "troubleshooting.md", file: "5 - Troubleshooting.md" },
  {
    source: "install-iphone.md",
    file: "2 - iPhone Safari install guide.md",
    edit: (t, swapIn) => swapIn(t, "record the result\nunder \"Console result intake\" in `release-checklist.md`.", "send back what\n\"0 - Start here\", section 6, lists."),
  },
  { source: "update-reinstall.md", file: "4 - Update and reinstall.md" },
  {
    source: "version-info-template.md",
    file: "Version info template.txt",
    edit: (t, swapIn) => swapIn(t, "Copy this to `versions/<version>.md` for each package, put the version in the heading,", "Copy this for each package, put the version in the heading,"),
  },
];

/** The words of a document, without the layout that a Google Docs export changes. */
export function words(text) {
  return text.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "")
    .replace(/\\(?=[^\w\s]|_)/g, "")
    .replace(/^[ \t]*\|?([ \t]*:?-+:?[ \t]*\|)+[ \t]*$/gm, "")
    .replace(/^[ \t]*(#{1,6}|[-*+]|\d+\.)[ \t]+/gm, "")
    .replace(/^[ \t]*(\d+\.)[ \t]+/gm, "")
    .replace(/\[ \]|\u2610/g, "")
    .replace(/\*\*|`|<(?=https?:)|(?<=\S)>/g, "")
    .replaceAll("|", " ")
    .split(/\s+/).filter(Boolean);
}

/** null when they say the same, or where they first differ. */
export function difference(prepared, readBack) {
  let text = readBack;
  try { text = JSON.parse(readBack).fileContent ?? readBack; } catch { /* already plain text */ }
  const want = words(prepared), got = words(text);
  const at = want.findIndex((w, i) => w !== got[i]);
  if (at < 0 && got.length === want.length) return null;
  const from = at < 0 ? want.length : at;
  const near = (list) => list.slice(Math.max(0, from - 4), from + 6).join(" ") || "(nothing)";
  return `word ${from + 1}\n  prepared: ${near(want)}\n  in Drive: ${near(got)}`;
}

export function driveText({ source, file, edit }) {
  let text = read(new URL(source, DOCS));
  if (edit) text = edit(text, (t, from, to) => swap(t, from, to, source));
  for (const [repo, drive] of Object.entries(NAMES)) text = text.replaceAll(`\`${repo}\``, drive);
  const left = /[\w-]+\.md\b|release-checklist|release-audit|versions\//.exec(text)?.[0];
  if (left) throw new Error(`${file}: still refers to the repository file "${left}"`);
  // Google Docs shows bold inside a table as literal asterisks
  if (/^\|.*\*\*.*\|$/m.test(text)) throw new Error(`${file}: bold inside a table`);
  return text;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href && process.argv[2] === "--verify") {
  const [name, readBack] = process.argv.slice(3);
  if (!UPLOADS.some((u) => u.file === name) || !readBack) {
    console.log(`usage: drive-text.mjs --verify <one of: ${UPLOADS.map((u) => u.file).join(" | ")}> <text file>`);
    process.exit(2);
  }
  const found = difference(read(new URL(encodeURIComponent(name), OUT)), readFileSync(readBack, "utf8"));
  console.log(found ? `DIFFERENT: ${name}, ${found}` : `SAME: ${name} matches what was read back`);
  process.exit(found ? 1 : 0);
} else if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const check = process.argv[2] === "--check";
  if (!check) mkdirSync(OUT, { recursive: true });
  let stale = 0;
  for (const u of UPLOADS) {
    const url = new URL(encodeURIComponent(u.file), OUT), text = driveText(u);
    if (!check) writeFileSync(url, text);
    else {
      let have = "";
      try { have = read(url); } catch { /* not written yet */ }
      if (have !== text) { stale++; console.log(`out of date: ${u.file}`); }
    }
  }
  console.log(check ? (stale ? "run drive-text.mjs to rewrite them" : "upload texts are up to date") : `wrote ${UPLOADS.length} files to ${fileURLToPath(OUT)}`);
  process.exit(stale ? 1 : 0);
}
