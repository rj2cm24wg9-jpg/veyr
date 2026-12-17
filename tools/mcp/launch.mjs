#!/usr/bin/env node
// Starts one of the repo's MCP servers (.mcp.json) with flags that suit the machine it runs on.
//   node tools/mcp/launch.mjs playwright | chrome-devtools | context7
// Versions are pinned here; Chrome DevTools' usage statistics and CrUX lookups are switched off; none of these servers needs a secret, a login or a paid plan.
// In a cloud container (a browser under /opt/pw-browsers, usually running as root) Chromium needs
// --no-sandbox and an explicit binary; on a developer's own machine the servers find the browser themselves.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

const CLOUD_CHROME = "/opt/pw-browsers/chromium";
const chrome = process.env.VEYR_CHROME || (existsSync(CLOUD_CHROME) ? CLOUD_CHROME : "");
const root = typeof process.getuid === "function" && process.getuid() === 0;
const headless = !!chrome || !process.env.DISPLAY && process.platform === "linux";

const SERVERS = {
  playwright: () => ["@playwright/mcp@0.0.87", "--isolated", ...(headless ? ["--headless"] : []), ...(root ? ["--no-sandbox"] : []), ...(chrome ? ["--executable-path", chrome] : [])],
  "chrome-devtools": () => ["chrome-devtools-mcp@1.16.0", "--isolated", "--no-usage-statistics", "--no-performance-crux", ...(headless ? ["--headless"] : []), ...(chrome ? ["--executablePath", chrome] : []), ...(root ? ["--chromeArg=--no-sandbox"] : [])],
  context7: () => ["@upstash/context7-mcp@4.9.13"],
};

const name = process.argv[2];
if (!SERVERS[name]) { console.error(`usage: launch.mjs ${Object.keys(SERVERS).join(" | ")}`); process.exit(2); }
if (process.argv.includes("--print")) { console.log(["npx", "-y", ...SERVERS[name]()].join(" ")); process.exit(0); }
const child = spawn("npx", ["-y", ...SERVERS[name]()], { stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
