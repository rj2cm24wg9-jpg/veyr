class_name Journeys
## The three places a journey can be kept, and how to begin or go on with one.

const SLOTS := 3


## [{slot, empty, name, level, day, at (unix time)}], one for each place.
static func all() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for slot in range(1, SLOTS + 1):
		var d := SaveGame.read(slot)
		if d.is_empty():
			out.append({"slot": slot, "empty": not (FileAccess.file_exists(SaveGame.path(slot)) or FileAccess.file_exists(SaveGame.path(slot) + ".bak")), "unread": true})
			continue
		var r: Dictionary = d.get("realm", {})
		var xp := int(r.get("progress", {}).get("xp", r.get("xp", 0)))
		var level := 1
		while level < GameData.level_xp.size() and xp >= int(GameData.level_xp[level]):
			level += 1
		out.append({"slot": slot, "empty": false, "unread": false, "name": str(r.get("name", "Wanderer")), "level": level, "day": int(d.get("day", 1)),
			"zone": str(d.get("zone", "over")), "at": FileAccess.get_modified_time(SaveGame.path(slot))})
	return out


## The journey played last, or {}.
static func latest() -> Dictionary:
	var best: Dictionary = {}
	for j in all():
		if not j.empty and not j.unread and int(j.at) >= int(best.get("at", 0)):
			best = j
	return best


## "25 December, 17:25", by the clock of the console.
static func when(at: int) -> String:
	var d := Time.get_datetime_dict_from_unix_time(at + int(Time.get_time_zone_from_system().bias) * 60)
	var months := ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
	return "%d %s, %02d:%02d" % [d.day, months[int(d.month) - 1], d.hour, d.minute]


static func words(j: Dictionary) -> String:
	if j.empty:
		return "Place %d: empty" % j.slot
	if j.unread:
		return "Place %d: made by a newer game, or damaged" % j.slot
	return "%s, level %d, day %d" % [j.name, j.level, j.day]


static func go_on(tree: SceneTree, slot: int) -> void:
	Main.slot = slot
	Main.newcomer = {}
	Passage.to(tree, "res://scenes/main.tscn", "The lamps are being lit.")


## Begins anew in a place. A journey that is there already is set aside, never deleted. "" when it has begun, else why not.
static func begin(tree: SceneTree, slot: int, who: Dictionary) -> String:
	if FileAccess.file_exists(SaveGame.path(slot)) or FileAccess.file_exists(SaveGame.path(slot) + ".bak"):
		if SaveGame.set_aside(slot) != OK:
			return "The journey in that place could not be set aside, so nothing was changed."
	Main.slot = slot
	Main.newcomer = who
	Passage.to(tree, "res://scenes/main.tscn", "Welcome to Hearthfen, %s." % who.name)
	return ""
