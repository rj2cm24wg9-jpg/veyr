// A LOCAL build of the real game with The Shift Below registered, for playing it before its registration is approved.
// It changes nothing in src/ or server/: two small edits are made to the modules as they are bundled. Never deploy it.
//   npx vite build --config scripts/shift-below/vite.proof.config.mjs      -> node_modules/.shift-proof
//   npx vite preview --outDir node_modules/.shift-proof --host 127.0.0.1 --port 4191 --strictPort
import { readFileSync } from "node:fs";
import { mergeConfig } from "vite";
import base from "../../vite.config.ts";
import { SHIFT_QUEST } from "../../src/game/play/bosses/shift-below.register.ts";

const shiftBelow = () => ({
  name: "shift-below-proof",
  enforce: "pre",
  load(id) {
    if (!id.endsWith("server/seed.sql?raw")) return null;
    const sql = readFileSync(id.replace("?raw", ""), "utf8");
    // the row `npm run seed` would write from SHIFT_BELOW
    const row = `  ('shift_below', 'The Shift Below', 'mine', 16997.5, 61.4, 7.5, 24, 660, 0.6, 800, 170, '[["mat_silver",3]]'::jsonb, 'shift_below'),\n`;
    const at = sql.indexOf("  ('cookie', 'Evil Toy Penguin Caller Cookie'");
    if (at < 0) throw new Error("shift-below proof: vm_bosses rows not found");
    // The realm refuses a member who appears in the mine without passing a door. The road there is a long quest away,
    // so this build has a door by the bedroll, one by Bram's grove, and one back; the rule itself is left alone.
    const door = `\ninsert into vm_portals (id, from_zone, x, z, r, to_zone, tx, tz, flag) values ('proof_mine', 'over', 0, -16, 20, 'mine', 17000, 4, null), ('proof_grove', 'over', 40, 109, 30, 'mine', 17000, 4, null), ('proof_back', 'mine', 17000, 30, 60, 'over', 0, -16, null);\n`
      + `insert into vm_quests (id, def) values ('q_shift_below', '${JSON.stringify(SHIFT_QUEST).replaceAll("'", "''")}'::jsonb);\n`;
    return `export default ${JSON.stringify(sql.slice(0, at) + row + sql.slice(at) + door)}`;
  },
  transform(code, id) {
    if (!id.endsWith("/src/game/play/bosses/index.ts")) return null;
    return `${code}
import { registerShiftBelow } from "./shift-below.register";
registerShiftBelow();
`;
  },
});

export default mergeConfig(base, { plugins: [shiftBelow()], build: { outDir: "node_modules/.shift-proof", emptyOutDir: true } });
