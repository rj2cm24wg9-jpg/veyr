extends Node
## Autoload. The journey being played: the realm that decides everything, which character is ours, and what we have been
## told so far. Nodes ask with `await Game.ask(rule, args)` and draw `sheet`, `bag`, `world` and the rest.
##
## Alone, and for the host of a co-op game, the realm is in this process. A guest has none: `Net` carries the question to
## the host, and the host's answer and every change come back the same way. So always `await` an ask.

## Parts of what we know that changed: sheet, bag, world, boss, clock, nodes, dead_mobs, members, homestead, seams, earth, ground, trade.
signal changed(part: StringName)
signal entered
signal left
## The journey has been written, or has not (SaveGame.word has the words for the player).
signal wrote(err: Error)
## A line for the player: refusals, finds, small news.
signal said(text: String)
## Something was paid out: {drops, xp_gained, level, full}. The HUD shows it.
signal paid(what: Dictionary)

const FOLDER := "user://journeys"
const SLOTS := 4
const HEARTBEAT := 1.0
const AUTOSAVE := 45.0

## Tests point this elsewhere.
var folder := FOLDER
## Off, nothing is read from the disk or written to it: tests and pictures.
var keeps := true
## On, the realm's clock goes by the game's own time and not the wall's, so that a run faster than life sees the same hours.
var game_time := false
## A file of rows laid over the realm's tables for the journeys begun or opened from now on (Content.laid_over), or "".
var overlay := ""
## How many stacks a bag of these journeys holds: hotbar 7 and backpack 20 (Charlie, 21 Dec 2026). 0 for no limit, as the web.
var bag_slots := Inventory.SLOTS
## What is kept in the save beside the realm's own tables: a name nobody else uses -> Callable() -> plain JSON data. It is asked
## when the journey is written; `kept(name)` answers what the save held. A name nobody asks for any more stays in the save.
var keepers: Dictionary[String, Callable] = {}
## How the last write went. Waited for with save(true).
var written := OK
## What the last `open` or `adopt` has to tell the player about the save, or "".
var told := ""
var slot := 0
var realm: Realm
## Set while we are a guest: Callable(rule, args) -> Dictionary, awaited.
var carrier := Callable()
## Set by `Net` while our own realm lets friends in.
var open_door := false
var player := ""
var hero := ""
var session := ""

var sheet: Dictionary = {}
var bag: Array = []
var world: Dictionary = {}
var boss: Dictionary = {}
var nodes: Dictionary = {}
var dead_mobs: Dictionary = {}
var members: Dictionary = {}
var homestead: Dictionary = {}
var homesteads: Dictionary = {}
var seams: Dictionary = {}
var earth: Dictionary = {}
var ground: Dictionary = {}
var trade: Dictionary = {}
var member_flags: Dictionary = {}
## This character's diary: what was seen, read, met and set. Kept with the save, by the web game's own short keys.
var codex: Dictionary = {}
var hour := 7.3
var day := 1

## Where our hero stands: a zone and a place in it.
var zone := "over"
var place := Vector3.ZERO
var yaw := 0.0
var hp := 100.0

var _seen := 0
var _since_beat := 0.0
var _since_save := 0.0
var _played := 0.0
var _saving := -1
var _saved_revision := -1


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS


func playing() -> bool:
	return hero != "" and session != ""


## Whether others may be in this world with us, so that its time cannot stop.
func shared() -> bool:
	return realm == null and carrier.is_valid() or open_door


func _process(dt: float) -> void:
	if game_time and realm:
		realm.set_now(realm.now() + int(dt * 1e6))
	if not playing():
		return
	_since_beat += dt
	_since_save += dt
	if not get_tree().paused:
		_played += dt
	if _since_beat >= HEARTBEAT:
		_since_beat = 0.0
		beat()
	if _saving >= 0 and WorkerThreadPool.is_task_completed(_saving):
		_finish_writing()
	if realm and _since_save >= AUTOSAVE:
		save()


## Tells the realm where we stand. Its rules measure reach from here, so an act at a distance from the last beat beats first.
func beat() -> void:
	if not place.is_finite():
		return # nowhere yet
	var secs := int(_played)
	_played -= secs
	var at := Zones.web(place)
	var r := await ask("heartbeat", {"zone": zone, "x": Zones.world_x(zone, at.x), "z": at.y, "yaw": wrapf(yaw - Zones.turn(), -PI, PI), "hp": hp, "play": secs})
	if r.has("hour"):
		hour = r.hour
		day = int(r.day)
		changed.emit(&"clock")


## Asks the realm. {"error": words the player reads} when it says no.
func ask(rule: String, args: Dictionary = {}) -> Dictionary:
	if realm == null and carrier.is_valid():
		var r: Dictionary = await carrier.call(rule, args)
		_heed(rule, r)
		return r
	return at_once(rule, args)


## The same without waiting, for who cannot: only where the realm is in this process, never for a guest.
func at_once(rule: String, args: Dictionary = {}) -> Dictionary:
	if realm == null:
		return {"error": "No journey is open"}
	var r := realm.ask(hero if hero else player, rule, args)
	sync()
	_heed(rule, r)
	return r


## Our own marks in this world come back with the answer and in no view.
func _heed(rule: String, r: Dictionary) -> void:
	if rule == "member_flag" and r.has("flags"):
		member_flags = r["flags"].duplicate()
		changed.emit(&"flags")
	if rule == "find" and r.has("codex"): # the rule wrote in the diary itself
		codex = r["codex"].duplicate(true)


## The same, telling the player when the realm says no.
func try_ask(rule: String, args: Dictionary = {}) -> Dictionary:
	var r := await ask(rule, args)
	if r.has("error"):
		say(str(r.error))
	return r


func say(text: String) -> void:
	said.emit(text)


## Shows what an answer paid: `drops`, `xp_gained`, `full` (things the bag had no room for).
func gained(r: Dictionary) -> void:
	paid.emit(r)
	if int(r.get("full", 0)) > 0:
		say("Your bag is full")


## Takes in what the realm changed since we last looked.
func sync() -> void:
	if realm and playing() and realm.revision != _seen:
		take(realm.member_view(hero, _seen))


## A view from `Realm.member_view`, whole or what changed.
func take(v: Dictionary) -> void:
	if v.is_empty():
		return
	_seen = v.revision
	if v.full:
		for table: Dictionary in [boss, nodes, dead_mobs, members, homesteads, ground]:
			table.clear()
	if v.has("character"):
		sheet = v.character
		bag = sheet["items"]
		changed.emit(&"sheet")
		changed.emit(&"bag")
	elif v.has("items"):
		bag = v.items
		sheet["items"] = bag
		changed.emit(&"bag")
	if v.has("clock"):
		hour = v.clock.hour
		day = int(v.clock.day)
		changed.emit(&"clock")
	for part: StringName in [&"world", &"homestead", &"seams", &"earth", &"trade"]:
		if v.has(part):
			set(part, v[part])
			changed.emit(part)
	for part: StringName in [&"boss", &"nodes", &"dead_mobs", &"members", &"homesteads", &"ground"]:
		if v.has(part):
			var mine: Dictionary = get(part)
			for id: String in v[part]:
				if v[part][id] == null and part != &"dead_mobs":
					mine.erase(id)
				else:
					mine[id] = v[part][id]
			changed.emit(part)


## Writes something in the diary.
func note(what: String, value: Variant) -> void:
	codex[what] = value
	codex["at"] = Time.get_unix_time_from_system() * 1000.0
	ask("codex_save", {"codex": codex})


## Something only we saw our hero do, that a Mark counts: parry, dodge, burn, arrow, gather, zone.
func deed(what: String) -> void:
	ask("mark_note", {"what": what})


# ------------------------------------------------------------------ what we hold

func count(def: String) -> int:
	var n := 0
	for item: Dictionary in bag:
		if item["def"] == def:
			n += int(item["count"])
	return n


## The item worn in a slot, or {}.
func worn(slot_: String) -> Dictionary:
	for item: Dictionary in bag:
		if item.get("equipped", false) and GameData.item(item["def"]).get("slot", "") == slot_:
			return item
	return {}


## The thing in the main hand as the item table has it; bare hands are an item too.
func weapon() -> Dictionary:
	var w := worn("main")
	return GameData.item(w["def"]) if w else GameData.item("wpn_fists")


## Seconds until a time the realm wrote down, by its own clock. 0 for none, or one gone by.
func until(stamp: Variant) -> float:
	return maxf(0.0, (Realm._us(stamp) - realm.now()) / 1e6) if realm and stamp is String else 0.0


func flag(id: String) -> bool:
	return bool(world.get("flags", {}).get(id, false)) or bool(sheet.get("flags", {}).get(id, false)) or bool(member_flags.get(id, false))


# ------------------------------------------------------------------ journeys

func path(n: int) -> String:
	return "%s/journey_%d.json" % [folder, n]


## What lies in a slot: "empty", "good", "mended" (only the copy before it can be read), "newer" (another version's: it is
## neither opened nor written over), "shut" (it does not open just now, which says nothing about what is in it) or "damaged".
func state_of(n: int) -> StringName:
	return _lying(n).state


## The same with what is in it: {state, data}.
func _lying(n: int) -> Dictionary:
	var there := false
	# with no journey under its own name the game was cut off between two renames: the newest is the one still called .tmp
	var cut := not FileAccess.file_exists(path(n))
	for p: String in [path(n) + ".tmp" if cut else path(n), path(n) + ".bak"]:
		var file := SaveGame._look(p, 20)
		if file.is == SaveGame.SHUT:
			return {"state": &"shut", "data": {}}
		there = there or file.is == SaveGame.DAMAGED and not p.ends_with(".tmp")
		if _is_newer(file.data):
			return {"state": &"newer", "data": {}}
		if file.is == SaveGame.GOOD:
			if p.ends_with(".tmp"):
				DirAccess.rename_absolute(p, path(n)) # what the last save had left to do
			return {"state": &"mended" if p.ends_with(".bak") else &"good", "data": file.data}
	return {"state": &"damaged" if there else &"empty", "data": {}}


static func _is_newer(d: Dictionary) -> bool:
	var v: Variant = d.get("version")
	return (v is float or v is int) and v > Realm.VERSION


## What the title screen shows for each slot: {} for an empty one.
func journeys() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for n in SLOTS:
		var d := _parse(path(n) if FileAccess.file_exists(path(n)) else path(n) + ".tmp")
		if d.is_empty():
			d = _parse(path(n) + ".bak")
		var card: Dictionary = {}
		if not d.is_empty():
			var levels := Realm.new()
			for id: String in d.get("characters", {}):
				var c: Dictionary = d.characters[id]
				if not c.get("deleted", false) and (card.is_empty() or c.get("updated_at", 0) > card.at):
					card = {"slot": n, "name": c.get("name", ""), "at": c.get("updated_at", 0), "level": levels.level_of(int(c.get("xp", 0))),
						"day": int(d.get("world", {}).get("day", 1)), "look": c.get("look", {}), "played": int(c.get("play_seconds", 0))}
			if card.is_empty():
				card = {"slot": n, "name": "", "at": 0, "level": 1, "day": 1, "look": {}, "played": 0}
		out.append(card)
	return out


## Begins a journey in an empty slot. "" or what is wrong with it. A new character has nothing but the clothes they stand in.
## `aid`, [[item, count]], is only for trying things out until GB-GODOT-13: early gear, by the rule that brings in old saves.
func begin(n: int, name_: String, look: Dictionary, aid: Array = []) -> String:
	if keeps and state_of(n) != &"empty":
		return "That place already holds a journey"
	slot = n
	told = ""
	realm = Realm.new()
	realm.bag_slots = bag_slots
	if overlay:
		realm.content = _rows()
	player = realm.ask("", "register")["id"]
	var made: Dictionary
	if aid.is_empty():
		made = realm.ask(player, "create_character", {"name": name_, "look": look})
	else:
		var items := aid.map(func(i: Array) -> Dictionary: return {"def": i[0], "count": i[1]})
		made = realm.ask(player, "import_character", {"payload": {"source": "slot0:aid", "name": name_, "look": look, "items": items, "flags": {}}})
	if made.has("error"):
		realm = null
		return made.error
	realm.ask(player, "create_world", {"name": name_ + "'s realm"})
	var wrong := _enter(made.id)
	if wrong == "":
		save(true)
	return wrong


## Goes on with the journey in a slot. "" or what is wrong with it; `told` is what the player should hear either way.
func open(n: int) -> String:
	told = ""
	var lies := _lying(n)
	match lies.state:
		&"good":
			return _take_up(n, Realm.from_data(lies.data, _rows()))
		&"mended":
			var copy := path(n) + ".bak"
			told = "This journey was mended from its last good copy.\nIt is from %s." % _when(copy)
			return _take_up(n, Realm.from_data(lies.data, _rows()))
		&"shut":
			told = SaveGame.STAYS_SHUT
			return told
		&"newer":
			told = "This journey belongs to a newer version of the game. It is left as it is, and what you do now is not saved."
			return told
	return "That journey could not be read"


## Goes on, in an empty slot, with a journey given as a realm's data: one from before (OldJourney), or one that travelled.
func adopt(n: int, data: Dictionary) -> String:
	if keeps and state_of(n) != &"empty":
		return "That place already holds a journey"
	told = ""
	var wrong := _take_up(n, Realm.from_data(data, _rows()))
	if wrong == "":
		save(true)
	return wrong


func _rows() -> Realm.Content:
	return Realm.Content.laid_over(overlay) if overlay else null


func _take_up(n: int, from: Realm) -> String:
	slot = n
	realm = from
	realm.bag_slots = bag_slots
	for note in realm.load_notes:
		push_warning("journey %d: %s" % [n, note])
	var newest: Dictionary = {}
	for c: Dictionary in realm.characters.values():
		if not c["deleted"] and c["player"] == realm.world.get("owner", c["player"]) and (newest.is_empty() or c["updated_at"] > newest["updated_at"]):
			newest = c
	if newest.is_empty():
		realm = null
		return "That journey has no character left"
	player = newest["player"]
	return _enter(newest["id"])


## What the save held under a keeper's name when it was opened, or null.
func kept(name_: String) -> Variant:
	return realm._unknown.get(name_) if realm else null


## Something a keeper holds has changed: the next save must be written even if the realm's own tables stand as they did.
func stir() -> void:
	_saved_revision = -1


func _enter(id: String) -> String:
	hero = id
	realm.host = id
	var r := realm.ask(hero, "enter")
	if r.has("error"):
		leave()
		return r.error
	admit(r)
	sync()
	entered.emit()
	return ""


## What `enter` answered, ours or a host's.
func admit(r: Dictionary) -> void:
	session = r.session
	_seen = 0
	sheet = r.character
	bag = sheet["items"]
	world = r.world
	hp = sheet["hp"]
	codex = (await ask("codex")).duplicate(true)
	var m: Dictionary = r.member
	zone = m["zone"] if Zones.def(m["zone"]) else "over"
	yaw = wrapf(float(m["yaw"]) + Zones.turn(), -PI, PI)
	member_flags = m["flags"]
	if m["x"] == null:
		place = Vector3.INF # nowhere yet: the land's own beginning
	else:
		place = Zones.here(Vector2(float(m["x"]) - float(Zones.def(zone).ox), m["z"]))


## Puts the journey away: saved, and out of memory.
func leave() -> void:
	if realm and playing():
		realm.ask(hero, "leave")
		save(true)
	_finish_writing()
	realm = null
	carrier = Callable()
	hero = ""
	session = ""
	player = ""
	sheet = {}
	bag = []
	left.emit()


## Writes the journey. The text is made and written on another thread; `now` waits for it (leaving, or the console
## putting the game aside, when there may be no later).
func save(now := false) -> void:
	_since_save = 0.0
	if realm == null or not playing() or not keeps:
		return
	if _saving >= 0 and not now and not WorkerThreadPool.is_task_completed(_saving):
		return
	_finish_writing()
	if realm.revision == _saved_revision and not now:
		return
	_saved_revision = realm.revision
	var data := realm.to_data()
	for id in keepers:
		data[id] = keepers[id].call()
	var to := path(slot)
	_saving = WorkerThreadPool.add_task(func() -> void: written = _write(to, data), false, "save the journey")
	if now:
		_finish_writing()


func _finish_writing() -> void:
	if _saving >= 0:
		WorkerThreadPool.wait_for_task_completion(_saving)
		_saving = -1
		if written != OK:
			_saved_revision = -1 # it is still to be written
		wrote.emit(written)


## Beside the old file, and then in its place. Three things are never lost to this: a newer version's save, the last copy that
## can be read, and a file that cannot be read at all.
static func _write(to: String, data: Dictionary) -> Error:
	var err := DirAccess.make_dir_recursive_absolute(to.get_base_dir())
	if err != OK:
		push_error("There is no folder for the journeys: %s" % error_string(err))
		return err
	var main := SaveGame._look(to)
	var copy := SaveGame._look(to + ".bak") if main.is != SaveGame.GOOD else {"is": SaveGame.NONE, "data": {}}
	if SaveGame.SHUT in [main.is, copy.is]:
		return ERR_FILE_CANT_OPEN # not known to be damaged or old, so not touched: the next save tries again
	var held: Dictionary = main.data
	if _is_newer(held if held else copy.data):
		return ERR_FILE_UNRECOGNIZED
	var f := FileAccess.open(to + ".tmp", FileAccess.WRITE)
	if f == null:
		push_error("The journey could not be written: %s" % error_string(FileAccess.get_open_error()))
		return FileAccess.get_open_error()
	f.store_string(JSON.stringify(data, "", false, true))
	f.close()
	if _parse(to + ".tmp").is_empty():
		push_error("The journey was not written whole; the last one is kept")
		return ERR_FILE_CORRUPT
	# only a sound save may become the backup
	if not held.is_empty():
		err = DirAccess.rename_absolute(to, to + ".bak")
	elif FileAccess.file_exists(to):
		err = _put_by(to)
	return err if err != OK else DirAccess.rename_absolute(to + ".tmp", to)


static func _parse(p: String) -> Dictionary:
	return SaveGame._look(p).data


static func _when(p: String) -> String:
	var zone_: int = Time.get_time_zone_from_system().bias * 60
	return Time.get_datetime_string_from_unix_time(FileAccess.get_modified_time(p) + zone_, true).left(16)


## A journey is never destroyed from the menu: it is put aside, with the copy before it, under a name nothing writes to again.
func set_aside(n: int) -> Error:
	_finish_writing()
	var err := OK
	for tail: String in [".bak", ".tmp", ""]: # all of it: a copy left here would come back after a crash
		if FileAccess.file_exists(path(n) + tail):
			var wrong := _put_by(path(n) + tail)
			err = wrong if err == OK else err
	return err


## journey_0.json -> set_aside_0_1766712345678.json, and never over something that is there.
static func _put_by(p: String) -> Error:
	var tail := ".bak" if p.ends_with(".bak") else ""
	var n := p.get_file().trim_suffix(tail).trim_suffix(".tmp").get_basename().trim_prefix("journey_")
	var now := int(Time.get_unix_time_from_system() * 1000)
	var to := p.get_base_dir().path_join("set_aside_%s_%d.json%s")
	while FileAccess.file_exists(to % [n, now, tail]):
		now += 1
	return DirAccess.rename_absolute(p, to % [n, now, tail])


func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_EXIT_TREE] and playing():
		save(true)
