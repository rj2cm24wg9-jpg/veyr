class_name Places
## Where things stand: rows of data/world.json (nodes, shrines, finds, caches, portals) that belong to a land and lie
## inside the ground that land has. `brought_in` moves what lies past the edge to just inside it, for roads and shrines
## of a land that is not built to its full size yet; in a full land it changes nothing.


static func table(what: String) -> Array:
	return GameData.table("world")[what]


static func of(what: String, zone: String, brought_in := false, key := "zone") -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var ground: Rect2 = Game.world.bounds()
	for r: Dictionary in table(what):
		if r[key] != zone or r.get("x") == null:
			continue
		var at := Vector2(r.x, r.z)
		if not ground.has_point(at):
			if not brought_in:
				continue
			at = at.clamp(ground.position + Vector2.ONE * 4.0, ground.end - Vector2.ONE * 4.0)
		var row := r.duplicate()
		row.at = Vector3(at.x, Game.world.height_at(at.x, at.y), at.y)
		out.append(row)
	return out


## The row with this id, as the table has it.
static func find(what: String, id: String) -> Dictionary:
	for r: Dictionary in table(what):
		if r.id == id:
			return r
	return {}


static func zone_name(zone: String) -> String:
	return str(table_zones().get(zone, {}).get("name", zone))


static func table_zones() -> Dictionary:
	return GameData.table("world").zones
