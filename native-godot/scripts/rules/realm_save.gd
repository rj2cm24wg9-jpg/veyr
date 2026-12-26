extends "realm_home.gd"
## Keeping a realm, and telling members what changed. A save is plain JSON: every field this version knows is checked
## as it is read and mended where it is wrong, every field it does not know is carried and written back, and what
## cannot be read at all is set aside in the save rather than thrown away.

const FORMAT := "veyrmarch-realm"
const VERSION := 1

## What a saved row must look like. A plain value is the type and what stands in for a wrong one; [value] may be null;
## {"*": shape} is a table; "!" lists the columns without which a row is worth nothing.
const SAVED_CHARACTER: Dictionary = {
	"player": "", "name": "Walker", "look": {}, "hp": 100.0, "max_hp": 100, "mana_max": 0, "flags": {}, "kills": 0, "deaths": 0,
	"play_seconds": 0, "seq": 1, "last_world": [""], "deleted": false, "created_at": 0, "updated_at": 0, "last_hp_at": 0,
	"hp_heal_overflow": 0.0, "xp": 0, "kill_counts": {"*": 0}, "quests": {"*": {"s": 0, "b": 0, "done": false}}, "crafts": 0,
	"craft_counts": {"*": 0}, "talents": {"*": 0}, "marks": {}, "prog_synced": false, "mark_note_at": [0], "owed": {"*": 0},
}
const SAVED_ITEM: Dictionary = {"!": ["def", "count"], "uid": "", "def": "", "count": 1, "equipped": false, "mod": [""]}
const SAVED_MEMBER: Dictionary = {
	"player_id": "", "x": [0.0], "z": [0.0], "yaw": 0.0, "dungeon": false, "zone": "over", "flags": {}, "joined_at": 0, "last_seen": 0,
	"pos_at": 0, "left_at": [0], "session": [""], "run_zone": [""], "run_cid": [""], "run_until": [0], "downed_at": [0], "down_x": [0.0],
	"down_z": [0.0], "down_zone": [""], "down_arena": [""], "down_bleed": [0.0], "down_revived_at": [0], "down_revive": [{}],
	"engage_at": [0], "engage_n": 0,
}
const SAVED_WORLD: Dictionary = {
	"id": "", "code": "", "name": "A Realm", "owner": "", "seed": 0, "max_players": 4, "flags": {}, "hour": 7.3, "day": 1,
	"boss": {"*": {"!": ["hp", "max"], "hp": 0, "max": 1, "dead": false, "fight": 1}},
	"nodes": {"*": {"!": ["left", "regrow_at"], "left": 0, "regrow_at": ""}}, "dead_mobs": {"*": [""]}, "mob_gen": {"*": 0},
	"boss_elig": "legacy", "clock_at": 0, "created_at": 0, "deleted": false,
}
const SAVED_TABLES: Dictionary = {
	"players": {"*": {"imports": 0, "last_seen": 0}},
	"boss_hits": {"*": {"!": ["fight", "by"], "fight": 0, "by": {"*": {
		"!": ["dmg", "first_at", "last_at"], "dmg": 0, "first_at": 0, "last_at": 0, "fire_at": [0]}}}},
	"presence": {"*": {"!": ["fight", "by"], "fight": 0, "by": {"*": {"!": ["secs", "last_at"], "secs": 0.0, "last_at": 0}}}},
	"encounters": {"*": {"*": {"!": ["joined_at", "last_at"], "joined_at": 0, "last_at": 0, "counted_fight": [0]}}},
	"revive_use": {"*": {"!": ["fight", "by"], "fight": 0, "by": {"*": 0}}},
	"grants": {"*": {"*": 0}},
	"engagements": {"*": {"!": ["gen", "by"], "gen": 0, "by": {"*": {"!": ["first_at", "last_at"], "first_at": 0, "last_at": 0}}}},
	"kills": {"*": {
		"!": ["gen", "kind", "zone", "x", "z", "killed_at", "n"], "gen": 0, "kind": "", "zone": "", "x": 0.0, "z": 0.0, "killed_at": 0,
		"killer": "", "n": 1}},
	"rewards": {"*": {"!": ["gen", "by"], "gen": 0, "by": {"*": {}}}},
	"exchanges": {"*": {
		"!": ["a", "b", "offer_a", "offer_b"], "id": "", "a": "", "b": "", "offer_a": [], "offer_b": [], "version": 1, "ok_a": false,
		"ok_b": false, "state": "expired", "why": [""], "created_at": 0, "updated_at": 0, "expires_at": 0}},
	"ground": {"*": {
		"!": ["zone", "x", "z", "def", "count"], "id": "", "zone": "", "x": 0.0, "z": 0.0, "def": "", "count": 1, "mod": [""],
		"dropper": "", "dropped_at": 0, "expires_at": 0, "claimed_by": [""], "claimed_at": [0], "terrain": false}},
	"seams": {"*": {"*": {"!": ["left"], "left": 0, "regrow_at": [0]}}},
	"strikes": {"*": {"*": ""}},
	"soil": {"*": 0},
	"codexes": {"*": {}},
}
const SAVED_RESCUE: Dictionary = {
	"!": ["rescuer", "target", "down_at", "started_at"], "id": "", "rescuer": "", "target": "", "down_at": 0, "arena": [""], "need_s": 3.0,
	"started_at": 0, "finished_at": [0], "cancelled_at": [0],
}
const KNOWN: Array[String] = [
	"format", "version", "saved_at", "revision", "solo", "trading", "dice", "ids", "world", "characters", "members", "rescues",
	"homesteads", "earth", "damaged",
]

## What was wrong with the save this realm was read from, in plain words: empty for a sound one.
var load_notes: PackedStringArray = []

## Whatever could not be read, as it was: [{what, data}]. Written back with every save.
var _damaged: Array = []
var _version := VERSION
## Views asked for from before this count get everything: the counters do not outlive a load.
var _loaded_at := 0


# ------------------------------------------------------------------ writing

## The whole realm as plain JSON data. (Write it with `to_text`, which keeps every digit.)
func to_data() -> Dictionary:
	var out := _unknown.duplicate(true)
	out["format"] = FORMAT
	out["version"] = _version
	out["saved_at"] = now()
	out["revision"] = revision
	out["solo"] = solo
	out["trading"] = trading
	# 64 bits do not fit a JSON number
	out["dice"] = str(_dice)
	out["ids"] = str(_ids)
	out["world"] = world.duplicate(true)
	var sheets: Dictionary = {}
	for id: String in characters:
		sheets[id] = _character_data(id)
	out["characters"] = sheets
	out["members"] = members.duplicate(true)
	out["rescues"] = rescues["list"].duplicate(true)
	out["homesteads"] = homesteads.duplicate(true)
	out["earth"] = {
		"revision": earth.get("revision", 0), "removed": earth.get("removed", {}).values().duplicate(true),
		"stoneCells": earth.get("stone", {}).keys(),
	}
	for name: String in SAVED_TABLES:
		out[name] = (get(name) as Dictionary).duplicate(true)
	if not _damaged.is_empty():
		out["damaged"] = _damaged.duplicate(true)
	return out


func to_text() -> String:
	return JSON.stringify(to_data(), "", false, true)


func _character_data(id: String) -> Dictionary:
	var c: Dictionary = (characters[id] as Dictionary).duplicate(true)
	c["items"] = _items_json(id)
	return c


# ------------------------------------------------------------------ reading

func _note(text: String) -> void:
	load_notes.append(text)


func _set_aside(what: String, data: Variant) -> void:
	_note(what)
	_damaged.append({"what": what, "data": data})


## A value made to fit a shape: [fits, value]. A row keeps the columns this version does not know.
func _shaped(v: Variant, shape: Variant, what: String) -> Array:
	if shape is Array and shape.size() == 1:
		return [true, null] if v == null else _shaped(v, shape[0], what)
	if shape is Dictionary:
		if not v is Dictionary:
			return [false, {}]
		var out: Dictionary = {}
		if shape.has("*"):
			for key: Variant in v:
				var each := _shaped(v[key], shape["*"], what)
				if each[0]:
					out[key] = each[1]
				else:
					_note("%s: %s could not be read" % [what, key])
			return [true, out]
		out = v.duplicate()
		var needed: Array = shape.get("!", [])
		for column: String in shape:
			if column == "!":
				continue
			var each := _shaped(v.get(column), shape[column], what)
			if not each[0] and column in needed:
				return [false, {}]
			if not each[0] and v.has(column):
				_note("%s: %s was wrong, and is set back" % [what, column])
			out[column] = each[1]
		return [true, out]
	if shape is Array:
		return [true, v] if v is Array else [false, []]
	if shape is int:
		return [true, int(v)] if v is int or (v is float and is_finite(v) and absf(v) < 9e15) else [false, shape]
	if shape is float:
		return [true, float(v)] if v is int or (v is float and is_finite(v)) else [false, shape]
	return [true, v] if typeof(v) == typeof(shape) else [false, shape]


func _read_table(name: String, v: Variant) -> Dictionary:
	if v == null:
		return {}
	var read := _shaped(v, SAVED_TABLES[name], name)
	if not read[0]:
		_set_aside(name + " could not be read", v)
	return read[1]


## Fills this new realm from saved data. Nothing in it can stop the reading: at worst a part starts afresh, and
## `load_notes` says which.
func _read(saved: Variant) -> void:
	if not saved is Dictionary:
		_set_aside("the save could not be read", saved)
		return
	var d: Dictionary = Content.whole(saved)
	if d.get("format") != FORMAT:
		_note("the save does not say it is a Veyrmarch realm")
	_version = maxi(VERSION, _whole(d, "version", VERSION))
	if _version > VERSION:
		_note("the save is from a newer version of the game")
	for key: Variant in d:
		if not key in KNOWN and not SAVED_TABLES.has(key):
			_unknown[key] = d[key]
	if d.get("damaged") is Array:
		_damaged = d["damaged"]
	solo = d["solo"] if d.get("solo") is bool else solo
	trading = d["trading"] if d.get("trading") is bool else trading
	revision = maxi(0, _whole(d, "revision", 0)) + 1
	_loaded_at = revision
	_dice = str(d["dice"]).to_int() if d.get("dice") is String else _dice
	_ids = str(d["ids"]).to_int() if d.get("ids") is String else _ids
	# a machine whose clock was set back must not make the realm's time run backwards
	_time_base = maxi(_time_base, _whole(d, "saved_at", 0) - Time.get_ticks_usec())
	for name: String in SAVED_TABLES:
		set(name, _read_table(name, d.get(name)))
	_read_characters(d.get("characters"))
	_read_world(d.get("world"))
	_read_members(d.get("members"))
	_read_land(d)
	_cross_check(d)


func _read_characters(v: Variant) -> void:
	if not v is Dictionary:
		if v != null:
			_set_aside("the characters could not be read", v)
		return
	for id: String in v:
		_read_character(id, v[id])


func _read_character(id: String, v: Variant) -> bool:
	var read := _shaped(v, SAVED_CHARACTER, "character " + id)
	if not read[0]:
		_set_aside("character %s could not be read" % id, v)
		return false
	var c: Dictionary = read[1]
	c["id"] = id
	c["max_hp"] = maxi(1, c["max_hp"])
	c["hp"] = clampf(c["hp"], 0.0, c["max_hp"])
	c["xp"] = maxi(0, c["xp"])
	for def: String in c["owed"].keys():
		if c["owed"][def] < 1:
			c["owed"].erase(def)
	for quest: String in c["quests"]:
		c["quests"][quest]["s"] = maxi(0, c["quests"][quest]["s"])
	var marks: Dictionary = c["marks"]
	for list: String in ["z", "bosses"]:
		if marks.has(list):
			marks[list] = (marks[list] as Array).filter(func(e: Variant) -> bool: return e is String) if marks[list] is Array else []
	if marks.has("k"):
		marks["k"] = _shaped(marks["k"], {"*": 0}, "character " + id)[1]
	if not players.has(c["player"]):
		players[c["player"]] = {"id": c["player"], "imports": 0, "last_seen": 0}
	characters[id] = c
	_read_bag(c, c.get("items"))
	c.erase("items")
	return true


## An item this version has never heard of is kept with the character, out of the bag, until one that has reads it.
func _read_bag(c: Dictionary, v: Variant) -> void:
	var id: String = c["id"]
	var list: Array = v if v is Array else []
	if v != null and not v is Array:
		_set_aside("the bag of character %s could not be read" % id, v)
	list = list + (c["kept_items"] if c.get("kept_items") is Array else [])
	var kept: Array = []
	var good: Array = []
	var seq := maxi(0, c["seq"])
	for e: Variant in list:
		var read := _shaped(e, SAVED_ITEM, "an item of character " + id)
		var item: Dictionary = read[1]
		if not read[0] or item["count"] < 1 or not content.items.has(item["def"]) or (item["mod"] != null and not content.mods.has(item["mod"])):
			kept.append(e)
			continue
		var at := str(item["uid"]).substr(1).to_int() if str(item["uid"]).begins_with("i") else 0
		seq = maxi(seq, at)
		good.append([at, item])
	good.sort_custom(func(p: Array, q: Array) -> bool: return p[0] < q[0])
	var bag: Dictionary = {}
	for e: Array in good:
		var item: Dictionary = e[1]
		if e[0] <= 0 or bag.has(item["uid"]):
			seq += 1
			item["uid"] = "i" + str(seq)
		bag[item["uid"]] = item
	c["seq"] = seq
	bags[id] = bag
	c.erase("kept_items")
	if not kept.is_empty():
		c["kept_items"] = kept
		_note("character %s holds %d items this version does not know: they are kept" % [id, kept.size()])


func _read_world(v: Variant) -> void:
	if v == null or (v is Dictionary and v.is_empty()):
		return
	var read := _shaped(v, SAVED_WORLD, "the world")
	if not read[0]:
		_set_aside("the world could not be read", v)
		return
	world = read[1]
	for id: String in content.bosses:
		if not world["boss"].has(id):
			world["boss"][id] = _fresh_boss(content.bosses[id])
	for b: Dictionary in world["boss"].values():
		b["max"] = maxi(1, b["max"])
		for number: String in ["n_locked", "dmg", "lock_at", "parry_at", "stagger_at"]:
			if b.has(number) and not _is_number(b, number):
				b.erase(number)
		if b.has("roster") and not b["roster"] is Array:
			b.erase("roster")
		if b.get("low_since") != null and not _is_number(b, "low_since"):
			b["low_since"] = null


func _read_members(v: Variant) -> void:
	if not v is Dictionary:
		if v != null:
			_set_aside("the members could not be read", v)
		return
	for id: String in v:
		var read := _shaped(v[id], SAVED_MEMBER, "member " + id)
		if not read[0] or not characters.has(id):
			_set_aside("member %s could not be read" % id, v[id])
			continue
		var m: Dictionary = read[1]
		m["character_id"] = id
		m["player_id"] = characters[id]["player"]
		if m["x"] == null or m["z"] == null or not content.zones.has(m["zone"]):
			m["x"] = null
			m["z"] = null
			m["zone"] = m["zone"] if content.zones.has(m["zone"]) else "over"
		if m["downed_at"] != null and (m["down_x"] == null or m["down_z"] == null or m["down_zone"] == null or m["down_bleed"] == null):
			m["downed_at"] = null
		members[id] = m


func _read_land(d: Dictionary) -> void:
	if d.get("homesteads") is Dictionary:
		for id: String in d["homesteads"]:
			homesteads[id] = read_plot(d["homesteads"][id])
	elif d.get("homesteads") != null:
		_set_aside("the homesteads could not be read", d["homesteads"])
	var dug: Dictionary = d["earth"] if d.get("earth") is Dictionary else {}
	var removed: Dictionary = {}
	if dug.get("removed") is Array:
		for b: Variant in dug["removed"]:
			if _is_cell(b, 3) and _in_patch(b) and removed.size() < content.solo["earth"]["edits"]:
				removed[_cell_key(b)] = b
	var stone: Dictionary = {}
	if dug.get("stoneCells") is Array:
		for key: Variant in dug["stoneCells"]:
			if key is String:
				stone[key] = true
	if dug.get("revision", 0) != 0 or not removed.is_empty():
		earth = {"revision": maxi(0, _whole(dug, "revision", 0)), "removed": removed, "stone": stone}


## A homestead as saved, by this game or the web's, with every piece checked. Pieces from before homesteads could
## stand anywhere (no x and z) are moved from the old plot's own grid to the world's, and their chests with them.
func read_plot(v: Variant) -> Dictionary:
	var plot := _empty_plot()
	if not v is Dictionary:
		return plot
	var chests: Dictionary = v["chests"] if v.get("chests") is Dictionary else {}
	var pieces: Array = plot["pieces"]
	var taken: Dictionary = {}
	for saved: Variant in (v["pieces"] if v.get("pieces") is Array else []):
		if pieces.size() >= content.solo["build_limit"]:
			break
		var p: Dictionary = {}
		var old_key := ""
		if saved is Dictionary and _is_number(saved, "x") and _is_number(saved, "z"):
			p = _read_piece(saved)
		elif saved is Dictionary and saved.get("kind") is String and content.pieces.has(saved["kind"]) \
				and _is_whole(saved.get("i")) and _is_whole(saved.get("j")) and _is_whole(saved.get("turn")) and saved["turn"] >= 0 and saved["turn"] <= 3:
			old_key = piece_key(saved)
			var edge := _is_edge(saved["kind"])
			var origin: Dictionary = content.solo["plot"]
			p = _read_piece(snap_piece(
				saved["kind"], origin["x"] + (saved["i"] + (0.0 if edge and saved["turn"] % 2 else 0.5)) * 2.0,
				origin["z"] + (saved["j"] + (0.0 if edge and saved["turn"] % 2 == 0 else 0.5)) * 2.0, saved["turn"]))
		if p.is_empty() or taken.has(piece_key(p)):
			continue
		var key := piece_key(p)
		taken[key] = true
		if saved.get("tier") is int and saved["tier"] > 0:
			p["tier"] = saved["tier"]
		pieces.append(p)
		if p["kind"] == "bed" and v.get("bed") is String and v["bed"] in [key, old_key]:
			plot["bed"] = key
		var stock: Variant = chests.get(key, chests.get(old_key))
		if content.pieces[p["kind"]]["storage"] > 0 and stock is Array:
			var kept: Array = []
			for s: Variant in stock:
				if s is Dictionary and s.get("id") is String and s.get("n") is int and s["n"] > 0:
					kept.append(s)
			plot["chests"][key] = kept
	return plot


## Drops what points at characters, foes or things that are not there, and starts each craft count from the codex
## where the codex is ahead, as the web game does when it opens a single player save.
func _cross_check(d: Dictionary) -> void:
	for id: String in players:
		players[id]["id"] = id
	for table: Dictionary in [grants, seams, strikes, soil, homesteads, codexes]:
		for id: String in table.keys():
			if not characters.has(id):
				table.erase(id)
	for table: Dictionary in [boss_hits, presence, engagements, rewards]:
		for page: Dictionary in table.values():
			_only_known(page["by"])
	for page: Dictionary in encounters.values():
		_only_known(page)
	for mob: String in engagements.keys():
		if not content.spawns.has(mob):
			engagements.erase(mob)
	for id: String in ground.keys():
		ground[id]["id"] = id
		if not content.items.has(ground[id]["def"]) or not content.zones.has(ground[id]["zone"]):
			ground.erase(id)
	for id: String in exchanges.keys():
		exchanges[id]["id"] = id
		if not characters.has(exchanges[id]["a"]) or not characters.has(exchanges[id]["b"]):
			exchanges.erase(id)
	var list: Array = []
	for r: Variant in (d["rescues"] if d.get("rescues") is Array else []):
		var read := _shaped(r, SAVED_RESCUE, "a rescue")
		if read[0]:
			list.append(read[1])
	rescues = {"list": list}
	if solo:
		for id: String in codexes:
			var crafts: Variant = codexes[id].get("crafts")
			if (crafts is int or crafts is float) and crafts > characters[id]["crafts"]:
				characters[id]["crafts"] = mini(int(crafts), COUNT_CAP)


func _only_known(by: Dictionary) -> void:
	for id: String in by.keys():
		if not characters.has(id):
			by.erase(id)


# ------------------------------------------------------------------ a character that travels

## A character with everything that is its own, to take to a friend's realm or home again. The great foes it has beaten
## here go with it as Marks, since the record of them belongs to the world.
func export_character(id: String) -> Dictionary:
	if not characters.has(id):
		return {}
	var c := _character_data(id)
	var beaten: Array = c["marks"]["bosses"] if c["marks"].get("bosses") is Array else []
	for boss: String in grants.get(id, {}):
		if not boss in beaten:
			beaten.append(boss)
	if not beaten.is_empty():
		c["marks"]["bosses"] = beaten
	if not world.is_empty() and c["last_world"] == world["id"]:
		c["place"] = world["name"]
	return {
		"format": FORMAT + "-character", "version": _version, "id": id, "character": c,
		"homestead": _plot(id).duplicate(true), "codex": codexes.get(id, {}).duplicate(true),
	}


## Takes in a character from another realm for a player, who need not be known here. One already here is replaced only
## by a later state of itself. Returns its id, or "" if the data is not a character.
func adopt_character(data: Variant, player: String) -> String:
	var d: Dictionary = Content.whole(data) if data is Dictionary else {}
	var id := _text(d, "id")
	if id == "" or player == "" or not d.get("character") is Dictionary:
		return ""
	if characters.has(id):
		if characters[id]["player"] != player:
			return ""
		if _whole(d["character"], "updated_at", 0) <= characters[id]["updated_at"]:
			return id
	d["character"]["player"] = player
	if not _read_character(id, d["character"]):
		return ""
	if d.get("homestead") is Dictionary:
		homesteads[id] = read_plot(d["homestead"])
	if d.get("codex") is Dictionary and not d["codex"].is_empty():
		codexes[id] = d["codex"]
	_begin()
	for part: StringName in [&"character", &"items", &"homestead"]:
		_touch(part, id)
	_settle()
	return id


# ------------------------------------------------------------------ what a member may see

## The count a part last changed at; for one entry of it with an id (a character's items, one boss, one node).
func changed_at(part: StringName, id: String = "") -> int:
	return _changed_at.get(part, {}).get(id, _loaded_at)


func _entries(part: StringName, table: Dictionary, since: int) -> Array:
	if since < 0:
		return table.keys()
	var out: Array = []
	var times: Dictionary = _changed_at.get(part, {})
	for id: String in times:
		if times[id] > since:
			out.append(id)
	return out


## Everything a member may see, or with `since` (the `revision` of the last view it was given) only what has changed
## after it. An entry that is gone reads null. A `since` this realm cannot answer gets everything, marked `full`.
func member_view(member: String, since: int = 0) -> Dictionary:
	if not characters.has(member):
		return {}
	_now = now()
	_now_text = ""
	_me = characters[member]
	_player = _me["player"]
	var full := since <= 0 or since < _loaded_at or since > revision
	var from := -1 if full else since
	var out: Dictionary = {"revision": revision, "full": full}
	if full or changed_at(&"character", member) > from:
		out["character"] = char_json(member)
	elif changed_at(&"items", member) > from:
		out["items"] = _items_json(member)
	if full or changed_at(&"homestead", member) > from:
		out["homestead"] = _plot(member)
	if full or changed_at(&"seams", member) > from:
		var worked: Dictionary = {}
		for seam: String in seams.get(member, {}):
			worked[seam] = _seam_json(seam, seams[member][seam]["left"], seams[member][seam]["regrow_at"])
		out["seams"] = worked
	if full or changed_at(&"earth") > from or changed_at(&"soil", member) > from:
		out["earth"] = _rule_earth({})
	if world.is_empty():
		return out
	if full or changed_at(&"world") > from:
		out["world"] = {
			"id": world["id"], "code": world["code"], "name": world["name"], "flags": world["flags"], "deleted": world["deleted"],
			"max": world["max_players"], "boss_elig": world["boss_elig"],
		}
	if full or changed_at(&"clock") > from:
		out["clock"] = {"hour": world["hour"], "day": world["day"], "now": _text_now()}
	_view_table(out, "boss", world["boss"], _entries(&"boss", world["boss"], from))
	_view_table(out, "nodes", world["nodes"], _entries(&"node", world["nodes"], from))
	_view_table(out, "dead_mobs", world["dead_mobs"], _entries(&"dead", world["dead_mobs"], from))
	_view_people(out, from)
	var lying: Dictionary = {}
	for id: String in _entries(&"ground", ground, from):
		var there: bool = ground.has(id) and _lies(ground[id])
		if there or not full:
			lying[id] = _ground_json(ground[id], member) if there else null
	if full or not lying.is_empty():
		out["ground"] = lying
	for id: String in _entries(&"exchange", exchanges, from):
		if exchanges.has(id) and member in [exchanges[id]["a"], exchanges[id]["b"]] and (not full or exchanges[id]["state"] == "open"):
			out["trade"] = _trade_json(exchanges[id])
	return out


static func _view_table(out: Dictionary, name: String, table: Dictionary, ids: Array) -> void:
	var view: Dictionary = {}
	for id: String in ids:
		if table.has(id):
			view[id] = table[id]
	if not view.is_empty():
		out[name] = view


## The other members as anybody sees them: who, where, how hurt, and what they have built (not what is in it).
func _view_people(out: Dictionary, from: int) -> void:
	var people: Dictionary = {}
	var built: Dictionary = {}
	for id: String in members:
		if id == _me["id"]:
			continue
		if from < 0 or changed_at(&"member", id) > from or changed_at(&"character", id) > from or changed_at(&"items", id) > from:
			var m: Dictionary = members[id]
			var c: Dictionary = characters[id]
			var worn: Array = []
			for item: Dictionary in _bag(id).values():
				if item["equipped"]:
					worn.append({"def": item["def"], "mod": item["mod"]})
			people[id] = {
				"character_id": id, "name": c["name"], "look": c["look"], "level": level_of(c["xp"]), "hp": c["hp"], "max_hp": c["max_hp"],
				"zone": m["zone"], "x": m["x"], "z": m["z"], "yaw": m["yaw"], "worn": worn, "online": _online(m),
				"here": _is_here(m) and not c["deleted"], "downed": _is_downed(m),
			}
		if homesteads.has(id) and (from < 0 or changed_at(&"homestead", id) > from):
			built[id] = {"pieces": homesteads[id]["pieces"]}
	if not people.is_empty():
		out["members"] = people
	if not built.is_empty():
		out["homesteads"] = built
