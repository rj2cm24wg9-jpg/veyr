import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type ResolvedConfig } from "vite";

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

// P0-13: embed the texture decoder and the built JS/CSS/font asset list into dist/sw.js so one visit can cache every
// dynamically imported chunk in the background for offline play without fetching them before title interactive.
function swPrecacheManifest(): Plugin {
  let outDir = "dist";
  let precache: string[] = [];
  let base = "/";
  return {
    name: "veyr-sw-precache",
    configResolved(cfg: ResolvedConfig) {
      outDir = resolve(cfg.root, cfg.build.outDir);
      base = cfg.base;
    },
    generateBundle(_opts, bundle) {
      const chunks = Object.keys(bundle)
        .filter((f) => f.startsWith("assets/") && /\.(js|css|woff2)$/.test(f))
        .map((f) => `${base}${f}`)
        .sort();
      // the decoder first: without it every compressed texture is lost, and on a first visit it loads before the worker is there to keep it
      precache = [...BASIS.map((n) => `${base}basis/${n}`), ...chunks];
    },
    closeBundle() {
      const swPath = resolve(outDir, "sw.js");
      if (!existsSync(swPath)) return;
      const src = readFileSync(swPath, "utf8");
      const next = src.replace("const PRECACHE = [];", `const PRECACHE = ${JSON.stringify(precache)};`).replace('const ROOT = "/";', `const ROOT = ${JSON.stringify(base)};`);
      if (next !== src) writeFileSync(swPath, next);
    },
  };
}

// The code names its art, models, textures and sounds from the site's root ("/models/…"), which is right at veyrmarch.vercel.app. Built for a
// sub-folder (`vite build --base=/veyr/`, for GitHub Pages), those names and the web app manifest's get the folder in front. At the root it does nothing.
function subFolder(): Plugin {
  const named = /(["'`])\/(models|textures|audio|art|basis)(?=\/|\1)/g;
  let base = "/", outDir = "dist";
  return {
    name: "veyr-sub-folder",
    apply: "build",
    configResolved(cfg: ResolvedConfig) {
      base = cfg.base;
      outDir = resolve(cfg.root, cfg.build.outDir);
      if (!/^\/([\w.-]+\/)*$/.test(base)) throw new Error(`--base must be a folder of the site, such as /veyr/: ${base}`);
    },
    generateBundle(_opts, bundle) {
      if (base === "/") return;
      for (const file of Object.values(bundle)) if (file.type === "chunk") file.code = file.code.replace(named, `$1${base}$2`);
    },
    closeBundle() {
      const path = resolve(outDir, "manifest.webmanifest");
      if (base !== "/" && existsSync(path)) writeFileSync(path, readFileSync(path, "utf8").replace(/"(start_url|src)": "\//g, `"$1": "${base}`));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), basisTranscoder(), subFolder(), swPrecacheManifest()],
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
          // What the menus, the single-player realm and the world all read and three.js has no part in: a chunk of its own, so the title
          // screen need not fetch the engine to appear, and so the chunks below never need each other to start.
          if (id.includes("vite/preload-helper") || /\/src\/(ui\/flags|game\/(bindings|content|data\/(items|world|caves|mining|second-bell|base-stations)|world\/layout|engine\/(gfx|lowTier|noise|beasts|nightCreatures|meshy1[89]|meshy21|toolkit|refcount|tag|ktx2-manifest)))\.ts$/.test(id)) return "shared";
          // the building kit leans on the woods (look/grove.ts) and the grass on the kit: together
          if (/\/src\/game\/engine\/(kit|brush)\.ts$/.test(id)) return "look";
          // Hearthfen market set pieces (packed mesh data + builders) get their own cached chunk so
          // Game-*.js stays under the 900 kB budget; still a static dependency, loaded with the game. The trees and flax to cut go with them.
          if (/\/src\/game\/(world\/(hearthfen-[^/]+|yard-props)|(world|data)\/second-bell|systems\/(timber|tumble)|woodcutting|fibre)\.ts$/.test(id)) return "hearthfen";
          // its people: their rounds, their evening, their name plates and their bodies
          if (/\/src\/game\/(play\/(village-[^/]+|npc-plates)|engine\/crowd)\.ts$/.test(id)) return "hearthfen";
          // its houses and what they are made of: with the kit they are built from, which this chunk already carries, so no two chunks need each other to start
          if (/\/src\/game\/look\/(fabric|lay|homes|walls)\.ts$/.test(id)) return "hearthfen";
          // the sky's shaders and the fireflies: the same arrangement, for the same budget
          if (/\/src\/game\/engine\/(sky|sky-dusk|sky-phase|fireflies)\.ts$/.test(id)) return "sky";
          // The fire library is third-party and seldom changes: its own cached chunk, loaded with the game as before.
          if (id.includes("/src/game/vendor/patch-fire/")) return "patch-fire";
          // The ore seams' packed rocks and spoil tub: data alone, for the same reason.
          if (/\/src\/game\/world\/seam-(tub-mesh|meshes)\.ts$/.test(id)) return "seams";
          // the steel armour's plates: data alone, too
          if (id.endsWith("/src/game/engine/steel-armour.data.ts")) return "steel-armour";
          // the creek and river: mostly shader text, and Game-*.js has no room to spare for it
          if (/\/src\/game\/engine\/(river|riverlife|ford|reeds|shoals|waymark)\.ts$/.test(id)) return "water";
          // materials, grass, foliage, water, weather and effects of the graphics presets: mostly shader text, for the same reason
          if (id.includes("/src/game/look/")) return "look";
          if (id.includes("node_modules/three/examples/jsm/loaders/KTX2Loader") || id.includes("node_modules/three/examples/jsm/libs/zstddec")) return "three-ktx2";
          if (id.includes("node_modules/three/")) return "three";
        },
      },
    },
  },
});
