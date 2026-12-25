// The browser game's own modules, served read-only to the recording page. Nothing is written into web/.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = process.env.WEB;
const out = process.env.OUT;
const basis = resolve(web, "node_modules/three/examples/jsm/libs/basis");

// private tables the page has to read, handed out in memory only
const OPEN = {
  "src/game/play/mobs.ts": "\nexport { MODELS as __MODELS, MOBS as __MOBS };\n",
  "src/game/engine/rig.ts": (s) => s.replace("const geos: THREE.BufferGeometry[] = [];", "(globalThis as any).__parts = this.parts.slice(); const geos: THREE.BufferGeometry[] = [];"),
  "src/game/engine/crowd.ts": "\nexport { parts as __parts, CLIPS as __CLIPS, RATE as __RATE };\n",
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
  server: { port: Number(process.env.PORT || 4391), strictPort: true, host: "127.0.0.1", hmr: false, watch: null, fs: { allow: [web, here] } },
  plugins: [{
    name: "record",
    enforce: "pre",
    transform(code, id) {
      const k = Object.keys(OPEN).find((f) => id.split("?")[0].endsWith(f));
      return k ? { code: typeof OPEN[k] === "string" ? code + OPEN[k] : OPEN[k](code), map: null } : null;
    },
    configureServer(server) {
      server.middlewares.use("/basis", (req, res, next) => {
        const name = ["basis_transcoder.js", "basis_transcoder.wasm"].find((n) => req.url?.split("?")[0] === "/" + n);
        if (!name) return next();
        res.setHeader("Content-Type", name.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(readFileSync(resolve(basis, name)));
      });
      server.middlewares.use("/__page", (_req, res) => {
        res.setHeader("Content-Type", "text/html");
        res.end(`<!doctype html><title>record</title><body><script type="module" src="/@fs/${here.replace(/^\//, "")}/page.ts"></script>`);
      });
      server.middlewares.use("/__save/", (req, res) => {
        const parts = [];
        req.on("data", (b) => parts.push(b));
        req.on("end", () => {
          const name = decodeURIComponent(req.url.slice(1).split("?")[0]).replace(/[^\w./-]/g, "_").replace(/\.\./g, "_");
          const file = resolve(out, "raw", name);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, Buffer.concat(parts));
          res.end("ok");
        });
      });
    },
  }],
};
