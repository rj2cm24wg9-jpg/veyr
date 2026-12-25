/**
 * Writes native-godot/audio/data/voice_lines.json: every line somebody can be heard to say, who says it and how long
 * its subtitle stays, read by the voice branch's own collector. No recording is made or bought.
 *
 *   node native-godot/tools/audio/voice_lines.mjs [git ref]
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "../../..");
const REF = process.argv[2] ?? "origin/claude/great-heisenberg-2wyst2";
const MODULES = process.env.VEYR_NODE_MODULES ?? join(REPO, "web/node_modules");

const dir = mkdtempSync(join(tmpdir(), "veyr-voice-"));
try {
	const commit = execFileSync("git", ["-C", REPO, "rev-parse", "--short", REF], { encoding: "utf8" }).trim();
	const tar = execFileSync("git", ["-C", REPO, "archive", REF, "tools/voice", "web/src"], { maxBuffer: 1 << 29 });
	execFileSync("tar", ["-x", "-C", dir], { input: tar });
	symlinkSync(MODULES, join(dir, "web/node_modules"));
	const node = (args, input) => execFileSync("node", ["--experimental-strip-types", "--no-warnings", ...args], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 26, input });
	const lines = JSON.parse(node(["tools/voice/lines.mjs", "--json"]));
	const seconds = JSON.parse(node(["--input-type=module", "-e", `import { readingSeconds } from "./web/src/voice/captions.ts";
		import { readFileSync } from "node:fs";
		process.stdout.write(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(readingSeconds)));`], JSON.stringify(lines.map((l) => l.text))));
	const cast = JSON.parse(readFileSync(join(dir, "tools/voice/cast.json"), "utf8"));
	// the names the game itself shows: the people where they stand, then the bosses, then the voice cast
	const game = JSON.parse(node(["--input-type=module", "-e", `import { PEOPLE } from "./tools/voice/lines.mjs";
		import { BOSSES } from "./web/src/game/data/bosses.ts";
		const list = Array.isArray(BOSSES) ? BOSSES.map((b) => [b.id, b.name]) : Object.entries(BOSSES).map(([id, b]) => [id, b.name]);
		process.stdout.write(JSON.stringify({ ...Object.fromEntries(list), ...Object.fromEntries([...PEOPLE].map(([id, p]) => [id, p.name])) }));`]));
	const names = {};
	const out = {};
	for (const [i, l] of lines.entries()) {
		// the game shows no name over the telling of a boss fight it narrates (Game.ts)
		names[l.who] = l.who === "narrator" ? "" : (game[l.who] ?? cast[l.who]?.name ?? l.who);
		out[`${l.who}/${l.key}`] = [l.text, +seconds[i].toFixed(2), l.channel === "boss" ? 1 : 0];
	}
	const data = { made_by: "native-godot/tools/audio/voice_lines.mjs", from: `${REF} ${commit}`, names, lines: out };
	writeFileSync(join(HERE, "../../audio/data/voice_lines.json"), JSON.stringify(data) + "\n");
	console.log(`${Object.keys(out).length} lines, ${Object.keys(names).length} speakers, from ${commit}`);
} finally {
	rmSync(dir, { recursive: true, force: true });
}
