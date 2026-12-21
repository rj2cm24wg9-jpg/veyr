import { REALM_BURGER_PORTALS, SOLO_BURGER_PORTALS, toWorld } from "../game/data/zones.ts";

// These values come from the shipped portal catalog, never from a save or from player input.
export const soloPortalSeed = [
  `delete from vm_portals where id in (${REALM_BURGER_PORTALS.map((p) => `'${p.id}'`).join(", ")});`,
  `insert into vm_portals (id, from_zone, x, z, r, to_zone, tx, tz, flag) values
  ${SOLO_BURGER_PORTALS.map((p) =>
    `('${p.id}', '${p.from}', ${toWorld(p.from, p.x, p.z).x}, ${p.z}, ${p.r}, '${p.to}', ${toWorld(p.to, p.tx, p.tz).x}, ${p.tz}, null)`
  ).join(",\n")}
  on conflict (id) do update set from_zone = excluded.from_zone, x = excluded.x, z = excluded.z, r = excluded.r,
    to_zone = excluded.to_zone, tx = excluded.tx, tz = excluded.tz, flag = excluded.flag;`,
].join("\n");
