// The browser game's own modules, served read-only to the export page. Nothing is written into web/.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const { WEB: web, OUT: out } = process.env;

export default {
  root: web,
  configFile: false,
  cacheDir: resolve(out, "vite-cache"),
  logLevel: "warn",
  publicDir: "public",
  worker: { format: "es" },
  optimizeDeps: { include: ["three"], exclude: ["@electric-sql/pglite"], entries: [] },
  resolve: { alias: { "three/addons": resolve(web, "node_modules/three/examples/jsm"), three: resolve(web, "node_modules/three") }, dedupe: ["three"] },
  server: { port: Number(process.env.PORT || 4395), strictPort: true, host: "127.0.0.1", hmr: false, watch: null, fs: { allow: [web, here] } },
  plugins: [{
    name: "look",
    configureServer(server) {
      server.middlewares.use("/__page", (_req, res) => {
        res.setHeader("Content-Type", "text/html");
        res.end(`<!doctype html><title>look</title><body><script type="module" src="/@fs/${here.replace(/^\//, "")}/page.ts"></script>`);
      });
      server.middlewares.use("/__save/", (req, res) => {
        const parts = [];
        req.on("data", (b) => parts.push(b));
        req.on("end", () => {
          const file = resolve(out, "raw", decodeURIComponent(req.url.slice(1).split("?")[0]).replace(/[^\w./-]/g, "_").replace(/\.\./g, "_"));
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, Buffer.concat(parts));
          res.end("ok");
        });
      });
    },
  }],
};
