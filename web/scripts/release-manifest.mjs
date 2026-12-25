// What this build is made of, so a device can tell which of the files it kept are out of date: dist/version.json,
// and the same build id in dist/index.html for the running page to compare against. Read by public/sw.js.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** Folders whose files keep their names between releases. The same list as KEPT in public/sw.js. */
export const KEPT_DIRS = ["art", "audio", "models", "textures"];

const walk = (dir) =>
  !existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
const hash = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);

export function releaseManifest(dist) {
  const url = (file) => encodeURI(`/${relative(dist, file).split(sep).join("/")}`);
  const chunks = walk(join(dist, "assets")).map(url).sort();
  const files = Object.fromEntries(
    KEPT_DIRS.flatMap((d) => walk(join(dist, d)))
      .map((f) => [url(f), hash(readFileSync(f))])
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  // everything a device must hold to run with no network, as [bytes, hash]; the page itself is fetched as "/"
  const offline = Object.fromEntries(
    walk(dist)
      .map((f) => [url(f), f])
      .filter(([u]) => !["/index.html", "/sw.js", "/version.json"].includes(u))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([u, f]) => [u, [statSync(f).size, hash(readFileSync(f))]]),
  );
  // from the contents alone: the same files deployed twice are the same release
  return { build: hash(JSON.stringify([offline])), chunks, files, offline };
}

export function writeRelease(dist) {
  const manifest = releaseManifest(dist);
  writeFileSync(join(dist, "version.json"), JSON.stringify(manifest));
  const page = join(dist, "index.html");
  writeFileSync(page, readFileSync(page, "utf8").replace("</head>", `  <meta name="veyr-build" content="${manifest.build}" />\n  </head>`));
  return manifest;
}

export function releasePlugin() {
  let dist = "dist";
  return {
    name: "veyr-release",
    apply: "build",
    configResolved(cfg) {
      dist = join(cfg.root, cfg.build.outDir);
    },
    closeBundle() {
      if (existsSync(join(dist, "index.html"))) writeRelease(dist);
    },
  };
}
