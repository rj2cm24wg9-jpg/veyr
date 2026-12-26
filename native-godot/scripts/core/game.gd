extends Node
## Autoload. The journey being played: the realm that decides everything, which character is ours, and what we have been
## told so far. Nodes ask with `await Game.ask(rule, args)` and draw `sheet`, `bag`, `world` and the rest.
##
## Alone, and for the host of a co-op game, the realm is in this process. A guest has none: `Net` carries the question to
## the host, and the host's answer and every change come back the same way. So always `await` an ask.

## Parts of what we know that changed: sheet, bag, world, boss, clock, nodes, dead_mobs, members, homestead, seams, earth, ground, trade.
signal changed(part: StringName)
signal entered
## About to put the journey away: the last moment to ask its realm anything.
signal leaving
signal left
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
	if not playing():
		return
	_since_beat += dt
	_since_save += dt
	if not get_tree().paused:
		_played += dt
	if _since_beat >= HEARTBEAT:
		_since_beat = 0.0
		beat()
	if realm and _since_save >= AUTOSAVE:
		save()


## Tells the realm where we stand. Its rules measure reach from here, so an act at a distance from the last beat beats first.
func beat() -> void:
	var secs := int(_played)
	_played -= secs
	var r := await ask("heartbeat", {"zone": zone, "x": Zones.world_x(zone, place.x), "z": place.z, "yaw": yaw, "hp": hp, "play": secs})
	if r.has("hour"):
		hour = r.hour
		day = int(r.day)
		changed.emit(&"clock")


## Asks the realm. {"error": words the player reads} when it says no.
func ask(rule: String, args: Dictionary = {}) -> Dictionary:
	var r: Dictionary
	if realm:
		r = realm.ask(hero if hero else player, rule, args)
		sync()
	elif carrier.is_valid():
		r = await carrier.call(rule, args)
	else:
		return {"error": "No journey is open"}
	if rule == "member_flag" and r.has("flags"):
		member_flags = r["flags"].duplicate()
		changed.emit(&"flags")
	return r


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


func flag(id: String) -> bool:
	return bool(world.get("flags", {}).get(id, false)) or bool(sheet.get("flags", {}).get(id, false)) or bool(member_flags.get(id, false))


# ------------------------------------------------------------------ journeys

func path(n: int) -> String:
	return "%s/journey_%d.json" % [folder, n]


## What the title screen shows for each slot: {} for an empty one.
func journeys() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for n in SLOTS:
		var d := _parse(path(n))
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


## Begins a journey in an empty slot. "" or what is wrong with it.
func begin(n: int, name_: String, look: Dictionary) -> String:
	if FileAccess.file_exists(path(n)):
		return "That place already holds a journey"
	slot = n
	realm = Realm.new()
	player = realm.ask("", "register")["id"]
	var made := realm.ask(player, "create_character", {"name": name_, "look": look})
	if made.has("error"):
		realm = null
		return made.error
	realm.ask(player, "create_world", {"name": name_ + "'s realm"})
	var wrong := _enter(made.id)
	if wrong == "":
		save(true)
	return wrong


func open(n: int) -> String:
	var read := peek(n)
	if read.has("error"):
		return read["error"]
	slot = n
	realm = read["realm"]
	player = read["player"]
	return _enter(read["hero"])


## Reads a journey without opening it: {realm, player, hero}, or {error}.
func peek(n: int) -> Dictionary:
	var text := FileAccess.get_file_as_string(path(n))
	if _parse(path(n)).is_empty():
		text = FileAccess.get_file_as_string(path(n) + ".bak")
	if text == "":
		return {"error": "That journey could not be read"}
	var read := Realm.from_text(text)
	for note_ in read.load_notes:
		push_warning("journey %d: %s" % [n, note_])
	var newest: Dictionary = {}
	for c: Dictionary in read.characters.values():
		if not c["deleted"] and c["player"] == read.world.get("owner", c["player"]) and (newest.is_empty() or c["updated_at"] > newest["updated_at"]):
			newest = c
	if newest.is_empty():
		return {"error": "That journey has no character left"}
	return {"realm": read, "player": newest["player"], "hero": newest["id"]}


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
	yaw = m["yaw"]
	member_flags = m["flags"]
	if m["x"] == null:
		place = Vector3.INF # nowhere yet: the land's own beginning
	else:
		place = Vector3(float(m["x"]) - float(Zones.def(zone).ox), 0.0, m["z"])


## Puts the journey away: saved, and out of memory.
func leave() -> void:
	leaving.emit()
	if realm and playing():
		realm.ask(hero, "leave")
		save(true)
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
	if realm == null or not playing():
		return
	if _saving >= 0:
		if not now and not WorkerThreadPool.is_task_completed(_saving):
			return
		WorkerThreadPool.wait_for_task_completion(_saving)
		_saving = -1
	if realm.revision == _saved_revision and not now:
		return
	_saved_revision = realm.revision
	_keep(realm, path(slot), now)


## Writes a realm that is not the open one: our own journey, while its hero is away in a friend's world.
func store(other: Realm, n: int) -> void:
	if _saving >= 0:
		WorkerThreadPool.wait_for_task_completion(_saving)
	_keep(other, path(n), false)


func _keep(what: Realm, to: String, now: bool) -> void:
	var data := what.to_data()
	_saving = WorkerThreadPool.add_task(func() -> void: _write(to, data), false, "save the journey")
	if now:
		WorkerThreadPool.wait_for_task_completion(_saving)
		_saving = -1


static func _write(to: String, data: Dictionary) -> void:
	DirAccess.make_dir_recursive_absolute(to.get_base_dir())
	var f := FileAccess.open(to + ".tmp", FileAccess.WRITE)
	if f == null:
		push_error("The journey could not be written: %s" % error_string(FileAccess.get_open_error()))
		return
	f.store_string(JSON.stringify(data, "", false, true))
	f.close()
	if _parse(to + ".tmp").is_empty():
		push_error("The journey was not written whole; the last one is kept")
		return
	# only a sound save may become the backup
	if not _parse(to).is_empty():
		DirAccess.rename_absolute(to, to + ".bak")
	DirAccess.rename_absolute(to + ".tmp", to)


static func _parse(p: String) -> Dictionary:
	if not FileAccess.file_exists(p):
		return {}
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(p)) != OK:
		return {}
	return json.data if json.data is Dictionary else {}


## A journey is never destroyed from the menu: it is put aside under a name nothing writes to again.
func set_aside(n: int) -> void:
	for tail: String in ["", ".bak"]:
		if FileAccess.file_exists(path(n) + tail):
			DirAccess.rename_absolute(path(n) + tail, "%s/set_aside_%d_%d.json%s" % [folder, n, int(Time.get_unix_time_from_system()), tail])


func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_EXIT_TREE] and playing():
		save(true)
