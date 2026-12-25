class_name FoeRules
## vm_loot for the stand-in realm: what a fallen foe pays, once for each life of it, as web/server/schema.sql has it. The
## realm knows a foe by its spawn key alone, so nothing a player sends can choose the prize.

static var _where: Dictionary = {}


## The kind that lives at a key, and whether it comes back: {"kind", "back"}, or {} for a key nobody knows.
static func spawn(key: String) -> Dictionary:
	if _where.is_empty():
		var t: Dictionary = GameData.table("mobs")
		for zone: String in t.spawns:
			for s: Dictionary in t.spawns[zone]:
				_where[s.key] = {"kind": s.kind, "back": s.back}
		for zone: String in t.night:
			for s: Dictionary in t.night[zone]:
				_where[s.key] = {"kind": s.kind, "back": true}
	return _where.get(key, {})


static func loot(realm: LocalRealm, key: String) -> Dictionary:
	var s := spawn(key)
	if s.is_empty():
		return {"error": "Unknown foe"}
	var level := realm.progress.level()
	if realm.felled.has(key) and (float(realm.felled[key]) < 0.0 or float(realm.felled[key]) > now()):
		return {"items": realm.bag.stacks, "drops": [], "got": {}, "dup": true, "xp_gained": 0, "level": level}
	var t: Dictionary = GameData.table("mobs")
	realm.felled[key] = now() + float(t.respawn) if s.back else -1.0
	var def: Dictionary = t.kinds[s.kind]
	var drops: Array = []
	var got: Dictionary = {}
	var full := 0
	for d: Array in def.loot:
		if randf() < float(d[2]):
			var n := realm.bag.add(d[0], int(d[1]))
			full += int(d[1]) - n
			if n > 0:
				drops.append({"item": d[0], "n": n})
				got[d[0]] = int(got.get(d[0], 0)) + n
	realm.kills[s.kind] = int(realm.kills.get(s.kind, 0)) + 1
	realm.progress.gain(int(def.xp))
	return {"items": realm.bag.stacks, "drops": drops, "got": got, "full": full, "dup": false, "xp_gained": int(def.xp), "level": realm.progress.level()}


## Seconds of play, for the realm's own clock.
static func now() -> float:
	return Engine.get_physics_frames() / float(Engine.physics_ticks_per_second)


## The fallen for the save: seconds until each is back, -1 for never.
static func keep(felled: Dictionary) -> Dictionary:
	var out: Dictionary = {}
	for k: String in felled:
		var left := float(felled[k])
		if left < 0.0 or left > now():
			out[k] = -1.0 if left < 0.0 else left - now()
	return out


static func recall(kept: Dictionary) -> Dictionary:
	var out: Dictionary = {}
	for k: String in kept:
		out[k] = -1.0 if float(kept[k]) < 0.0 else float(kept[k]) + now()
	return out
