import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type ResolvedConfig } from "vite";
import { TRACKS, type TrackDef } from "./src/audio/manifest";
import { withheldAudioFiles } from "./src/audio/delivery.ts";

// GX-B02: KTX2Loader fetches the Basis transcoder by fixed file name from one directory. The two files are served from
// three's own copy at /basis/ (dev) and written to dist/basis/ (build), so nothing is fetched from another host.
const BASIS = ["basis_transcoder.js", "basis_transcoder.wasm"];
const basisFile = (name: string) => readFileSync(fileURLToPath(new URL(`./node_modules/three/examples/jsm/libs/basis/${name}`, import.meta.url)));
function basisTranscoder(): Plugin {
  return {
    name: "veyr-basis-transcoder",
    configureServer(server) {
      server.middlewares.use("/basis", (req, res, next) => {
        const name = BASIS.find((n) => req.url?.split("?")[0] === `/${n}`);
        if (!name) return next();
        res.setHeader("Content-Type", name.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(basisFile(name));
      });
    },
    generateBundle() {
      for (const name of BASIS) this.emitFile({ type: "asset", fileName: `basis/${name}`, source: basisFile(name) });
    },
  };
}

// P0-13: embed the built JS/CSS/font asset list into dist/sw.js so one visit can cache every
// dynamically imported chunk in the background for offline play without fetching them before title interactive.
function swPrecacheManifest(): Plugin {
  let outDir = "dist";
  let precache: string[] = [];
  return {
    name: "veyr-sw-precache",
    configResolved(cfg: ResolvedConfig) {
      outDir = resolve(cfg.root, cfg.build.outDir);
    },
    generateBundle(_opts, bundle) {
      precache = Object.keys(bundle)
        .filter((f) => f.startsWith("assets/") && /\.(js|css|woff2)$/.test(f))
        .map((f) => `/${f}`)
        .sort();
    },
    closeBundle() {
      const swPath = resolve(outDir, "sw.js");
      if (!existsSync(swPath)) return;
      const src = readFileSync(swPath, "utf8");
      const next = src.replace("const PRECACHE = [];", `const PRECACHE = ${JSON.stringify(precache)};`);
      if (next !== src) writeFileSync(swPath, next);
    },
  };
}

function soundtrackDelivery(): Plugin {
  let outDir: string;
  return {
    name: "veyr-soundtrack-delivery",
    apply: "build",
    configResolved(cfg) {
      outDir = resolve(cfg.root, cfg.build.outDir);
    },
    closeBundle() {
      for (const path of withheldAudioFiles) rmSync(resolve(outDir, "." + path), { force: true });
      for (const track of Object.values<TrackDef>(TRACKS)) {
        if (track.delivery !== "hold") continue;
        for (const { src } of track.files) rmSync(resolve(outDir, "." + src), { force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), basisTranscoder(), swPrecacheManifest(), soundtrackDelivery()],
  // procedural-animals uses module workers when vendored; keep this compatible with its Vite entry.
  worker: { format: "es" },
  // single player runs the realm's SQL in the browser (PGlite ships its own wasm and data files)
  optimizeDeps: { exclude: ["@electric-sql/pglite", "procedural-animals"] },
  build: {
    target: "es2022",
    // P0-13: Game-*.js must stay < 900 kB minified; three.js is split into its own cached vendor chunk.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/examples/jsm/loaders/KTX2Loader") || id.includes("node_modules/three/examples/jsm/libs/zstddec")) return "three-ktx2";
          if (id.includes("node_modules/three/")) return "three";
        },
      },
    },
  },
});
