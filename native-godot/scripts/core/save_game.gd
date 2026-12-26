class_name SaveGame
## One JSON file a slot, under user:// and nowhere near the web game's saves. A save is written beside the old one and
## then swapped in, and the one before is kept, so a crash or a full disk cannot lose both.

const VERSION := 1

static var folder := "user://saves"
## What the last `read` has to tell the player, or "".
static var told := ""


static func path(slot: int) -> String:
	return "%s/slot_%d.json" % [folder, slot]


static func write(slot: int, data: Dictionary) -> Error:
	var err := DirAccess.make_dir_recursive_absolute(folder)
	if err != OK:
		return err
	var held := _read(path(slot))
	# a newer build's save is never written over, nor its last good copy when that is all there is
	if int((held if held else _read(path(slot) + ".bak")).get("version", 0)) > VERSION:
		return ERR_FILE_UNRECOGNIZED
	var out := data.duplicate()
	out.version = VERSION
	var tmp := path(slot) + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	f.store_string(JSON.stringify(out))
	f.close()
	if _read(tmp).is_empty():
		return ERR_FILE_CORRUPT
	# only a readable save may become the backup: a damaged one must not push the last good copy out. It is kept beside them
	if not held.is_empty():
		err = DirAccess.rename_absolute(path(slot), path(slot) + ".bak")
	elif FileAccess.file_exists(path(slot)):
		err = set_aside(slot)
	if err != OK:
		return err
	return DirAccess.rename_absolute(tmp, path(slot))


## {} when there is nothing to load. Falls back to the kept copy when the save is damaged or missing.
static func read(slot: int) -> Dictionary:
	told = ""
	var there := false
	for p: String in [path(slot), path(slot) + ".bak"]:
		there = there or FileAccess.file_exists(p)
		var d := _read(p)
		if d.is_empty():
			continue
		if int(d.version) > VERSION:
			told = "This journey belongs to a newer version of the game. It is left as it is, and what you do now is not saved."
			return {}
		if p != path(slot) and FileAccess.file_exists(path(slot)):
			told = "This journey was mended from its last good copy.\nIt is from %s." % _when(p)
		return d
	if there:
		told = "This journey cannot be read. It is set aside, and a new one begins."
		for p: String in [path(slot), path(slot) + ".bak"]:
			if FileAccess.file_exists(p):
				_put_by(slot, p)
	return {}


static func _when(p: String) -> String:
	var zone: int = Time.get_time_zone_from_system().bias * 60
	return Time.get_datetime_string_from_unix_time(FileAccess.get_modified_time(p) + zone, true).left(16)


## Puts a journey out of the way, under a name nothing writes to again, before a new one begins in its slot.
static func set_aside(slot: int) -> Error:
	return _put_by(slot, path(slot))


static func _put_by(slot: int, p: String) -> Error:
	var now := int(Time.get_unix_time_from_system() * 1000)
	var to := "%s/slot_%d_set_aside_%d.json"
	while FileAccess.file_exists(to % [folder, slot, now]):
		now += 1
	return DirAccess.rename_absolute(p, to % [folder, slot, now])


static func _read(p: String) -> Dictionary:
	if not FileAccess.file_exists(p):
		return {}
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(p)) != OK:
		return {}
	var d: Variant = json.data
	return d if d is Dictionary and d.has("version") else {}
