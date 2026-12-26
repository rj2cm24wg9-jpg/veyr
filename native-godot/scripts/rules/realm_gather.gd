extends "realm_members.gd"
## Work: gathering, mining, crafting, using and equipping, the traders, the shops and the enchanter.

const GATHER_GAP := 350000
const REGROW := 75 * SECOND
## Weapons that show a new character has found its feet: without one, a first piece of wood and two of flint always fit.
const EDGES: Array[String] = [
	"wpn_stone_knife", "wpn_copper_sword", "wpn_iron_sword", "wpn_iron_axe", "wpn_iron_mace", "wpn_iron_spear", "wpn_steel_sword",
	"wpn_steel_dagger", "wpn_steel_greatsword", "wpn_cookie_blade", "wpn_smacko",
]
const STRIKES_KEPT := 1000
## The copper hill of the running village, which is dug freely and has no seams: where it stands, the pick each ore in it
## wants, and the most one swing of DigField breaks out of it, of one ore and together.
const HILL := Vector2(-68, 16)
const HILL_REACH := 25.0
const HILL_ORE: Dictionary = {"mat_stone": 2, "mat_copper": 2, "mat_coal": 3, "mat_iron": 4}
const HILL_MOST := 6
const HILL_MOST_ALL := 9
## From a cave's mouth to its ore wall and whoever breaks it, and to the far end of the widest.
const WALL_REACH := 8.0
const CAVE_WIDE := 130.0


# ------------------------------------------------------------------ what the ground gives

## How much of a raw material still fits in the bag, in single player.
func _terrain_room(id: String, def: String, starter: bool) -> int:
	if not solo or not content.items.has(def) or content.items[def]["kind"] != "mat":
		return NO_LIMIT
	if starter and (def == "mat_wood" or def == "mat_flint") and _count(id, def) < (2 if def == "mat_flint" else 1) and not _armed(id):
		return 1
	var room := maxi(0, LOAD_CAP - _load(id))
	return room if bag_slots <= 0 else maxi(room, _still_asked(id, def))


## How many of a thing the open quests still wait for. In the running village these go in past the load: until a full pack can be
## lightened there, at a counter or on the ground (GB-GODOT-01, slice 4), the quest could not be finished. Not the web game's.
func _still_asked(id: String, def: String) -> int:
	var most := 0
	var book: Dictionary = characters[id]["quests"]
	for quest: String in book:
		var steps: Array = content.quests.get(quest, {}).get("steps", [])
		var at := _whole(book[quest], "s", 0)
		if not _yes(book[quest], "done") and at < steps.size() and steps[at]["k"] == "give" and def in (steps[at]["item"] as String).split("|"):
			most = maxi(most, int(steps[at]["n"]) - _count_any(id, steps[at]["item"]))
	return most


## Everything raw in the bag, counted together.
func _load(id: String) -> int:
	var n := 0
	for item: Dictionary in _bag(id).values():
		if content.items[item["def"]]["kind"] == "mat":
			n += item["count"]
	return n


func _armed(id: String) -> bool:
	for item: Dictionary in _bag(id).values():
		if item["def"] in EDGES:
			return true
	return false


## What did not fit lies where the member stands. The ground gave it, so it can be picked up even with trading off.
func _terrain_overflow(m: Dictionary, def: String, n: int) -> void:
	_lay(m, def, n, null, true)


## The same for the hill's rock, which has no end: it goes on the member's own heap lying close by, up to a full load, so
## that digging on with a full bag does not fill the ground.
func _heap(m: Dictionary, def: String, n: int) -> void:
	for g: Dictionary in ground.values():
		if g["terrain"] and g["def"] == def and g["dropper"] == m["character_id"] and g["claimed_at"] == null and g["expires_at"] >= _now \
				and g["count"] + n <= LOAD_CAP and _near(m, g["zone"], g["x"], g["z"], 6):
			_put(g, "count", g["count"] + n)
			_put(g, "expires_at", _now + 300 * SECOND)
			_touch(&"ground", g["id"])
			return
	_terrain_overflow(m, def, n)


func _lay(m: Dictionary, def: String, n: int, mod: Variant, terrain: bool) -> Dictionary:
	_clear_ground()
	var g := {
		"id": _new_id(), "zone": m["zone"], "x": m["x"], "z": m["z"], "def": def, "count": n, "mod": mod, "dropper": m["character_id"],
		"dropped_at": _now, "expires_at": _now + 300 * SECOND, "claimed_by": null, "claimed_at": null, "terrain": terrain,
	}
	_put(ground, g["id"], g)
	_touch(&"ground", g["id"])
	return g


## Forgets what was taken, or lay too long, more than a minute ago.
func _clear_ground() -> void:
	for id: String in ground.keys():
		var g: Dictionary = ground[id]
		if g["expires_at"] < _now - 60 * SECOND or (g["claimed_at"] != null and g["claimed_at"] < _now - 60 * SECOND):
			_cut(ground, id)
			_touch(&"ground", id)


func _rule_gather(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var node := _text(a, "node")
	if not content.nodes.has(node):
		return _refuse("Nothing to gather there")
	var n: Dictionary = content.nodes[node]
	# Hearthfen's hand-placed nodes have no position in the data: those are checked by zone only
	if m["x"] == null or m["zone"] != (n["zone"] if n["zone"] != null else "over") \
			or (n["x"] != null and _dist(m["x"], m["z"], n["x"], n["z"]) > 6 + 9.5 * minf(_age(m), 2)):
		return _refuse("Too far away")
	if n["seal"] != null and not _yes(world["flags"], "cookie"):
		return _refuse("sealed")
	if n["tier"] >= 2 and (_axe_tier(id) if n["tool"] == "axe" else _pick_tier(id)) < n["tier"]:
		return _refuse("tier")
	if _me["flags"].get("gather_at") is String and _us(_me["flags"]["gather_at"]) > _now - GATHER_GAP:
		return _refuse("too fast")
	var left: int = n["max_left"]
	var was: Variant = world["nodes"].get(node)
	if was is Dictionary and _us(was["regrow_at"]) > _now:
		left = was["left"]
	if left <= 0:
		return _refuse("spent")
	var state := {"left": left - 1, "regrow_at": _iso(_now + REGROW)}
	_put(world["nodes"], node, state)
	_touch(&"node", node)
	var item: String = n["item"]
	var got := _add_item(id, item, mini(1, _terrain_room(id, item, true)))
	if got < 1:
		_terrain_overflow(m, item, 1 - got)
	_put_char(_me, "flags", _with(_me["flags"], "gather_at", _text_now()))
	return {
		"items": _items_json(id), "item": item, "got": got,
		"node": {"id": node, "left": state["left"], "regrow_at": state["regrow_at"]}, "now": _text_now(),
	}


## Strikes an ore seam. Each character has its own seams, and each strike a receipt: the same one again refreshes the
## bag and the seam but never strikes twice. With neither seam nor strike it lists the seams already worked.
func _rule_mine(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var mine: Dictionary = seams.get(id, {})
	if a.get("node") == null and a.get("strike") == null:
		var list: Array = []
		for seam: String in mine:
			if mine[seam]["regrow_at"] == null or mine[seam]["regrow_at"] > _now:
				list.append(_seam_json(seam, mine[seam]["left"], mine[seam]["regrow_at"]))
		return {"mining": 1, "now": _text_now(), "nodes": list}
	if a.get("strike") == null:
		return _refuse("Missing mining strike")
	var node := _text(a, "node")
	var strike := _text(a, "strike")
	if not content.seams.has(node):
		return _refuse("No known ore seam")
	var d: Dictionary = content.seams[node]
	var in_cave: Dictionary = GameData.table("caves").get(d["zone"], {}) # which lies under the land here: measured from its mouth, as a hoard is
	var left: int = d["hits"]
	var regrow: Variant = _now
	if mine.has(node) and (mine[node]["regrow_at"] == null or mine[node]["regrow_at"] > _now):
		left = mine[node]["left"]
		regrow = mine[node]["regrow_at"]
	var drops: Array = []
	var receipts: Dictionary = strikes.get(id, {})
	if receipts.has(strike):
		if receipts[strike] != node:
			return _refuse("Mining strike already used")
	else:
		if m["x"] == null or m["pos_at"] < _now - 10 * SECOND or not _near(m, in_cave.get("host", d["zone"]), in_cave.get("x", d["x"]), in_cave.get("z", d["z"]), CAVE_WIDE if in_cave else 3.3):
			return _refuse("Too far from the seam")
		var tool := _worn(id, "main")
		var tier: int = content.items[tool["def"]]["tier"] if not tool.is_empty() and content.items[tool["def"]]["pick"] else 0
		if tier < d["tier"]:
			return _refuse("Equip a stronger pick")
		if _me["flags"].get("mine_at") is String and _us(_me["flags"]["mine_at"]) > _now - GATHER_GAP:
			return _refuse("Mining too fast")
		_keep_receipt(id, strike, node)
		_put_char(_me, "flags", _with(_me["flags"], "mine_at", _text_now()))
		if left > 0:
			left = maxi(0, left - mini(2, 1 + tier - int(d["tier"])))
			regrow = _now + int(d["reset_seconds"]) * SECOND if left == 0 else null
			if not seams.has(id):
				_put(seams, id, {})
			_put(seams[id], node, {"left": left, "regrow_at": regrow})
			_touch(&"seams", id)
			if left == 0:
				for drop: Array in d["drops"]:
					var got := _add_item(id, drop[0], mini(drop[1], _terrain_room(id, drop[0], false)))
					if got < drop[1]:
						_terrain_overflow(m, drop[0], drop[1] - got)
					if got > 0:
						drops.append([drop[0], got])
	return {"items": _items_json(id), "drops": drops, "now": _text_now(), "node": _seam_json(node, left, regrow)}


## What a swing at the copper hill broke, {item id: count}, into the bag. The rock is DigField's, which the seams above do
## not know, so the realm takes the caller's word within what that rock can give. Not the web game's: it goes with GB-GODOT-40.
func _rule_hill_ore(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	if m["x"] == null or not _near(m, "over", HILL.x, HILL.y, HILL_REACH + 9.5 * minf(_age(m), 2)):
		return _refuse("Too far away")
	return _broke(m, a, HILL_ORE, "The hill did not give that")


## The same of the rock under the land, which has every ore (DeepField).
func _rule_land_ore(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	if m["zone"] != "over":
		return _refuse("Too far away")
	var gives: Dictionary = {}
	for ore: Dictionary in GameData.ores.values():
		gives[ore.item] = int(ore.tier)
	return _broke(m, a, gives, "The rock did not give that")


## One stone out of the bag and into the ground, or `back` when the host had no room for it: never more than were laid.
func _rule_land_stone(a: Dictionary) -> Dictionary:
	var id: String = _me["id"]
	var out := int(_me["flags"].get("stones_out", 0))
	if a.get("back", false):
		if out < 1:
			return _refuse("materials")
		_put_item(id, "mat_stone", 1)
	elif not _take_item(id, "mat_stone", 1):
		return _refuse("materials")
	_put_char(_me, "flags", _with(_me["flags"], "stones_out", out - 1 if a.get("back", false) else mini(out + 1, 8)))
	return {"items": _items_json(id)}


func _broke(m: Dictionary, a: Dictionary, gives: Dictionary, no: String) -> Dictionary:
	var id: String = _me["id"]
	var broke: Dictionary = a["broke"] if a.get("broke") is Dictionary else {}
	var all := 0
	var tier := 0
	for item: Variant in broke:
		var n := _whole(broke, item, 0) if item is String and gives.has(item) else 0
		if n < 1 or n > HILL_MOST:
			return _refuse(no)
		all += n
		tier = maxi(tier, gives[item])
	if all < 1 or all > HILL_MOST_ALL:
		return _refuse(no)
	if _pick_tier(id) < tier:
		return _refuse("That rock wants a stronger pick")
	if _me["flags"].get("mine_at") is String and _us(_me["flags"]["mine_at"]) > _now - GATHER_GAP:
		return _refuse("Mining too fast")
	_put_char(_me, "flags", _with(_me["flags"], "mine_at", _text_now()))
	var got: Dictionary = {}
	var full := 0
	for item: String in broke:
		var n := _whole(broke, item, 0)
		var fits := _add_item(id, item, mini(n, _terrain_room(id, item, false)))
		if fits < n:
			_heap(m, item, n - fits)
			full += n - fits
		if fits > 0:
			got[item] = fits
	return {"items": _items_json(id), "got": got, "full": full}


## A hoard, a rune stone or the ore wall of a cave, `id`, found: once for each character, kept in the diary where the web game
## keeps them (`fd`, and `mg` for a wall) and paid as there (Game.ts takeFind, breakVein). The cave lies under the land here,
## so how near is measured from its mouth.
func _rule_find(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var what := _text(a, "id")
	var cave: Dictionary = {}
	var row: Dictionary = {}
	for c: Dictionary in GameData.table("caves").values():
		for f: Dictionary in GameData.table("cave_layouts")[c.id].finds:
			if f.id == what:
				cave = c
				row = f
		if c.get("vein", "") == what and what != "":
			cave = c
			for v: Dictionary in GameData.rows("veins"):
				row = v if v.id == what else row
	for f: Dictionary in GameData.table("explore").explore.FINDS:
		if f.id == what and f.kind == "stone" and row.is_empty(): # a rune stone under the open sky, and not in a cave
			cave = {"host": f.zone, "x": f.x, "z": f.z}
			row = f
	if row.is_empty():
		return _refuse("There is nothing like that")
	var wall: bool = row.kind == "vein"
	if not _near(m, cave.host, cave.x, cave.z, (WALL_REACH if wall else CAVE_WIDE) + 9.5 * minf(_age(m), 2)):
		return _refuse("Too far away")
	if wall and _pick_tier(id) < int(row.tier):
		return _refuse("That wants %s" % row.needs)
	var page: Dictionary = codexes.get(id, {}).duplicate(true)
	var had: Array = page["mg" if wall else "fd"] if page.get("mg" if wall else "fd") is Array else []
	if what in had:
		return _refuse("You have found that already")
	page["mg" if wall else "fd"] = had + [what]
	_put(codexes, id, page)
	_touch(&"codex", id)
	var full := 0
	for one: Array in row.get("loot", []):
		full += int(one[1]) - _earn(id, one[0], int(one[1]))
	return {"items": _items_json(id), "codex": page.duplicate(true), "full": full}


func _seam_json(node: String, left: int, regrow: Variant) -> Dictionary:
	return {"id": node, "left": left, "regrow_at": null if regrow == null else _iso(regrow)}


## A receipt is only ever asked for again within seconds, so the oldest go once there are many.
func _keep_receipt(id: String, strike: String, node: String) -> void:
	var receipts: Dictionary = strikes.get(id, {})
	if receipts.size() >= STRIKES_KEPT * 2:
		var recent: Dictionary = {}
		for key: String in receipts.keys().slice(-STRIKES_KEPT):
			recent[key] = receipts[key]
		_put(strikes, id, recent)
	elif not strikes.has(id):
		_put(strikes, id, {})
	_put(strikes[id], strike, node)


# ------------------------------------------------------------------ crafting

func _at_station(m: Dictionary, kind: String) -> bool:
	for s: Dictionary in content.stations_by_kind.get(kind, []):
		if _near(m, s["zone"], s["x"], s["z"], s["r"] + 8):
			return true
	return false


## Takes everything a list of {item, n} asks for, or refuses with the given words and takes nothing.
func _pay(id: String, inputs: Array, refusal: String) -> bool:
	for need: Dictionary in inputs:
		if _count(id, need["item"]) < need["n"]:
			_refuse(refusal)
			return false
	for need: Dictionary in inputs:
		if not _take_item(id, need["item"], need["n"]):
			_refuse(refusal)
			return false
	return true


## By hand a recipe can be made anywhere. Everything else needs a station of its kind close by, and the level.
func _rule_craft(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var recipe := _text(a, "recipe")
	if not content.recipes.has(recipe):
		return _refuse("Unknown recipe")
	var r: Dictionary = content.recipes[recipe]
	if level_of(_me["xp"]) < r["level"]:
		return _refuse("You need to be level %d to craft that" % r["level"])
	if r["station"] != "hand" and not _at_station(m, r["station"]) and not _at_home_station(r["station"], m, a):
		return _refuse("station")
	var out: String = r["out_item"]
	var d: Dictionary = content.items[out]
	if d["soulbound"] and _count(id, out) > 0:
		return _refuse("You already have one")
	if not _pay(id, r["inputs"], "materials"):
		return {}
	# counted once the inputs are gone: a draught brewed from a draught takes no new room
	var n := maxi(1, r["n"])
	if not _need_room(id, out, n):
		return {}
	_add_item(id, out, n)
	var mod: Variant = null
	# a smith's or armourer's piece sometimes comes out better than the recipe promised
	if r["station"] in ["forge", "blacksmith", "armourer"] and d["kind"] in ["weapon", "armour"] and d["stack"] == 1 \
			and not d["soulbound"] and not d["pick"] and _random() < 0.25:
		var least := 2.0
		for choice: Dictionary in content.mods_by_kind.get(d["kind"], []):
			var roll := _random()
			if roll < least:
				least = roll
				mod = choice["id"]
		var newest: Dictionary = {}
		for item: Dictionary in _bag(id).values():
			if item["def"] == out and item["mod"] == null:
				newest = item
		if not newest.is_empty():
			_put(newest, "mod", mod)
	if d["slot"] != "none" and not d["pick"]:
		_equip_def(id, out)
	_note_craft(_me, recipe)
	return {"items": _items_json(id), "made": out, "n": n, "mod": mod, "crafts": _me["crafts"]}


## A character's own workbench does the work of a town's: see realm_home.gd.
func _at_home_station(_kind: String, _m: Dictionary, _a: Dictionary) -> bool:
	return false


func _rule_equip(a: Dictionary) -> Dictionary:
	_equip_uid(_me["id"], _text(a, "uid"))
	return {"items": _items_json(_me["id"])}


func _rule_use(a: Dictionary) -> Dictionary:
	var id: String = _me["id"]
	var uid := _text(a, "uid")
	if not _bag(id).has(uid):
		return _refuse("You do not have that")
	var d: Dictionary = content.items[_bag(id)[uid]["def"]]
	var base: int = d["heal"] if d["kind"] == "consumable" else 0
	var heal := base
	var pct := 0
	if d["heals"]:
		_take_item(id, d["id"], 1)
		pct = _maker_pct(_me["crafts"])
		@warning_ignore("integer_division")
		heal = (base * (100 + pct) + 50) / 100
		# what is over the top still counts once toward the next heartbeat
		var hp: float = _me["hp"] + heal
		_put(_me, "hp_heal_overflow", _me["hp_heal_overflow"] + maxf(0.0, hp - _me["max_hp"]))
		_put_char(_me, "hp", _f4(minf(_me["max_hp"], hp)))
	elif d["slot"] != "none":
		_equip_uid(id, uid)
	return {"items": _items_json(id), "heal": heal, "base": base, "maker_pct": pct}


# ------------------------------------------------------------------ traders, shops, the enchanter

func _rule_trade(a: Dictionary) -> Dictionary:
	if _my_member().is_empty():
		return {}
	var id: String = _me["id"]
	if not content.trades.has(_text(a, "trade")):
		return _refuse("Unknown trade")
	var t: Dictionary = content.trades[_text(a, "trade")]
	if not _pay(id, t["inputs"], "You do not have enough") or not _need_room(id, t["get_item"], t["get_n"]):
		return {}
	_add_item(id, t["get_item"], t["get_n"])
	return {"items": _items_json(id)}


## The enchanter sets one modifier on a piece, in place of any it had. Uniques and picks take none.
func _rule_enchant(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var mod := _text(a, "mod")
	var uid := _text(a, "uid")
	if not _at_station(m, "enchanter"):
		return _refuse("station")
	if not content.mods.has(mod):
		return _refuse("Unknown modifier")
	if not _bag(id).has(uid):
		return _refuse("You do not have that")
	var item: Dictionary = _bag(id)[uid]
	var d: Dictionary = content.items[item["def"]]
	if d["soulbound"] or d["kind"] != content.mods[mod]["on_kind"] or d["stack"] != 1 or d["pick"]:
		return _refuse("That will not take it")
	if item["mod"] == mod:
		return _refuse("It already has that")
	if not _pay(id, content.mods[mod]["inputs"], "materials"):
		return {}
	_put(item, "mod", mod)
	return {"items": _items_json(id), "uid": uid, "mod": mod}


func _at_counter(m: Dictionary, shop: Dictionary) -> bool:
	return m["x"] != null and _near(m, shop["zone"], shop["x"], shop["z"], 6 + 8)


func _rule_buy(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var shop := _text(a, "shop")
	var item := _text(a, "item")
	var n := _whole(a, "n", 0)
	if not content.shops.has(shop):
		return _refuse("No such shop")
	if not _at_counter(m, content.shops[shop]):
		return _refuse("Stand at the counter")
	var price: int = content.stock.get(shop, {}).get(item, 0)
	if price <= 0 or content.items[item]["soulbound"] or content.items[item]["kind"] == "coin":
		return _refuse("Not for sale here")
	if n < 1 or n > 20:
		return _refuse("Buy between 1 and 20")
	if not _need_room(id, item, n):
		return {}
	if _count(id, "coin_crown") < price * n:
		return _refuse("You cannot afford that")
	_take_item(id, "coin_crown", price * n)
	_add_item(id, item, n)
	return {"items": _items_json(id), "crowns": _count(id, "coin_crown"), "item": item, "n": n, "cost": price * n}


## A shop that buys pays part of an item's value, rounded down, from the exact stack handed over.
func _rule_sell(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var uid := _text(a, "uid")
	var n := _whole(a, "n", 0)
	if not content.shops.has(_text(a, "shop")):
		return _refuse("No such shop")
	var shop: Dictionary = content.shops[_text(a, "shop")]
	if not shop["buys"]:
		return _refuse("They do not buy here")
	if not _at_counter(m, shop):
		return _refuse("Stand at the counter")
	if not _bag(id).has(uid):
		return _refuse("You do not have that")
	var item: Dictionary = _bag(id)[uid]
	var def: String = item["def"]
	var d: Dictionary = content.items[def]
	if d["soulbound"] or d["kind"] == "key" or d["kind"] == "coin":
		return _refuse("They will not buy that")
	if n < 1 or n > item["count"]:
		return _refuse("You do not have that many")
	var each := int(floorf(d["value"] * float(content.config.get("sell_rate", 0.3)) + 1e-9))
	if each < 1:
		return _refuse("Not worth a crown")
	_take_item(id, def, n, uid)
	_add_item(id, "coin_crown", each * n)
	return {"items": _items_json(id), "crowns": _count(id, "coin_crown"), "item": def, "n": n, "paid": each * n}
