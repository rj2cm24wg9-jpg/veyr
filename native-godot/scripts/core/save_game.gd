class_name SaveGame
## One JSON file a slot, under user:// and nowhere near the web game's saves. A save is written beside the old one and
## then swapped in, and the one before is kept, so a crash or a full disk cannot lose both.

const VERSION := 1

static var folder := "user://saves"


static func path(slot: int) -> String:
	return "%s/slot_%d.json" % [folder, slot]


static func write(slot: int, data: Dictionary) -> Error:
	var err := DirAccess.make_dir_recursive_absolute(folder)
	if err != OK:
		return err
	var held := _read(path(slot))
	if int(held.get("version", 0)) > VERSION:
		return ERR_FILE_UNRECOGNIZED # a newer build's save is never written over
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
	# only a readable save may become the backup: a damaged one must not push the last good copy out
	if not held.is_empty():
		err = DirAccess.rename_absolute(path(slot), path(slot) + ".bak")
		if err != OK:
			return err
	return DirAccess.rename_absolute(tmp, path(slot))


## {} when there is nothing to load. Falls back to the kept copy when the save is damaged or missing.
static func read(slot: int) -> Dictionary:
	for p: String in [path(slot), path(slot) + ".bak"]:
		var d := _read(p)
		if d.is_empty():
			continue
		return d if int(d.version) <= VERSION else {}
	return {}


## Puts a journey out of the way, under a name nothing writes to again, before a new one begins in its slot.
static func set_aside(slot: int) -> Error:
	var to := "%s/slot_%d_set_aside_%d.json" % [folder, slot, int(Time.get_unix_time_from_system() * 1000)]
	# the kept copy would bring the old journey back into the slot. Where the save itself is sound the copy adds nothing;
	# where it is not, the copy is the journey
	var sound := not _read(path(slot)).is_empty()
	var err := DirAccess.rename_absolute(path(slot) if sound else path(slot) + ".bak", to)
	if err == OK and FileAccess.file_exists(path(slot) + ".bak"):
		DirAccess.remove_absolute(path(slot) + ".bak")
	return err


static func _read(p: String) -> Dictionary:
	if not FileAccess.file_exists(p):
		return {}
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(p)) != OK:
		return {}
	var d: Variant = json.data
	return d if d is Dictionary and d.has("version") else {}
