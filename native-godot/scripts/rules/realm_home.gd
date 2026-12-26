extends "realm_trade.gd"
## Single player's own rules, which the web game keeps beside its realm rather than in it: homesteads
## (web/src/net/homestead-save.ts, web/src/game/systems/homestead.ts), digging and filling the ground
## (earthworks-save.ts, earthworks.ts), eating food raw, the waystones and the codex. They hold in any world that
## plays by single player's rules, with friends in it or without.

const NOT_HERE := "Base stations: single-player only for now"
const CHEST_STACK := 99
const TURNS: Array[Vector2i] = [Vector2i(1, 0), Vector2i(0, 1), Vector2i(-1, 0), Vector2i(0, -1)]

## Asked before a cell of ground is cut or filled, because the realm knows no terrain: the world on screen sets these.
## `land_protected(cell: Array) -> bool`: whether the block touches ground nobody may cut.
## `land_check(character: String, cell: Array, cutting: bool, aimed: bool) -> String`: why this block may not be worked
## now (out of reach, water, somebody or something on it), or "". Without it there are no earthworks.
var land_protected := Callable()
var land_check := Callable()


func _shared_realm() -> bool:
	if not solo:
		_refuse(NOT_HERE)
	return not solo


# ------------------------------------------------------------------ a homestead's pieces

static func _empty_plot() -> Dictionary:
	return {"pieces": [], "chests": {}, "bed": null}


func _plot(id: String) -> Dictionary:
	return homesteads.get(id, _empty_plot())


func _is_edge(kind: String) -> bool:
	return content.pieces.has(kind) and content.pieces[kind]["footprint"] == "edge"


## The snap point a piece takes. Two pieces cannot share one.
func piece_key(p: Dictionary) -> String:
	var kind: String = p["kind"]
	var slot: String = ("e" if p["turn"] % 2 else "n") if _is_edge(kind) else content.pieces[kind]["footprint"]
	return "%s:%d:%d" % [slot, p["i"], p["j"]]


## The middle of a piece in the world, by its cell on the build grid. (A Vector2 would lose nothing here: cells are
## whole metres.)
func piece_point(p: Dictionary) -> Vector2:
	var edge := _is_edge(p["kind"])
	return Vector2(
		(p["i"] + (0.0 if edge and p["turn"] % 2 else 0.5)) * 2.0,
		content.solo["grid_z"] + (p["j"] + (0.0 if edge and p["turn"] % 2 == 0 else 0.5)) * 2.0)


## The piece that would stand nearest a point, turned by quarter turns.
func snap_piece(kind: String, x: float, z: float, turns: int) -> Dictionary:
	var turn := posmod(turns, 4)
	var a := x / 2.0
	var b: float = (z - content.solo["grid_z"]) / 2.0
	var edge := _is_edge(kind)
	var p := {
		"kind": kind, "turn": turn, "i": int(floorf(a + 0.5) if edge and turn % 2 else floorf(a)),
		"j": int(floorf(b + 0.5) if edge and turn % 2 == 0 else floorf(b)),
	}
	var at := piece_point(p)
	p["x"] = at.x
	p["z"] = at.y
	return p


static func _is_whole(v: Variant) -> bool:
	return v is int or (v is float and is_finite(v) and v == floorf(v) and absf(v) < 9e15)


## A piece as somebody sent or saved it, made whole; none if it is not a piece, or stands outside the world.
func _read_piece(p: Variant) -> Dictionary:
	if not p is Dictionary or not p.get("kind") is String or not content.pieces.has(p["kind"]) \
			or not _is_whole(p.get("i")) or not _is_whole(p.get("j")) or not _is_whole(p.get("turn")) or p["turn"] < 0 or p["turn"] > 3:
		return {}
	var out := {"kind": p["kind"], "i": int(p["i"]), "j": int(p["j"]), "turn": int(p["turn"])}
	var at := piece_point(out)
	out["x"] = at.x
	out["z"] = at.y
	var bounds: Dictionary = content.solo["bounds"]
	if at.x < bounds["minX"] or at.x > bounds["maxX"] or at.y < bounds["minZ"] or at.y > bounds["maxZ"]:
		return {}
	return out


func _supports(wall: Dictionary, roof: Dictionary) -> bool:
	if not content.pieces[wall["kind"]]["wall"]:
		return false
	if wall["turn"] % 2:
		return wall["j"] == roof["j"] and (wall["i"] == roof["i"] or wall["i"] == roof["i"] + 1)
	return wall["i"] == roof["i"] and (wall["j"] == roof["j"] or wall["j"] == roof["j"] + 1)


## Why a piece cannot stand there, or "". (`id` is whose bag pays; none leaves the price out, for a preview.)
func placement_issue(plot: Dictionary, p: Dictionary, id: String = "") -> String:
	if _read_piece(p).is_empty():
		return "That is beyond the edge of the world."
	var pieces: Array = plot["pieces"]
	if pieces.size() >= content.solo["build_limit"]:
		return "You have built as much as the land will hold."
	var key := piece_key(p)
	var held := false
	for q: Dictionary in pieces:
		if piece_key(q) == key:
			return "That snap point is occupied."
		held = held or _supports(q, p)
	if p["kind"] == "roof" and not held:
		return "A roof needs a wall or doorway along one edge."
	if id != "" and not _carries(id, content.pieces[p["kind"]]["cost"]):
		return "Not enough materials."
	return ""


## Why the ground will not take a piece, by the heights under its middle and corners, or "". Roofs stand on walls.
func ground_issue(kind: String, heights: Variant) -> String:
	if content.pieces[kind]["footprint"] == "roof":
		return ""
	var rule: Dictionary = content.solo["ground"]
	if not heights is Array or heights.size() != rule["samples"]:
		return "Terrain check missing."
	var low := INF
	var high := -INF
	for h: Variant in heights:
		if not (h is int or h is float) or not is_finite(h):
			return "Ground is too uneven here."
		if h < rule["min"] or h > rule["max"]:
			return "Those ground heights are not possible here."
		low = minf(low, h)
		high = maxf(high, h)
	return "Ground is too uneven here." if high - low > rule["variation"] else ""


func _removal_issue(plot: Dictionary, p: Dictionary) -> String:
	if not (plot["chests"].get(piece_key(p), []) as Array).is_empty():
		return "Empty the chest before removing it."
	for roof: Dictionary in plot["pieces"]:
		if roof["kind"] != "roof" or not _supports(p, roof):
			continue
		var held := false
		for wall: Dictionary in plot["pieces"]:
			held = held or (not is_same(wall, p) and _supports(wall, roof))
		if not held:
			return "Remove the supported roof first."
	return ""


## Whether a bag holds everything a list of [item, n] asks for.
func _carries(id: String, cost: Array) -> bool:
	for need: Array in cost:
		if _count(id, need[0]) < need[1]:
			return false
	return true


func _hand_over(id: String, cost: Array) -> void:
	for need: Array in cost:
		_take_item(id, need[0], need[1])


# ------------------------------------------------------------------ building

func _rule_homestead(_a: Dictionary) -> Dictionary:
	return _plot(_me["id"])


## One change to the caller's homestead: `action` is {type: "place", piece, terrain}, {type: "remove" | "rest" |
## "upgrade", key} or {type: "deposit" | "withdraw", key, id}. Where the caller stands is `x` and `z`, or the last
## place the realm saved.
func _rule_homestead_change(a: Dictionary) -> Dictionary:
	if _shared_realm():
		return {}
	var id: String = _me["id"]
	var action: Dictionary = a["action"] if a.get("action") is Dictionary else {}
	var type := _text(action, "type")
	var plot: Dictionary = _plot(id).duplicate(true)
	var target: Dictionary = {}
	if type == "place":
		target = _read_piece(action.get("piece"))
		if target.is_empty():
			return _refuse("That is beyond the edge of the world.")
	else:
		for p: Dictionary in plot["pieces"]:
			if piece_key(p) == _text(action, "key"):
				target = p
		if target.is_empty():
			return _refuse("That piece is no longer there.")
	if not _by_piece(a, target, content.solo["plot"]["reach"] if type == "place" or type == "remove" else content.solo["station_reach"]):
		return _refuse("Move closer to that piece.")
	var def: Dictionary = content.pieces[target["kind"]]
	var issue := ""
	match type:
		"place":
			issue = placement_issue(plot, target, id)
			if issue == "":
				issue = ground_issue(target["kind"], action.get("terrain"))
			if issue == "":
				_hand_over(id, def["cost"])
				(plot["pieces"] as Array).append(target)
		"upgrade":
			if def["station"] == null:
				issue = "That piece can't be upgraded."
			elif target.get("tier", 1) >= 2:
				issue = "This station is already at tier 2."
			elif not _carries(id, def["upgrade"]):
				issue = "Not enough upgrade materials."
			else:
				_hand_over(id, def["upgrade"])
				target["tier"] = 2
		"remove":
			issue = _removal_issue(plot, target)
			if issue == "":
				for paid: Array in def["cost"]:
					@warning_ignore("integer_division")
					_earn(id, paid[0], int(paid[1]) / 2)
				(plot["pieces"] as Array).erase(target)
				(plot["chests"] as Dictionary).erase(piece_key(target))
				if plot["bed"] == piece_key(target):
					plot["bed"] = null
		"rest":
			if target["kind"] != "bed":
				issue = "That is not a bedroll."
			else:
				plot["bed"] = piece_key(target)
		"deposit", "withdraw":
			issue = _use_chest(id, plot, target, type == "deposit", _text(action, "id"))
		_:
			issue = "That piece is no longer there."
	if issue != "":
		return _refuse(issue)
	_put(homesteads, id, plot)
	_touch(&"homestead", id)
	var out := {"plot": plot, "items": _items_json(id)}
	if _waits > 0:
		out["full"] = _waits
	return out


## Within `reach` of a piece, and in the overworld at all.
func _by_piece(a: Dictionary, p: Dictionary, reach: float) -> bool:
	var m := _member_of(_me["id"])
	var x: float = float(a["x"]) if _is_number(a, "x") else (m["x"] if not m.is_empty() and m["x"] != null else NAN)
	var z: float = float(a["z"]) if _is_number(a, "z") else (m["z"] if not m.is_empty() and m["z"] != null else NAN)
	var bounds: Dictionary = content.solo["bounds"]
	return x >= bounds["minX"] and x <= bounds["maxX"] and z >= bounds["minZ"] and z <= bounds["maxZ"] and _dist(x, z, p["x"], p["z"]) <= reach


## Moves one item between the bag and a chest. Returns why not, or "".
func _use_chest(id: String, plot: Dictionary, chest: Dictionary, putting: bool, def: String) -> String:
	var slots: int = content.pieces[chest["kind"]]["storage"]
	if slots <= 0:
		return "That is not a chest."
	var key := piece_key(chest)
	var chests: Dictionary = plot["chests"]
	if not chests.has(key):
		chests[key] = []
	var stock: Array = chests[key]
	var slot: Dictionary = {}
	for s: Dictionary in stock:
		if s["id"] == def:
			slot = s
			break
	if putting:
		var stack: Dictionary = {}
		for item: Dictionary in _bag(id).values():
			if item["def"] == def and not item["equipped"] and item["mod"] == null:
				stack = item
				break
		if stack.is_empty():
			return "You are not carrying a storable item of that type."
		if content.items[def]["soulbound"] or content.items[def]["kind"] == "key":
			return "Key items and heirlooms stay with you."
		if (slot["n"] >= CHEST_STACK) if not slot.is_empty() else (stock.size() >= slots):
			return "No room in this chest."
		_take_item(id, def, 1, stack["uid"])
		if slot.is_empty():
			stock.append({"id": def, "n": 1})
		else:
			slot["n"] += 1
		return ""
	if slot.is_empty():
		return "That item is no longer in the chest."
	if _add_item(id, def, 1) != 1:
		return "Your bag has no room for that item."
	slot["n"] -= 1
	if slot["n"] == 0:
		stock.erase(slot)
	return ""


## Whether a piece of a kind (and tier) stands within a station's reach of a place in the overworld.
func _piece_near(plot: Dictionary, kind: String, tier: int, x: float, z: float) -> bool:
	for p: Dictionary in plot["pieces"]:
		if p["kind"] == kind and p.get("tier", 1) >= tier and _dist(x, z, p["x"], p["z"]) <= content.solo["station_reach"]:
			return true
	return false


## The recipes only a homestead's own stations make. What the bag lacks comes out of the chests.
func _rule_homestead_craft(a: Dictionary) -> Dictionary:
	if _shared_realm():
		return {}
	var id: String = _me["id"]
	var recipe := _text(a, "recipe")
	if not content.home_recipes.has(recipe):
		return _refuse("Unknown homestead recipe")
	var r: Dictionary = content.home_recipes[recipe]
	var m := _member_of(id)
	if m.is_empty() or m["x"] == null:
		return _refuse("Move to your homestead station.")
	if r["level"] > level_of(_me["xp"]):
		return _refuse("Unlocks at level %d" % r["level"])
	var plot: Dictionary = _plot(id).duplicate(true)
	var station: Dictionary = content.solo["stations"][r["station"]]
	if m["zone"] != "over" or not _piece_near(plot, station["kind"], r["station_tier"], m["x"], m["z"]):
		return _refuse("Requires %s · Tier %d" % [station["name"], r["station_tier"]])
	var chests: Dictionary = plot["chests"]
	var keys := chests.keys()
	keys.sort()
	for need: Dictionary in r["inputs"]:
		var carried := mini(need["n"], _count(id, need["item"]))
		var left: int = need["n"] - carried
		_take_item(id, need["item"], carried)
		for key: String in keys:
			for s: Dictionary in (chests[key] as Array).duplicate():
				if s["id"] != need["item"] or left == 0:
					continue
				var used := mini(s["n"], left)
				s["n"] -= used
				left -= used
				if s["n"] == 0:
					(chests[key] as Array).erase(s)
		if left > 0:
			return _refuse("Missing materials.")
	var out: String = r["out_item"]
	var n: int = r["n"]
	if not _need_room(id, out, n):
		return {}
	if _add_item(id, out, n) != n:
		return _refuse("Could not add the crafted item.")
	if content.items[out]["slot"] != "none":
		_equip_def(id, out)
	_put(homesteads, id, plot)
	_touch(&"homestead", id)
	return {"plot": plot, "items": _items_json(id), "made": out}


## A homestead's own workbench does everything a town's does for whoever stands at it.
func _at_home_station(kind: String, m: Dictionary, a: Dictionary) -> bool:
	return solo and kind == "bench" and a.get("station") == "bench" and m["zone"] == "over" and m["x"] != null \
			and _piece_near(_plot(m["character_id"]), "bench", 1, m["x"], m["z"])


## Wakes the caller at its own bedroll, if it has set one. An empty answer means it has not.
func _rule_homestead_wake(_a: Dictionary) -> Dictionary:
	var m := _member_of(_me["id"])
	var plot := _plot(_me["id"])
	if not solo or m.is_empty() or plot["bed"] == null:
		return {}
	for p: Dictionary in plot["pieces"]:
		if p["kind"] == "bed" and piece_key(p) == plot["bed"]:
			_stand(m, "over", p["x"], p["z"], _now)
			return {"zone": "over", "x": m["x"], "z": m["z"]}
	return {}


# ------------------------------------------------------------------ waystones and raw food

## Moves the caller to a place its game says a waystone leads. (Which ones answer, and when, is the game's to say.)
func _rule_waystone(a: Dictionary) -> Dictionary:
	if _shared_realm():
		return {}
	var m := _my_member()
	if m.is_empty():
		return {}
	var zone := _text(a, "zone")
	var x := _place(a, "x")
	var z := _place(a, "z")
	if not content.zones.has(zone) or is_nan(x) or is_nan(z):
		return _refuse("That road is not open yet.")
	_stand(m, zone, x, z, _now)
	return {"zone": zone, "x": m["x"], "z": m["z"]}


## Eats one raw or gathered food out of the bag. Meals go through `use`, like anything that heals.
func _rule_eat_raw(a: Dictionary) -> Dictionary:
	if _shared_realm():
		return {}
	var def := _text(a, "id")
	if not content.solo["foods"].get(def, {}).get("kind", "") in ["raw", "gathered"]:
		return _refuse("That is not something to eat raw.")
	if not _take_item(_me["id"], def, 1, _text(a, "uid")):
		return _refuse("You do not have that.")
	return {"items": _items_json(_me["id"]), "eaten": def}


# ------------------------------------------------------------------ earthworks

static func _cell_key(b: Array) -> String:
	return "%d,%d,%d" % b


## What has been dug: {revision, soil (the caller's), stoneCells, removed}.
func _rule_earth(_a: Dictionary) -> Dictionary:
	var dug: Array = earth["removed"].values() if earth.has("removed") else []
	return {
		"revision": earth.get("revision", 0), "soil": soil.get(_me["id"], 0),
		"stoneCells": earth["stone"].keys() if earth.has("stone") else [], "removed": dug,
	}


## The cells a piece of work covers, standing at a place and facing `yaw`.
static func earth_cells(x: float, z: float, yaw: float, work: String, turn: int) -> Array:
	var i := floori((x + 2.0 * sin(yaw)) / 2.0)
	var j := floori((z + 2.0 * cos(yaw)) / 2.0)
	return [[i, j]] if work == "Backfill" else [[i, j], [i + TURNS[turn].x, j + TURNS[turn].y]]


## Cuts one block ({cut: [i, j, layer]}) or fills and grades whole cells ({cells, work, fill}). Soil dug is kept by
## the digger; stone goes in the bag, and stone used to fill comes out of it. With `revision`, only if the ground is
## still as the caller last saw it.
func _rule_earth_change(a: Dictionary) -> Dictionary:
	if not solo or not land_check.is_valid():
		return _refuse("Earthworks unavailable.")
	var id: String = _me["id"]
	if a.has("revision") and _whole(a, "revision", -1) != earth.get("revision", 0):
		return _refuse("Terrain changed. Re-enter the world.")
	var plan := {
		"dug": (earth["removed"] as Dictionary).duplicate() if earth.has("removed") else {},
		"stone": (earth["stone"] as Dictionary).duplicate() if earth.has("stone") else {},
		"soil": int(soil.get(id, 0)), "stones": 0,
	}
	var before: int = plan["soil"]
	var issue := _dig(id, plan, a["cut"], true) if _is_cell(a.get("cut"), 3) else _grade(id, plan, a)
	if issue != "":
		return _refuse(issue)
	var stones: int = plan["stones"]
	if plan["soil"] < 0 or stones < -_count(id, "mat_stone"):
		return _refuse("Not enough fill material.")
	if stones > LOAD_CAP - _load(id) or (stones > 0 and _place_room(id, "mat_stone") < stones):
		return _refuse("Make space for recovered stone.")
	if plan["soil"] == before and stones == 0:
		return _refuse("Already at that grade.")
	if stones < 0:
		_take_item(id, "mat_stone", -stones)
	else:
		_put_item(id, "mat_stone", stones)
	_put(earth, "revision", earth.get("revision", 0) + 1)
	_put(earth, "removed", plan["dug"])
	_put(earth, "stone", plan["stone"])
	_put(soil, id, plan["soil"])
	_touch(&"earth")
	_touch(&"soil", id)
	return {"change": {"removed": plan["dug"].values(), "earth": {
		"revision": earth["revision"], "soil": plan["soil"], "stoneCells": plan["stone"].keys(),
	}, "stoneDelta": stones}, "items": _items_json(id)}


static func _is_cell(v: Variant, size: int) -> bool:
	if not v is Array or v.size() != size:
		return false
	for e: Variant in v:
		if not _is_whole(e):
			return false
	return true


func _in_patch(b: Array) -> bool:
	var rule: Dictionary = content.solo["earth"]
	var patch: Dictionary = rule["patch"]
	var w: int = rule["width"]
	return b[2] >= 0 and b[2] < rule["layers"] and b[0] * w >= patch["minX"] and (b[0] + 1) * w <= patch["maxX"] \
			and b[1] * w >= patch["minZ"] and (b[1] + 1) * w <= patch["maxZ"]


## Why the ground itself will not be cut at a block, or "". `dug` is the ground before this piece of work.
func _ground_shut(b: Array) -> String:
	if not _in_patch(b):
		return "The starter cut ends here."
	if land_protected.is_valid() and land_protected.call(b):
		return "This ground is protected."
	var dug: Dictionary = earth.get("removed", {})
	if dug.has(_cell_key(b)):
		return "That block is already excavated."
	if dug.size() >= content.solo["earth"]["edits"]:
		return "This starter cut has reached its excavation limit."
	return ""


func _dig(id: String, plan: Dictionary, cell: Array, aimed: bool) -> String:
	var b: Array = [int(cell[0]), int(cell[1]), int(cell[2])]
	var issue := _ground_shut(b)
	if issue == "":
		issue = land_check.call(id, b, true, aimed)
	if issue != "":
		return issue
	var tool := _worn(id, "main")
	if tool.is_empty() or not content.items[tool["def"]]["pick"] or content.items[tool["def"]]["tier"] < content.solo["earth"]["pick_tier"]:
		return "Equip a Stone Pick or better."
	if plan["dug"].size() >= content.solo["earth"]["edits"]:
		return "Excavation limit reached."
	var key := _cell_key(b)
	plan["dug"][key] = b
	if plan["stone"].erase(key):
		plan["stones"] += 1
	else:
		plan["soil"] += 1
	return ""


## Fills a cell by one layer (Backfill), levels two (Flatten), or leaves the second a step lower (Terrace).
func _grade(id: String, plan: Dictionary, a: Dictionary) -> String:
	var work := _text(a, "work")
	var cells: Array = a["cells"] if a.get("cells") is Array else []
	if cells.is_empty() or cells.size() > 2 or not work in ["Backfill", "Flatten", "Terrace"]:
		return "Aim at an excavated cell."
	var dug: Dictionary = plan["dug"]
	var depths: Array[int] = []
	for cell: Variant in cells:
		if not _is_cell(cell, 2):
			return "Aim at an excavated cell."
		var b: Array = [int(cell[0]), int(cell[1]), 0]
		var issue: String = land_check.call(id, b, false, false)
		if issue == "" and not dug.has(_cell_key(b)):
			issue = _ground_shut(b)
		if issue != "":
			return issue
		var depth := 0
		var deepest := -1
		for other: Array in dug.values():
			if other[0] == b[0] and other[1] == b[1]:
				depth += 1
				deepest = maxi(deepest, other[2])
		if deepest >= depth:
			return "A tunnel runs below this surface."
		depths.append(depth)
	if work == "Backfill" and depths[0] == 0:
		return "Aim at an excavated cell."
	for at in cells.size():
		var target := depths[0] - 1 if work == "Backfill" else depths[0] + (at if work == "Terrace" else 0)
		for layer in range(depths[at], target):
			var issue := _dig(id, plan, [cells[at][0], cells[at][1], layer], false)
			if issue != "":
				return issue
		for layer in range(depths[at] - 1, target - 1, -1):
			var b: Array = [int(cells[at][0]), int(cells[at][1]), layer]
			var issue: String = land_check.call(id, b, false, false)
			if issue != "":
				return issue
			if not dug.erase(_cell_key(b)):
				return "Missing excavation."
			if _text(a, "fill") == "Stone":
				plan["stone"][_cell_key(b)] = true
				plan["stones"] -= 1
			else:
				plan["soil"] -= 1
	return ""


# ------------------------------------------------------------------ the codex

## A character's codex: the book its own game keeps (maps, lore, hunger). The realm only holds it.
func _rule_codex(_a: Dictionary) -> Dictionary:
	return codexes.get(_me["id"], {})


## Keeps the newer of the codex held and the one sent, by the time (`at`) each was written.
func _rule_codex_save(a: Dictionary) -> Dictionary:
	var sent: Dictionary = a["codex"] if a.get("codex") is Dictionary else {}
	var held: Dictionary = codexes.get(_me["id"], {})
	var newer := not sent.is_empty() and (held.is_empty() or _at(sent) >= _at(held))
	if newer:
		_put(codexes, _me["id"], sent.duplicate(true))
		_touch(&"codex", _me["id"])
	return {"ok": newer}


static func _at(codex: Dictionary) -> float:
	return codex["at"] if codex.get("at") is float or codex.get("at") is int else 0.0
