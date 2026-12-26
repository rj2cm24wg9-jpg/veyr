class_name SaveGame
## One JSON file a slot, under user:// and nowhere near the web game's saves. A save is written beside the old one and
## then swapped in, and the one before is kept, so a crash or a full disk cannot lose both.

const VERSION := 1
const STAYS_SHUT := "Your journey could not be opened, and nothing of it is lost.\nClose the game and start it again. Until then nothing is saved."
enum {NONE, GOOD, DAMAGED, SHUT} ## what became of reading a file. SHUT: it is there and does not open, which says nothing about what is in it

static var folder := "user://saves"
## What the last `read` has to tell the player, or "".
static var told := ""
## How a file is opened for reading. Tests put one here that is refused, as a console may refuse it for a moment.
static var opener := func(p: String) -> FileAccess: return FileAccess.open(p, FileAccess.READ)
static var _shut := {} ## the journeys that did not open at the start: whoever plays now did not begin from them, so nothing is written there
static var _failed := 0 ## saves that failed one after the other


static func path(slot: int) -> String:
	return "%s/slot_%d.json" % [folder, slot]


static func write(slot: int, data: Dictionary) -> Error:
	var err := DirAccess.make_dir_recursive_absolute(folder)
	if err != OK:
		return err
	if _shut.has(path(slot)):
		return ERR_FILE_CANT_OPEN
	var main := _look(path(slot))
	var kept := _look(path(slot) + ".bak") if main.is != GOOD else {"is": NONE, "data": {}}
	if SHUT in [main.is, kept.is]:
		return ERR_FILE_CANT_OPEN # not known to be damaged or old, so not touched: the next save tries again
	var held: Dictionary = main.data
	# a newer build's save is never written over, nor its last good copy when that is all there is
	if int((held if held else kept.data).get("version", 0)) > VERSION:
		return ERR_FILE_UNRECOGNIZED
	var out := data.duplicate()
	out.version = VERSION
	var tmp := path(slot) + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	f.store_string(JSON.stringify(out))
	f.close()
	if _look(tmp).is != GOOD:
		return ERR_FILE_CORRUPT
	# only a readable save may become the backup: a damaged one must not push the last good copy out. It is kept beside them
	if not held.is_empty():
		err = DirAccess.rename_absolute(path(slot), path(slot) + ".bak")
	elif FileAccess.file_exists(path(slot)):
		err = _put_by(slot, path(slot))
	if err != OK:
		return err
	return DirAccess.rename_absolute(tmp, path(slot))


## {} when there is nothing to load. Falls back to the kept copy when the save is damaged or missing.
static func read(slot: int) -> Dictionary:
	told = ""
	_shut.erase(path(slot))
	var there := false
	# with no save under its own name the game was cut off between two renames: the newest is the one still called .tmp
	var cut := not FileAccess.file_exists(path(slot))
	for p: String in [path(slot) + ".tmp" if cut else path(slot), path(slot) + ".bak"]:
		var file := _look(p, 20)
		if file.is == SHUT:
			_shut[path(slot)] = true
			told = STAYS_SHUT
			return {}
		there = there or file.is == DAMAGED
		var d: Dictionary = file.data
		if d.is_empty():
			continue
		if int(d.version) > VERSION:
			told = "This journey belongs to a newer version of the game. It is left as it is, and what you do now is not saved."
			return {}
		if p.ends_with(".tmp"):
			DirAccess.rename_absolute(p, path(slot)) # what the last save had left to do
		elif p != path(slot):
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
## All of it: a copy left here would come back after a crash.
static func set_aside(slot: int) -> Error:
	for p: String in [path(slot) + ".bak", path(slot) + ".tmp", path(slot)]:
		var err := _put_by(slot, p) if FileAccess.file_exists(p) else OK
		if err != OK:
			return err
	_shut.erase(path(slot))
	return OK


## What a save holds under `key`, or `other` when it is not there or not of that kind. A number counts when it is one.
static func part(d: Dictionary, key: String, other: Variant) -> Variant:
	var v: Variant = d.get(key)
	if other is float or other is int:
		return v if (v is float or v is int) and is_finite(v) else other
	return v if typeof(v) == typeof(other) else other


## True while the journey in this slot is one that did not open at the start.
static func is_shut(slot: int) -> bool:
	return _shut.has(path(slot))


## What the player should read after a save that ended like this, or "". A fault is told at once, then at every tenth try.
static func word(err: Error) -> String:
	if err == OK:
		var again := _failed > 0
		_failed = 0
		return "Your journey is saved again." if again else ""
	_failed += 1
	if _failed % 10 != 1:
		return ""
	match err:
		ERR_FILE_UNRECOGNIZED:
			return "This journey belongs to a newer version of the game. What you do now is not saved."
		ERR_FILE_CANT_OPEN when not _shut.is_empty():
			return "Your journey could not be opened, so what you do now is not saved.\nClose the game and start it again."
	return "Your journey could not be saved. The game keeps trying. The last save is still there."


static func _put_by(slot: int, p: String) -> Error:
	var now := int(Time.get_unix_time_from_system() * 1000)
	var to := "%s/slot_%d_set_aside_%d.json"
	while FileAccess.file_exists(to % [folder, slot, now]):
		now += 1
	return DirAccess.rename_absolute(p, to % [folder, slot, now])


## What is in a file: {is, data}. One that is there and does not open is tried again, a twentieth of a second apart.
static func _look(p: String, tries := 3) -> Dictionary:
	if not FileAccess.file_exists(p):
		return {"is": NONE, "data": {}}
	for i in tries:
		if i > 0:
			OS.delay_msec(50)
		var f: FileAccess = opener.call(p)
		if f == null:
			continue
		var text := f.get_as_text()
		if not f.get_error() in [OK, ERR_FILE_EOF]:
			continue
		var json := JSON.new()
		var d: Variant = json.data if json.parse(text) == OK else null
		if d is Dictionary and d.has("version"):
			return {"is": GOOD, "data": d}
		return {"is": DAMAGED, "data": {}}
	return {"is": SHUT, "data": {}}
