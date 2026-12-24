// The lift in the Smugglers' Cut against the realm's own rule for where a player can be: the real schema and seed in PGlite, and
// a heartbeat every five seconds through a ride each way (src/game/world/cut-ride.ts), whenever the first of them happens to fall.
import assert from "node:assert/strict";
import test from "node:test";
import { openDb } from "../server/db.mjs";
import { toWorld } from "../src/game/data/zones.ts";
import { cutRide, ENDS } from "../src/game/world/cut-ride.ts";

const Z = "cave_smugglers", BEAT = 5, DT = 0.05;

test("a realm follows the lift: its first heartbeat after you step off has you at that end", async () => {
  const db = await openDb(), secret = "test-secret-" + "x".repeat(20);
  const who = { p_player: await db.rpc("vm_register", { p_secret: secret }), p_secret: secret };
  const c = await db.rpc("vm_create_character", { ...who, p_name: "Delver", p_look: {} }), w = await db.rpc("vm_create_world", { ...who, p_name: "Below" });
  const args = { ...who, p_world: w.id, p_char: c.id };
  await db.rpc("vm_enter", args);
  const me = `character_id = '${c.id}' and world_id = '${w.id}'`;
  for (const from of [0, 1]) for (let phase = 0; phase < BEAT; phase += 0.5) {
    const ride = cutRide([0, 0]), p = { x: ENDS[from].x + 1.9, y: 0, z: ENDS[from].z };
    ride.wait(from);
    const at = toWorld(Z, p.x, p.z);
    await db.exec(`update vm_members set zone = '${Z}', dungeon = false, x = ${at.x}, z = ${at.z}, pos_at = now() where ${me}`);
    ride.board(p);
    let ok = null, since = 0, next = phase;
    for (let t = 0, off = false; ; t += DT) {
      if (ride.aboard()) ride.step(p, DT, 0.28);
      if (t >= next) {
        off = !ride.aboard();
        const q = toWorld(Z, p.x, p.z);
        // the time that has gone by since the last one, for a clock that has not
        await db.exec(`update vm_members set pos_at = pos_at - interval '${(t - since).toFixed(2)} seconds' where ${me}`);
        ok = (await db.rpc("vm_heartbeat", { ...args, p_x: q.x, p_z: q.z, p_yaw: 0, p_dungeon: false, p_zone: Z, p_hp: 50, p_play: 0 })).ok;
        since = t;
        next += BEAT;
        if (off) break;
      }
    }
    const { rows: [m] } = await db.pg.query(`select x, z from vm_members where ${me}`), end = toWorld(Z, p.x, p.z);
    assert.ok(ok && Math.hypot(m.x - end.x, m.z - end.z) < 0.1, `from end ${from}, first heartbeat at ${phase} s: the realm has ${m.x}, ${m.z}`);
  }
  await db.pg.close();
});
