class_name OldJourney
## A journey as the packages up to 0.2.29 kept it (SaveGame's first slot, Player.to_data), read into the realm that keeps journeys
## now. The old file is only read: it stays where it is, and an older package still finds its own.

const SLOT := 1
## Around the bell all is as it was then. Beyond this the land is another one now, so who stood there wakes at home.
const SAME := WildsShape.INNER

## What the player has to hear about the old save, or "".
static var told := ""


## A realm's data for it, for `Game.adopt`. {} when there is none, or none that can be read.
static func read() -> Dictionary:
	var old := SaveGame.read(SLOT)
	told = SaveGame.told
	if old.is_empty() and FileAccess.file_exists(SaveGame.path(SLOT)) and not SaveGame.is_shut(SLOT):
		told = "" # a newer version's: it is left as it is, and the journey that begins here is kept in a place of its own
	return {} if old.is_empty() else as_realm(old)


static func as_realm(old: Dictionary) -> Dictionary:
	var realm := Realm.new()
	var player: String = realm.ask("", "register")["id"]
	var id: String = realm.ask(player, "create_character", {"name": Main.NAMELESS, "look": {}})["id"]
	realm.ask(player, "create_world", {"name": Main.NAMELESS + "'s realm"})
	var out := realm.to_data()
	var was: Dictionary = SaveGame.part(old, "player", {})
	var lived := Progress.new()
	lived.from_data(SaveGame.part(was, "progress", {}))
	var me: Dictionary = out["characters"][id]
	me["xp"] = lived.xp
	me["max_hp"] = lived.max_hp()
	me["hp"] = clampf(float(SaveGame.part(was, "hp", 100.0)), 1.0, lived.max_hp())
	me["kill_counts"] = lived.kills
	me["kills"] = lived.kills.values().reduce(func(n: int, m: int) -> int: return n + m, 0)
	me["quests"] = lived.quests
	me["owed"] = lived.owed
	for mark in lived.marks:
		if mark != "read" and not mark.left(2) in JourneyProgress.FOUND:
			me["flags"][mark] = true
	if lived.marks.has("ember"):
		me["mana_max"] = 30 + 2 * (lived.level() - 1)
		me["quests"][JourneyProgress.BELL] = {"s": GameData.quest(JourneyProgress.BELL).steps.size(), "b": 0, "done": true}
	for boss: String in GameData.bosses:
		if lived.flags.has(GameData.bosses[boss].flag):
			_fallen(out, id, boss)
	me["items"] = _bag(SaveGame.part(was, "bag", []), lived.crowns)
	out["codexes"] = {id: {"read": lived.marks.has("read"), "sb": lived.beats, "follow": lived.follow, "survey": lived.survey,
		"fd": lived.marks.filter(func(m: String) -> bool: return m.left(2) in ["c_", "s_"]), "mg": lived.marks.filter(func(m: String) -> bool: return m.begins_with("v_"))}}
	var built: Dictionary = SaveGame.part(old, "home", {}) # package 3's first homesteads
	if not built.is_empty():
		out["homesteads"] = {id: Home._whole(built)}
		out["codexes"][id]["rc"] = SaveGame.part(built, "rc", [])
	out[Main.KEEPER] = _village(was, SaveGame.part(old, "dig", {}))
	return out


static func _fallen(out: Dictionary, id: String, boss: String) -> void:
	out["world"]["flags"][GameData.bosses[boss].flag] = true
	if out["world"]["boss"].has(boss): # the deep's own two are not in the realm yet
		out["world"]["boss"][boss].merge({"hp": 0, "dead": true}, true)
	out["characters"][id]["flags"][boss] = true
	if not out["grants"].has(id):
		out["grants"][id] = {}
	out["grants"][id][boss] = out["saved_at"]


## In the old order. Money is a stack like any other in the realm, and everybody has the clothes they came in.
static func _bag(stacks: Array, crowns: int) -> Array:
	var out: Array = stacks.filter(func(s: Variant) -> bool: return s is Dictionary and s.has("def")).duplicate(true)
	if not out.any(func(s: Dictionary) -> bool: return s.def == "arm_cloth"):
		var dressed := out.any(func(s: Dictionary) -> bool: return s.get("equipped", false) and GameData.item(s.def).get("slot", "") == "chest")
		out.append({"def": "arm_cloth", "count": 1, "equipped": not dressed})
	if crowns > 0:
		out.append({"def": "coin_crown", "count": crowns, "equipped": false})
	for i in out.size():
		out[i]["uid"] = "i%d" % (i + 1)
	return out


## What Main keeps of the village (Main.snapshot). The old hero looked along its own -Z, this one looks along +Z.
static func _village(was: Dictionary, dig: Variant) -> Dictionary:
	var out := {"first": SaveGame.part(was, "first", false), "dig": dig}
	var pos: Array = SaveGame.part(was, "pos", [])
	if pos.size() == 3 and pos.all(func(x: Variant) -> bool: return x is float or x is int) and Vector2(pos[0], pos[2]).length() < SAME:
		var at := Zones.web(Vector3(pos[0], 0, pos[2]))
		out["pos"] = [at.x, 0.0, at.y]
		out["yaw"] = wrapf(float(SaveGame.part(was, "yaw", 0.0)) + PI - Zones.turn(), -PI, PI)
	return out
