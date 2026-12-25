// The browser game's own modules, served read-only to page.ts. Nothing is written into web/.
//   WEB   <checkout>/web
//   FROM  the folder with the files of tools/asset-pipeline/characters/pack.mjs --level 2
//   OUT   a scratch folder
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), { WEB: web, FROM: from, OUT: out } = process.env;
const basis = resolve(web, "node_modules/three/examples/jsm/libs/basis");
// private parts the page has to reach, handed out in memory only
const OPEN = {
  "src/game/engine/people.ts": "\nexport { fitsOf as __fitsOf, wornBy as __wornBy, cloth as __cloth, STRANDS as __STRANDS, PAINTED as __PAINTED, OUTFIT as __OUTFIT, WOOL as __WOOL, HAIR_GREY as __HAIR_GREY };\n",
  "src/game/engine/hall.ts": "\nexport { STANCE as __STANCE };\n",
};

export default {
  root: web,
  configFile: false,
  cacheDir: resolve(out, "vite-cache"),
  logLevel: "warn",
  publicDir: "public",
  worker: { format: "es" },
  optimizeDeps: { include: ["three"], exclude: ["@electric-sql/pglite", "procedural-animals"], entries: [] },
  resolve: { alias: { three: resolve(web, "node_modules/three") }, dedupe: ["three"] },
  server: { port: Number(process.env.PORT || 4392), strictPort: true, host: "127.0.0.1", hmr: false, watch: null, fs: { allow: [web, here] } },
  plugins: [{
    name: "people",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0], k = Object.keys(OPEN).find((f) => file.endsWith(f));
      if (k) return { code: code + OPEN[k], map: null };
      // someone's place in the crowd shifts their breathing: here everyone begins alike
      if (file.endsWith("src/game/engine/people-skin.ts")) return { code: code.replaceAll("this.rig.group.id % 17", "0"), map: null };
      return null;
    },
    configureServer({ middlewares }) {
      // people and suits with every triangle they have, in place of the thinned ones the browser game ships
      middlewares.use("/models/", (req, res, next) => {
        const id = /^\/(shared_(?:player|armour)_\w+_a)\.glb$/.exec(req.url.split("?")[0])?.[1], file = id && resolve(from, id + "_x.glb");
        if (!file || !existsSync(file)) return next();
        res.setHeader("Content-Type", "model/gltf-binary");
        createReadStream(file).pipe(res);
      });
      middlewares.use("/basis", (req, res, next) => {
        const name = ["basis_transcoder.js", "basis_transcoder.wasm"].find((n) => req.url?.split("?")[0] === "/" + n);
        if (!name) return next();
        res.setHeader("Content-Type", name.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(readFileSync(resolve(basis, name)));
      });
      middlewares.use("/__page", (_req, res) => {
        res.setHeader("Content-Type", "text/html");
        res.end(`<!doctype html><title>people</title><body><script type="module" src="/@fs/${here.replace(/^\//, "")}/page.ts"></script>`);
      });
      middlewares.use("/__save/", (req, res) => {
        const parts = [];
        req.on("data", (b) => parts.push(b));
        req.on("end", () => {
          const file = resolve(out, "raw", decodeURIComponent(req.url.slice(1).split("?")[0]).replace(/[^\w.-]/g, "_"));
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, Buffer.concat(parts));
          res.end("ok");
        });
      });
    },
  }],
};
