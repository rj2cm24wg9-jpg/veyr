extends RefCounted
## The rows the rules read (data/realm_seed.json, exported from the shipping game's own database), indexed once and
## shared by every Realm. Read only: nothing here is a character's or a world's.

const PATH := "res://data/realm_seed.json"
## Columns the server keeps as 4-byte floats. A comparison on the server uses that rounding, so these do too.
const REAL: Dictionary = {
	"loot": ["chance"], "mods": ["dmg"], "mob_spawns": ["x", "z"], "nodes": ["x", "z"], "mine_defs": ["x", "z"],
	"cache_spots": ["x", "z"], "zones": ["ox", "min_x", "max_x", "min_z", "max_z"], "stations": ["x", "z", "r"],
	"portals": ["x", "z", "r", "tx", "tz"], "shrines": ["x", "z"], "npc_paths": ["x1", "z1", "x2", "z2"],
	"bosses": ["x", "z", "r", "reach"], "shops": ["x", "z"],
}

const Self := preload("realm_content.gd")

## What a file of laid-over rows may touch: table -> the column its rows are known by.
const LAID: Dictionary = {"mob_spawns": "key", "bosses": "id"}

static var _shared: Self
static var _laid: Dictionary[String, Self] = {}
static var _four := PackedFloat32Array([0.0])

var items: Dictionary = {}
var item_order: Dictionary = {}
var recipes: Dictionary = {}
var trades: Dictionary = {}
var loot: Dictionary = {}
## The same drops without heirlooms, in the item table's order: what a shared kill rolls.
var shared_loot: Dictionary = {}
var mods: Dictionary = {}
var mods_by_kind: Dictionary = {}
var mob_xp: Dictionary = {}
var mob_hp: Dictionary = {}
var spawns: Dictionary = {}
var nodes: Dictionary = {}
var seams: Dictionary = {}
var caches: Dictionary = {}
var cache_spots: Dictionary = {}
var zones: Dictionary = {}
var stations_by_kind: Dictionary = {}
var shrines: Dictionary = {}
var npc_paths: Dictionary = {}
var bosses: Dictionary = {}
var bosses_by_zone: Dictionary = {}
var boss_flags: Dictionary = {}
var shops: Dictionary = {}
var stock: Dictionary = {}
var quests: Dictionary = {}
var quest_ids: Array[String] = []
var shared_quests: Array[String] = []
var flag_rules: Dictionary = {}
var pieces: Dictionary = {}
var home_recipes: Dictionary = {}
var config: Dictionary = {}
var solo: Dictionary = {}
var level_xp := PackedInt64Array([0])
## Doors by the zone they leave: [the shared realm's, single player's].
var _doors: Array[Dictionary] = [{}, {}]


## The one copy, read from disk the first time it is asked for.
static func shared() -> Self:
	if _shared == null:
		var made := Self.new()
		var file := FileAccess.get_file_as_string(PATH)
		var data: Variant = JSON.parse_string(file)
		if not data is Dictionary:
			push_error("realm_seed.json is missing or damaged")
			return made
		made._index(data)
		_shared = made
	return _shared


## The shared tables with a file's own rows on top ({table: [row]}, see data/godot/village.json), made once for each path.
## A row whose id is known changes the columns it names, any other is new. The shared tables stay as they are.
static func laid_over(path: String) -> Self:
	if _laid.has(path):
		return _laid[path]
	var base := shared()
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not data is Dictionary:
		push_error("%s is missing or damaged" % path)
		return base
	var made := Self.new()
	for p: Dictionary in base.get_property_list():
		if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE:
			made.set(p.name, base.get(p.name))
	made.spawns = base.spawns.duplicate()
	made.bosses = base.bosses.duplicate()
	var tables: Dictionary = {"mob_spawns": made.spawns, "bosses": made.bosses}
	data = whole(data)
	for name: String in data:
		if name.begins_with("_"):
			continue
		if not LAID.has(name):
			push_error("%s: no rows can be laid over %s" % [path, name])
			continue
		var table: Dictionary = tables[name]
		for row: Dictionary in data[name]:
			var id: String = row[LAID[name]]
			var next: Dictionary = table[id].duplicate() if table.has(id) else {}
			for col: String in row:
				if col != "note":
					next[col] = f4(row[col]) if row[col] is float and col in REAL[name] else row[col]
			table[id] = next
	var rows: Array[Dictionary] = []
	rows.assign(made.bosses.values())
	made.bosses_by_zone = _group(rows, "zone")
	_laid[path] = made
	return made


## A number as the server's `real` column holds it.
static func f4(v: float) -> float:
	_four[0] = v
	return _four[0]


func doors(from_zone: String, single: bool) -> Array:
	return _doors[1 if single else 0].get(from_zone, [])


func setting(key: String) -> Variant:
	return config.get(key)


func _rows(tables: Dictionary, name: String) -> Array[Dictionary]:
	var table: Dictionary = tables[name]
	var cols: Array = table["cols"]
	var real: Array = REAL.get(name, [])
	var out: Array[Dictionary] = []
	for values: Array in table["rows"]:
		var row: Dictionary = {}
		for i in cols.size():
			var col: String = cols[i]
			var v: Variant = values[i]
			row[col] = f4(v) if v is float and col in real else v
		out.append(row)
	return out


static func _group(rows: Array[Dictionary], key: String) -> Dictionary:
	var out: Dictionary = {}
	for row in rows:
		if not out.has(row[key]):
			out[row[key]] = []
		(out[row[key]] as Array).append(row)
	return out


static func _by(rows: Array[Dictionary], key: String) -> Dictionary:
	var out: Dictionary = {}
	for row in rows:
		out[row[key]] = row
	return out


## JSON reads every number as a float. This gives whole numbers back as ints, all the way down.
static func whole(v: Variant) -> Variant:
	if v is float:
		return int(v) if v == floorf(v) and absf(v) < 9e15 else v
	if v is Array:
		var list: Array = []
		for e: Variant in v:
			list.append(whole(e))
		return list
	if v is Dictionary:
		var out: Dictionary = {}
		for k: Variant in v:
			out[k] = whole(v[k])
		return out
	return v


func _index(data: Dictionary) -> void:
	data = whole(data)
	var t: Dictionary = data["tables"]
	solo = data["solo"]
	items = _by(_rows(t, "item_defs"), "id")
	for id: String in items:
		item_order[id] = item_order.size()
		var d: Dictionary = items[id]
		d["pick"] = "pick" in String(d["moveset"])
		d["heals"] = d["kind"] == "consumable" and d["heal"] > 0
	recipes = _by(_rows(t, "recipes"), "id")
	var inputs := _group(_rows(t, "recipe_inputs"), "recipe")
	for id: String in recipes:
		recipes[id]["inputs"] = inputs.get(id, [])
	trades = _by(_rows(t, "trades"), "id")
	inputs = _group(_rows(t, "trade_inputs"), "trade")
	for id: String in trades:
		trades[id]["inputs"] = inputs.get(id, [])
	loot = _group(_rows(t, "loot"), "kind")
	for kind: String in loot:
		var list: Array = (loot[kind] as Array).filter(func(r: Dictionary) -> bool: return not items[r["item"]]["soulbound"])
		list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return item_order[a["item"]] < item_order[b["item"]])
		shared_loot[kind] = list
	mods = _by(_rows(t, "mods"), "id")
	mods_by_kind = _group(_rows(t, "mods"), "on_kind")
	inputs = _group(_rows(t, "mod_costs"), "mod")
	for id: String in mods:
		mods[id]["inputs"] = inputs.get(id, [])
	for row in _rows(t, "mob_kinds"):
		mob_xp[row["kind"]] = row["xp"]
	for row in _rows(t, "mob_hp"):
		mob_hp[row["kind"]] = row["hp"]
	spawns = _by(_rows(t, "mob_spawns"), "key")
	nodes = _by(_rows(t, "nodes"), "id")
	seams = _by(_rows(t, "mine_defs"), "id")
	caches = _group(_rows(t, "caches"), "cache")
	cache_spots = _by(_rows(t, "cache_spots"), "cache")
	zones = _by(_rows(t, "zones"), "id")
	stations_by_kind = _group(_rows(t, "stations"), "kind")
	shrines = _by(_rows(t, "shrines"), "id")
	npc_paths = _group(_rows(t, "npc_paths"), "npc")
	bosses = _by(_rows(t, "bosses"), "id")
	bosses_by_zone = _group(_rows(t, "bosses"), "zone")
	for id: String in bosses:
		boss_flags[id] = true
		boss_flags[bosses[id]["flag"]] = true
	shops = _by(_rows(t, "shops"), "id")
	for row in _rows(t, "shop_stock"):
		if not stock.has(row["shop"]):
			stock[row["shop"]] = {}
		stock[row["shop"]][row["item"]] = row["price"]
	for row in _rows(t, "quests"):
		quests[row["id"]] = row["def"]
		quest_ids.append(row["id"])
	quest_ids.sort()
	for id in quest_ids:
		if quests[id].get("shared") == true:
			shared_quests.append(id)
	flag_rules = _by(_rows(t, "world_flag_rules"), "flag")
	pieces = _by(_rows(t, "home_piece_defs"), "kind")
	home_recipes = _by(_rows(t, "home_recipes"), "id")
	inputs = _group(_rows(t, "home_recipe_inputs"), "recipe")
	for id: String in home_recipes:
		home_recipes[id]["inputs"] = inputs.get(id, [])
	for row: Array in t["config"]["rows"]:
		config[row[0]] = row[1]
	level_xp = PackedInt64Array(config.get("level_xp", [0]))
	var moved: Dictionary = solo["portals"]
	for single in 2:
		var rows := _rows(t, "portals")
		if single == 1:
			rows = rows.filter(func(p: Dictionary) -> bool: return not p["id"] in moved["removed"])
			for p: Dictionary in moved["rows"]:
				var q := p.duplicate()
				for col: String in REAL["portals"]:
					q[col] = f4(q[col])
				rows.append(q)
		_doors[single] = _group(rows, "from_zone")
