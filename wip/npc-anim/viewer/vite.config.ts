import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const basisDir = "/home/ubuntu/repos/veyr/web/node_modules/three/examples/jsm/libs/basis";

export default defineConfig({
  root,
  publicDir: "/home/ubuntu/wt-npc-prep/web/public",
  cacheDir: `${root}.vite-cache`,
  plugins: [
    {
      name: "npc-viewer-basis-transcoder",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = new URL(req.url ?? "/", "http://localhost").pathname;
          const files: Record<string, [string, string]> = {
            "/basis/basis_transcoder.js": ["basis_transcoder.js", "text/javascript; charset=utf-8"],
            "/basis/basis_transcoder.wasm": ["basis_transcoder.wasm", "application/wasm"],
          };
          const file = files[path];
          if (!file) {
            next();
            return;
          }
          const bytes = readFileSync(join(basisDir, file[0]));
          res.setHeader("Content-Type", file[1]);
          res.setHeader("Content-Length", String(bytes.byteLength));
          res.end(bytes);
        });
      },
    },
  ],
  resolve: {
    alias: {
      "@game": "/home/ubuntu/wt-npc-prep/web/src/game",
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5181,
    strictPort: true,
    fs: {
      allow: [
        "/home/ubuntu/wt-npc-prep",
        "/home/ubuntu/repos/veyr/web/node_modules",
        "/home/ubuntu/npc-prep",
      ],
    },
  },
});
