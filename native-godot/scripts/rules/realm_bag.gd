extends "realm_state.gd"
## What a character carries, and what it has become: items, levels, talents and the evidence behind the Marks.

## The most any count taken in from an older device may say.
const COUNT_CAP := 1000000
const BAG_FULL := "Your bag is full"
const HEAL_FULL := "You can carry only %d healing items" % HEAL_CAP
const NOTES: Dictionary = {"parry": "parries", "dodge": "dodges", "burn": "burns", "arrow": "arrows"}


# ------------------------------------------------------------------ the bag

func _bag(id: String) -> Dictionary:
	return bags.get(id, {})


func _items_json(id: String) -> Array:
	var out: Array = []
	for uid: String in _bag(id):
		out.append((bags[id][uid] as Dictionary).duplicate())
	return out


func _count(id: String, def: String) -> int:
	var n := 0
	for item: Dictionary in _bag(id).values():
		if item["def"] == def:
			n += item["count"]
	return n


## The most carried of any one of the '|'-separated item ids: "any edge" means one edge, not a knife and half a sword.
func _count_any(id: String, defs: String) -> int:
	var most := 0
	for def in defs.split("|"):
		most = maxi(most, _count(id, def))
	return most


func _heal_count(id: String) -> int:
	var n := 0
	for item: Dictionary in _bag(id).values():
		if content.items[item["def"]]["heals"]:
			n += item["count"]
	return n


## How many more of an item the character can take. What heals has a limit, and so have the bag's places where the
## realm counts them.
func _room_for(id: String, def: String) -> int:
	if content.items.has(def) and content.items[def]["heals"]:
		return mini(_heal_room(id), _place_room(id, def))
	return _place_room(id, def)


func _heal_room(id: String) -> int:
	return maxi(0, HEAL_CAP - _heal_count(id))


func _place_room(id: String, def: String) -> int:
	if bag_slots <= 0 or not content.items.has(def) or content.items[def]["kind"] == "coin":
		return NO_LIMIT
	var size := maxi(1, content.items[def]["stack"])
	var used := 0
	var room := 0
	for item: Dictionary in _bag(id).values():
		if content.items[item["def"]]["kind"] != "coin":
			used += 1
		if item["def"] == def:
			room += maxi(0, size - int(item["count"]))
	return room + maxi(0, bag_slots - used) * size


## Whether the bag has the places for all of `gets` ({def, n, mod}) once `gives` ({uid, n}) has left it.
func _places_for(id: String, gets: Array, gives: Array = []) -> bool:
	if bag_slots <= 0:
		return true
	var leaves: Dictionary = {}
	for e: Dictionary in gives:
		leaves[e["uid"]] = e["n"]
	var used := 0
	var room: Dictionary = {}
	for item: Dictionary in _bag(id).values():
		var left: int = item["count"] - leaves.get(item["uid"], 0)
		if left > 0 and content.items[item["def"]]["kind"] != "coin":
			used += 1
			room[item["def"]] = room.get(item["def"], 0) + maxi(0, content.items[item["def"]]["stack"] - left)
	var before := _bag(id).values().filter(func(i: Dictionary) -> bool: return content.items[i["def"]]["kind"] != "coin").size()
	for e: Dictionary in gets:
		var d: Dictionary = content.items[e["def"]]
		if d["kind"] == "coin":
			continue
		if e.get("mod") != null:
			used += 1
			continue
		var left: int = e["n"]
		var size := maxi(1, d["stack"])
		if size > 1:
			var merged := mini(left, room.get(e["def"], 0))
			room[e["def"]] = room.get(e["def"], 0) - merged
			left -= merged
		var stacks := _ceil_div(left, size)
		used += stacks
		room[e["def"]] = room.get(e["def"], 0) + stacks * size - left
	# a bag that holds too much already may still change hands one for one
	return used <= maxi(bag_slots, before)


## For anything paid for: refuses before the price is taken.
func _need_room(id: String, def: String, n: int) -> bool:
	if content.items.has(def) and content.items[def]["heals"] and _heal_room(id) < n:
		_refuse(HEAL_FULL)
		return false
	if _place_room(id, def) < n:
		_refuse(BAG_FULL)
		return false
	return true


# ------------------------------------------------------------------ pay that waits

## Pays something out and returns how much went into the bag. Where the bag's places are counted the rest waits with the
## character; without that it is left behind, as in the web game.
func _earn(id: String, def: String, n: int) -> int:
	if bag_slots <= 0 or not characters.has(id) or not content.items.has(def):
		return _add_item(id, def, n)
	# what was earned first comes first
	_hand_owed(id)
	var got := _add_item(id, def, n)
	var c: Dictionary = characters[id]
	var left := n - got
	if content.items[def]["soulbound"]:
		left = 0 if _count(id, def) > 0 or c["owed"].has(def) else 1
	if left > 0:
		_put_char(c, "owed", _with(c["owed"], def, c["owed"].get(def, 0) + left))
		_waits += left if is_same(c, _me) else 0
	return got


## Gives the character what waits for it, in the order it was earned, as far as there is room. Whether anything moved.
func _hand_owed(id: String) -> bool:
	var c: Dictionary = characters.get(id, {})
	var left: Dictionary = c.get("owed", {}).duplicate()
	var moved := false
	for def: String in left.keys():
		if not content.items.has(def):
			continue # a newer version's: it goes on waiting
		var got := _add_item(id, def, left[def])
		if content.items[def]["soulbound"] and _count(id, def) > 0:
			got = left[def]
		if got > 0:
			moved = true
			left[def] -= got
			if left[def] <= 0:
				left.erase(def)
	if moved:
		_put_char(c, "owed", left)
	return moved


## A rule's answer, made before what waited was handed over, with the bag as it is after.
func _with_bag(out: Dictionary, id: String) -> Dictionary:
	out = out.duplicate()
	if out.get("items") is Array:
		out["items"] = _items_json(id)
	if out.get("id") == id and out.has("owed"):
		out["owed"] = characters[id]["owed"]
	if out.get("character") is Dictionary and out["character"].get("id") == id:
		out["character"] = char_json(id)
	return out


## Gives up to `n` and returns how many were taken: what heals stops at the limit.
func _add_item(id: String, def: String, n: int) -> int:
	return _put_item(id, def, mini(n, _room_for(id, def))) if n > 0 else 0


## The same without the healing limit: for carrying an existing save's items over unchanged.
func _put_item(id: String, def: String, n: int) -> int:
	if n <= 0 or not content.items.has(def) or not characters.has(id):
		return 0
	var stack: int = content.items[def]["stack"]
	var bag := _bag(id)
	if content.items[def]["soulbound"]:
		if _count(id, def) > 0:
			return 0
		_new_stack(id, def, 1)
		return 1
	var left := n
	if stack > 1:
		for item: Dictionary in bag.values():
			if left <= 0:
				break
			if item["def"] == def and item["count"] < stack:
				var take := mini(stack - int(item["count"]), left)
				_put(item, "count", item["count"] + take)
				_touch(&"items", id)
				left -= take
	while left > 0:
		var take := mini(left, maxi(1, stack))
		_new_stack(id, def, take)
		left -= take
	return n


func _new_stack(id: String, def: String, n: int) -> void:
	var c: Dictionary = characters[id]
	_put(c, "seq", c["seq"] + 1)
	if not bags.has(id):
		_put(bags, id, {})
	var uid := "i" + str(c["seq"])
	_put(bags[id], uid, {"uid": uid, "def": def, "count": n, "equipped": false, "mod": null})
	_touch(&"items", id)


## Takes `n` of an item, or refuses and takes nothing: loose stacks before worn ones, the oldest first. With a uid,
## only from that one stack. An emptied stack is gone, and with it whatever it had equipped.
func _take_item(id: String, def: String, n: int, uid: String = "") -> bool:
	var bag := _bag(id)
	var have := 0
	for item: Dictionary in bag.values():
		if item["def"] == def and (uid == "" or item["uid"] == uid):
			have += item["count"]
	if have < n:
		_refuse("materials")
		return false
	if n <= 0:
		return true
	var left := n
	# emptied stacks leave a new bag, not the old one changed: undoing an erase would put the stack back last
	var rest := bag
	for worn: bool in [false, true]:
		for item: Dictionary in bag.values():
			if left <= 0:
				break
			if item["def"] != def or item["equipped"] != worn or (uid != "" and item["uid"] != uid):
				continue
			if item["count"] <= left:
				if is_same(rest, bag):
					rest = bag.duplicate()
				rest.erase(item["uid"])
				left -= item["count"]
			else:
				_put(item, "count", item["count"] - left)
				left = 0
	_put(bags, id, rest)
	_touch(&"items", id)
	return true


func _drop_stack(id: String, uid: String) -> void:
	var rest := _bag(id).duplicate()
	rest.erase(uid)
	_put(bags, id, rest)
	_touch(&"items", id)


func _pick_tier(id: String) -> int:
	var tier := 0
	for item: Dictionary in _bag(id).values():
		var d: Dictionary = content.items[item["def"]]
		if d["pick"]:
			tier = maxi(tier, d["tier"])
	return tier


func _axe_tier(id: String) -> int:
	var tier := 0
	for item: Dictionary in _bag(id).values():
		var d: Dictionary = content.items[item["def"]]
		if d["family"] == "axe":
			tier = maxi(tier, d["tier"])
	return tier


func _equip_uid(id: String, uid: String) -> void:
	var bag := _bag(id)
	if not bag.has(uid):
		return
	var slot: String = content.items[bag[uid]["def"]]["slot"]
	if slot == "none":
		return
	for item: Dictionary in bag.values():
		var on: bool = item["uid"] == uid
		if item["equipped"] != on and content.items[item["def"]]["slot"] == slot:
			_put(item, "equipped", on)
	_touch(&"items", id)


## Equips the newest of an item the character carries.
func _equip_def(id: String, def: String) -> void:
	var newest := ""
	for item: Dictionary in _bag(id).values():
		if item["def"] == def:
			newest = item["uid"]
	if newest != "":
		_equip_uid(id, newest)


func _worn(id: String, slot: String) -> Dictionary:
	for item: Dictionary in _bag(id).values():
		if item["equipped"] and content.items[item["def"]]["slot"] == slot:
			return item
	return {}


# ------------------------------------------------------------------ levels

## What a level is worth: health always, breath once Ember is learned.
func _sync_stats(c: Dictionary) -> int:
	var level := level_of(c["xp"])
	var max_hp := 100 + 9 * (level - 1)
	var breath := 30 + 2 * (level - 1)
	if c["max_hp"] != max_hp or (c["mana_max"] > 0 and c["mana_max"] != breath):
		if c["max_hp"] < max_hp:
			_put(c, "hp", float(max_hp))
			_put(c, "last_hp_at", _now)
			_put(c, "hp_heal_overflow", 0.0)
		_put(c, "max_hp", max_hp)
		_put_char(c, "mana_max", breath if c["mana_max"] > 0 else 0)
	return level


## Experience goes up, never down. Returns the new level.
func _add_xp(c: Dictionary, n: int) -> int:
	if n > 0:
		_put_char(c, "xp", c["xp"] + n)
	return _sync_stats(c)


## One finished craft.
func _note_craft(c: Dictionary, recipe: String) -> void:
	_put(c, "crafts", c["crafts"] + 1)
	_put_char(c, "craft_counts", _with(c["craft_counts"], recipe, _whole(c["craft_counts"], recipe, 0) + 1))


## Maker's Hands: how much more a character's own healing gives, in percent, for the crafts it has made.
func _maker_pct(crafts: int) -> int:
	var maker: Dictionary = content.config.get("mark_maker", {})
	var at: Array = maker.get("at", [])
	for i in range(at.size() - 1, -1, -1):
		if crafts >= at[i]:
			return maker["pct"][i]
	return 0


# ------------------------------------------------------------------ talents

## One point a level after the first, up to the level the book is full at.
func _talent_points(level: int) -> int:
	return maxi(0, mini(level, _whole(content.config.get("talents", {}), "cap_level", 1)) - 1)


## A book the realm will stand behind: known talents, no rank above its highest, no more ranks than points.
func _clean_talents(book: Variant, level: int) -> Dictionary:
	var out: Dictionary = {}
	if not book is Dictionary:
		return out
	var left := _talent_points(level)
	for t: Dictionary in content.config.get("talents", {}).get("list", []):
		var id: String = t["id"]
		var rank := mini(clampi(_number(book, id, 1000), 0, t["max"]), left)
		if rank > 0:
			out[id] = rank
			left -= rank
	return out


## The whole part of a JSON number, no higher than `most`; 0 for anything that is not a number.
static func _number(from: Dictionary, key: String, most: int) -> int:
	var v: Variant = from.get(key)
	return int(floorf(minf(v, most))) if v is int or v is float else 0


func _rule_talent(a: Dictionary) -> Dictionary:
	var id := _text(a, "id")
	var most := -1
	for t: Dictionary in content.config.get("talents", {}).get("list", []):
		if t["id"] == id:
			most = t["max"]
	if most < 0:
		return _refuse("Unknown talent")
	var level := level_of(_me["xp"])
	var book := _clean_talents(_me["talents"], level)
	var spent := 0
	for rank: int in book.values():
		spent += rank
	var have: int = book.get(id, 0)
	if have >= most:
		return _refuse("That talent is already at its highest rank")
	if spent >= _talent_points(level):
		return _refuse("No talent point to spend")
	book[id] = have + 1
	_put_char(_me, "talents", book)
	return {"talents": book, "free": _talent_points(level) - spent - 1}


# ------------------------------------------------------------------ marks

## Everything the Marks are judged on. A great foe brought down counts as a kill of boss_<id>.
func _marks_json(c: Dictionary) -> Dictionary:
	var m: Dictionary = c["marks"]
	var k: Dictionary = {}
	for from: Variant in [c["kill_counts"], m.get("k")]:
		if from is Dictionary:
			for kind: String in from:
				k[kind] = k.get(kind, 0) + int(from[kind])
	for kind: String in k.keys():
		if k[kind] <= 0:
			k.erase(kind)
	for boss: String in grants.get(c["id"], {}):
		k["boss_" + boss] = 1
	if m.get("bosses") is Array:
		for boss: String in m["bosses"]:
			k["boss_" + boss] = 1
	return {
		"k": k, "parries": _whole(m, "parries", 0), "dodges": _whole(m, "dodges", 0),
		"falls": maxi(c["deaths"], _whole(m, "falls", 0)), "crafts": c["crafts"],
		"z": m["z"] if m.get("z") is Array else [], "burns": _whole(m, "burns", 0),
		"gathers": _whole(m, "gathers", 0), "arrows": _whole(m, "arrows", 0),
	}


func _mark_count(c: Dictionary, mark: String) -> int:
	var d: Dictionary = content.config.get("marks", {}).get(mark, {})
	if d.is_empty():
		return 0
	var j := _marks_json(c)
	var src: String = d["src"]
	var n := 0
	match src:
		"kills":
			for kind: String in d["kinds"]:
				n += j["k"].get(kind, 0)
		"bosses":
			for kind: String in j["k"]:
				n += 1 if kind.begins_with("boss_") else 0
		"zones":
			n = (j["z"] as Array).size()
		_:
			n = j.get(src, 0)
	return n


## The rank a character holds in a Mark, 0 up.
func mark_rank(character: String, mark: String) -> int:
	if not characters.has(character):
		return 0
	var n := _mark_count(characters[character], mark)
	var rank := 0
	for at: int in content.config.get("marks", {}).get(mark, {}).get("at", []):
		rank += 1 if at <= n else 0
	return rank


## Something only the character's own game sees: a blow parried, an attack rolled through, a foe burned, an arrow
## landed, or a zone walked into (the one the realm's own saved place says). A gather counts once for each the realm
## gave in the last ten seconds.
func _rule_mark_note(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var what := _text(a, "what")
	var marks: Dictionary = _me["marks"]
	var times: Dictionary = marks["t"] if marks.get("t") is Dictionary else {}
	var ok := false
	match what:
		"parry", "dodge":
			if _seen_since(m, 60 * SECOND) and (_me["mark_note_at"] == null or _now - int(_me["mark_note_at"]) >= 400000):
				_put(_me, "mark_note_at", _now)
				_put_char(_me, "marks", _with(marks, NOTES[what], _whole(marks, NOTES[what], 0) + 1))
				ok = true
		"burn", "arrow":
			if _seen_since(m, 60 * SECOND) and (times.get(what) == null or _now - _us(times[what]) >= 300000):
				var next := _with(marks, NOTES[what], _whole(marks, NOTES[what], 0) + 1)
				next["t"] = _with(times, what, _text_now())
				_put_char(_me, "marks", next)
				ok = true
		"gather":
			var at: Variant = _me["flags"].get("gather_at")
			if at is String and _us(at) > _now - 10 * SECOND and (times.get("gather") == null or _us(at) > _us(times["gather"])):
				var next := _with(marks, "gathers", _whole(marks, "gathers", 0) + 1)
				next["t"] = _with(times, "gather", at)
				_put_char(_me, "marks", next)
				ok = true
		"zone":
			var z: Array = marks.get("z", [])
			if m["x"] != null and content.zones.has(m["zone"]) and not m["zone"] in z:
				_put_char(_me, "marks", _with(marks, "z", z + [m["zone"]]))
				ok = true
		_:
			return _refuse("Unknown mark note")
	return {"ok": ok, "marks": _marks_json(_me)}


## Once for a character: takes in what its device recorded before the realm kept talents and marks, each count only
## where it is higher. Burns, gathers and arrows came later, so a character is handed those once more (marks.dev).
func _rule_progress_sync(a: Dictionary) -> Dictionary:
	var p: Dictionary = a["payload"] if a.get("payload") is Dictionary else {}
	var marks: Dictionary = _me["marks"]
	if _me["prog_synced"] and _yes(marks, "dev"):
		return char_json(_me["id"])
	var out := marks.duplicate()
	if _is_number(p, "burns") or _is_number(p, "gathers") or _is_number(p, "arrows"):
		for f: String in ["burns", "gathers", "arrows"]:
			out[f] = maxi(_whole(marks, f, 0), maxi(0, _number(p, f, COUNT_CAP)))
		out["dev"] = true
	if not _me["prog_synced"]:
		var k: Dictionary = {}
		var beaten: Array = []
		if p.get("k") is Dictionary:
			for kind: String in p["k"]:
				var n := _number(p["k"], kind, COUNT_CAP) - _whole(_me["kill_counts"], kind, 0)
				if content.mob_xp.has(kind) and n > 0:
					k[kind] = n
			for boss: String in content.bosses:
				if _number(p["k"], "boss_" + boss, COUNT_CAP) >= 1:
					beaten.append(boss)
			beaten.sort()
		var walked: Array = []
		for zone: String in content.zones:
			if (p.get("z") is Array and zone in p["z"]) or zone in marks.get("z", []):
				walked.append(zone)
		walked.sort()
		out["k"] = k
		out["z"] = walked
		out["bosses"] = beaten
		for f: String in ["parries", "dodges"]:
			out[f] = maxi(_whole(marks, f, 0), maxi(0, _number(p, f, COUNT_CAP)))
		out["falls"] = maxi(0, _number(p, "falls", COUNT_CAP))
		if _me["talents"].is_empty():
			_put(_me, "talents", _clean_talents(p.get("tal"), level_of(_me["xp"])))
		_put(_me, "prog_synced", true)
	_put_char(_me, "marks", out)
	return char_json(_me["id"])


static func _is_number(from: Dictionary, key: String) -> bool:
	return from.get(key) is int or from.get(key) is float


# ------------------------------------------------------------------ a character as the game reads it

static func _clean_look(look: Variant) -> Dictionary:
	var from: Dictionary = look if look is Dictionary else {}
	return {
		"body": clampi(_whole(from, "body", 1), 0, 2), "skin": clampi(_whole(from, "skin", 1), 0, 4),
		"hair": clampi(_whole(from, "hair", 0), 0, 3), "hairColor": clampi(_whole(from, "hairColor", 1), 0, 5),
		"coat": clampi(_whole(from, "coat", 0), 0, 5), "beard": clampi(_whole(from, "beard", 0), 0, 1),
	}


## A name without control characters, markup or spaces around it; empty if nothing is left.
static func _strip_name(text: String) -> String:
	var out := ""
	for i in text.length():
		var at := text.unicode_at(i)
		if at >= 32 and (at < 127 or at > 159) and at != 60 and at != 62:
			out += text[i]
	while out.begins_with(" "):
		out = out.substr(1)
	while out.ends_with(" "):
		out = out.left(-1)
	return out


static func _clean_name(text: String, most: int = 18, otherwise: String = "Walker") -> String:
	var out := _strip_name(text).left(most)
	return out if out != "" else otherwise


## The character sheet, as the web game's client reads it.
func char_json(id: String) -> Dictionary:
	var c: Dictionary = characters[id]
	var level := level_of(c["xp"])
	var weapon := _worn(id, "main")
	var lo := content.level_xp[level - 1]
	var flags: Dictionary = c["flags"].duplicate()
	flags.erase("gather_at")
	var out := {
		"id": id, "name": c["name"], "look": _clean_look(c["look"]), "hp": c["hp"], "max_hp": c["max_hp"],
		"mana_max": c["mana_max"], "flags": flags, "kills": c["kills"], "deaths": c["deaths"],
		"play_seconds": c["play_seconds"], "level": level, "xp": c["xp"], "xp_lo": lo,
		"xp_hi": content.level_xp[level] if level < content.level_xp.size() else lo,
		"crowns": _count(id, "coin_crown"), "kill_counts": c["kill_counts"], "quests": c["quests"], "crafts": c["crafts"],
		"talents": _clean_talents(c["talents"], level), "marks": _marks_json(c),
		"prog_synced": c["prog_synced"] and _yes(c["marks"], "dev"),
		"weapon": content.items[weapon["def"]]["name"] if not weapon.is_empty() else "Fists", "items": _items_json(id),
		"last_world": c["last_world"], "place": world["name"] if not world.is_empty() and world["id"] == c["last_world"] else c.get("place"),
	}
	if bag_slots > 0 or not c["owed"].is_empty():
		out["owed"] = c["owed"]
	return out
