extends Node
## Autoload. The shared tables: data/game_data.json (generated from web/src, same ids as the live game) and
## data/native_data.json (hand-kept). Everything else reads items, ores and bosses from here.

var items: Dictionary = {}
var ores: Dictionary = {}
var bosses: Dictionary = {}
var boss_order: Array[String] = []
var foes: Dictionary = {}
var story: Dictionary = {}
var pad: Dictionary = {}
var pad_defaults: Dictionary = {}
var level_xp: Array = []
var starter_items: Array = []
var walk_speed: float = 4.2
var sprint_speed: float = 6.4
var load_limit: int = 40
var heal_cap: int = 4
var reach: float = 3.0
var _recipes: Array = []
var _tables: Dictionary = {}


func _init() -> void:
	var shared: Dictionary = _read("res://data/game_data.json")
	var native: Dictionary = _read("res://data/native_data.json")
	items = shared.items
	ores = shared.ores
	bosses = shared.bosses
	bosses.merge(native.bosses)
	boss_order.assign(native.bossOrder)
	foes = native.foes
	var peck: Dictionary = shared.cookie.peck
	foes.cookie.hp = bosses.cookie.hp
	foes.cookie.xp = bosses.cookie.xp
	foes.cookie.attack.merge({"tell": peck.tell, "size": peck.reach, "half": peck.half}, true)
	story = shared.secondBell
	pad = shared.pad
	pad_defaults = shared.padDefaults
	level_xp = shared.levelXp
	starter_items = native.starterItems
	walk_speed = shared.speeds.walk
	sprint_speed = shared.speeds.sprint
	load_limit = int(shared.loadLimit)
	heal_cap = int(shared.healCap)
	reach = shared.seamReach
	_recipes = shared.get("recipes", [])


func item(id: String) -> Dictionary:
	return items.get(id, {})


## A place on the web game's map. The axes are the same: +X east, +Z north.
static func from_web(x: float, z: float) -> Vector3:
	return Vector3(x, 0.0, z)


## Any other exported table, data/<name>.json, read once. Empty if there is no such file.
func table(name_: String) -> Variant:
	if not _tables.has(name_):
		var path := "res://data/%s.json" % name_
		_tables[name_] = JSON.parse_string(FileAccess.get_file_as_string(path)) if FileAccess.file_exists(path) else {}
	return _tables[name_]


## Every recipe: {id, out, station, level, inputs: [{id, n}]}. Empty until the exported tables hold them.
func recipes() -> Array:
	return _recipes


static func _read(path: String) -> Dictionary:
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	assert(parsed is Dictionary, "cannot read " + path)
	return parsed
