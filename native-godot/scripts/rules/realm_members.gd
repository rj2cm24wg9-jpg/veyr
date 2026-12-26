extends "realm_bag.gd"
## Who there is and where they are: players, characters, the world and its members, the clock and the bedroll.

const LETTERS := "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const SEATS := 4
const LEASE_MS := 6000
const GONE := 600 * SECOND
## The bedroll, and the start of the road, in Hearthfen.
const BED := Vector2(-7.4, -11.9)
const ROAD := Vector2(1.5, -22.0)
## What a first-release save could hold. Nothing rarer comes in from one.
const OLD_SAVE_ITEMS: Array[String] = [
	"mat_wood", "mat_flint", "mat_fibre", "mat_stone", "mat_bone", "mat_leather", "mat_copper", "wpn_stone_knife", "wpn_stone_pick",
	"wpn_copper_pick", "wpn_copper_sword", "arm_stump_shield", "cons_bandage",
]


# ------------------------------------------------------------------ players and characters

func _rule_register(_a: Dictionary) -> Dictionary:
	var id := _new_id()
	_put(players, id, {"id": id, "imports": 0, "last_seen": _now})
	return {"id": id}


func _profile() -> Dictionary:
	_put(players[_player], "last_seen", _now)
	var mine: Array = characters.values().filter(func(c: Dictionary) -> bool: return c["player"] == _player and not c["deleted"])
	mine.sort_custom(func(p: Dictionary, q: Dictionary) -> bool: return p["updated_at"] > q["updated_at"])
	var sheets: Array = []
	for c: Dictionary in mine:
		sheets.append(char_json(c["id"]))
	var cards: Array = []
	if not world.is_empty() and not world["deleted"] and (world["owner"] == _player or _has_member(_player)):
		cards.append(_world_card())
	return {"characters": sheets, "worlds": cards}


func _has_member(player: String) -> bool:
	for m: Dictionary in members.values():
		if m["player_id"] == player and _is_here(m):
			return true
	return false


func _rule_profile(_a: Dictionary) -> Dictionary:
	return _profile()


func _own_characters() -> int:
	var n := 0
	for c: Dictionary in characters.values():
		n += 1 if c["player"] == _player and not c["deleted"] else 0
	return n


func _new_character(name: String, look: Variant, flags: Dictionary) -> Dictionary:
	var id := _new_id()
	var c := {
		"id": id, "player": _player, "name": name, "look": _clean_look(look), "hp": 100.0, "max_hp": 100, "mana_max": 0,
		"flags": flags, "kills": 0, "deaths": 0, "play_seconds": 0, "seq": 1, "last_world": null, "deleted": false,
		"created_at": _now, "updated_at": _now, "last_hp_at": _now, "hp_heal_overflow": 0.0, "xp": 0, "kill_counts": {},
		"quests": {}, "crafts": 0, "craft_counts": {}, "talents": {}, "marks": {}, "prog_synced": false, "mark_note_at": null,
	}
	_put(characters, id, c)
	_put(bags, id, {})
	_touch(&"character", id)
	return c


func _dress(id: String) -> void:
	_add_item(id, "arm_cloth", 1)
	for item: Dictionary in _bag(id).values():
		if item["def"] == "arm_cloth":
			_put(item, "equipped", true)


func _rule_create_character(a: Dictionary) -> Dictionary:
	if _own_characters() >= 6:
		return _refuse("You already have six characters")
	if _strip_name(_text(a, "name")) == "":
		return _refuse("Give your character a name")
	var name := _clean_name(_text(a, "name"))
	for c: Dictionary in characters.values():
		if c["player"] == _player and not c["deleted"] and (c["name"] as String).to_lower() == name.to_lower():
			return _refuse("You already have a character called " + name)
	var made := _new_character(name, a.get("look"), {})
	_dress(made["id"])
	return char_json(made["id"])


## Once for each: a character from the web game's oldest saves, with its name, look and early gear.
func _rule_import_character(a: Dictionary) -> Dictionary:
	var p: Dictionary = a["payload"] if a.get("payload") is Dictionary else {}
	var source := _text(p, "source").left(80)
	if source.length() < 6 or not source.begins_with("slot") or not source[4] in "012" or source[5] != ":":
		return _refuse("That save cannot be imported")
	for c: Dictionary in characters.values():
		if c["player"] == _player and not c["deleted"] and c["flags"].get("imported") == source:
			return char_json(c["id"])
	if players[_player]["imports"] >= 3:
		return _refuse("This device has already brought in its saves")
	if _own_characters() >= 6:
		return _refuse("You already have six characters")
	_put(players[_player], "imports", players[_player]["imports"] + 1)
	var flags: Dictionary = p["flags"] if p.get("flags") is Dictionary else {}
	var c := _new_character(_clean_name(_text(p, "name")), p.get("look"), {"talked": _yes(flags, "talked"), "imported": source})
	var id: String = c["id"]
	c["kills"] = clampi(_whole(p, "kills", 0), 0, 100)
	c["deaths"] = clampi(_whole(p, "deaths", 0), 0, 1000)
	c["play_seconds"] = clampi(_whole(p, "time", 0), 0, 360000)
	var counts: Dictionary = {}
	if p.get("items") is Array:
		for e: Variant in p["items"]:
			if e is Dictionary and _text(e, "def") in OLD_SAVE_ITEMS:
				counts[e["def"]] = counts.get(e["def"], 0) + clampi(_whole(e, "count", 1), 1, 20)
	var defs := counts.keys()
	defs.sort()
	for def: String in defs:
		_put_item(id, def, mini(counts[def], 1 if content.items[def]["stack"] == 1 else 20))
	_dress(id)
	var best := ""
	var shield := ""
	for item: Dictionary in _bag(id).values():
		var d: Dictionary = content.items[item["def"]]
		if d["slot"] == "main" and not d["pick"] and (best == "" or d["damage"] > content.items[best]["damage"]):
			best = d["id"]
		if d["slot"] == "off" and shield == "":
			shield = d["id"]
	_equip_def(id, best)
	_equip_def(id, shield)
	return char_json(id)


## The character is hidden, not destroyed: a save keeps it.
func _rule_delete_character(_a: Dictionary) -> Dictionary:
	if members.has(_me["id"]):
		var m: Dictionary = members[_me["id"]]
		_put(m, "last_seen", _now - GONE)
		_put_member(m, "left_at", _now if _is_here(m) else m["left_at"])
	_put(_me, "updated_at", _now)
	_put_char(_me, "deleted", true)
	return _profile()


func _rule_character(_a: Dictionary) -> Dictionary:
	return char_json(_me["id"])


# ------------------------------------------------------------------ the world

func _fresh_boss(def: Dictionary) -> Dictionary:
	return {"hp": def["hp"], "max": def["hp"], "dead": false, "fight": 1}


func _rule_create_world(a: Dictionary) -> Dictionary:
	if not world.is_empty() and not world["deleted"]:
		return _refuse("This realm already holds a world")
	var code := ""
	for i in 6:
		code += LETTERS[int(floorf(_random() * LETTERS.length()))]
	var boss: Dictionary = {}
	for id: String in content.bosses:
		boss[id] = _fresh_boss(content.bosses[id])
	var made := {
		"id": _new_id(), "code": code, "name": _clean_name(_text(a, "name"), 32, "A Realm"), "owner": _player,
		"seed": int(floorf(_random() * 1000000.0)), "max_players": SEATS, "flags": {}, "hour": _f4(7.3), "day": 1, "boss": boss,
		"nodes": {}, "dead_mobs": {}, "mob_gen": {}, "boss_elig": "legacy", "clock_at": _now, "created_at": _now, "deleted": false,
	}
	for key: String in world.keys():
		_cut(world, key)
	for key: String in made:
		_put(world, key, made[key])
	for table: Dictionary in [members, boss_hits, presence, encounters, revive_use, grants, engagements, kills, rewards, exchanges, ground, seams, strikes, homesteads, earth, soil]:
		for key: Variant in table.keys():
			_cut(table, key)
	_put(rescues, "list", [])
	for part: StringName in [&"world", &"clock", &"boss", &"node", &"dead"]:
		_touch(part)
	return _world_card()


## Members whose character still exists, in the order they joined.
func _roster() -> Array:
	return members.values().filter(func(m: Dictionary) -> bool: return _is_here(m) and not characters[m["character_id"]]["deleted"])


func _seats() -> int:
	var seen: Dictionary = {}
	for m: Dictionary in _roster():
		seen[m["player_id"]] = true
	return seen.size()


func _world_card() -> Dictionary:
	var list: Array = []
	for m: Dictionary in _roster():
		list.append({"name": characters[m["character_id"]]["name"], "online": _seen_since(m, AWAY)})
	var on := 0
	for m: Dictionary in members.values():
		on += 1 if _online(m) else 0
	return {
		"id": world["id"], "code": world["code"], "name": world["name"], "mine": world["owner"] == _player, "day": world["day"],
		"hour": world["hour"], "max": world["max_players"], "cookie": _yes(world["flags"], "cookie"), "gate": _yes(world["flags"], "gate"),
		"players": _seats(), "online": on, "members": list,
	}


func world_json() -> Dictionary:
	var list: Array = []
	for m: Dictionary in _roster():
		var c: Dictionary = characters[m["character_id"]]
		list.append({"character_id": c["id"], "name": c["name"], "look": c["look"], "online": _seen_since(m, AWAY)})
	return {
		"id": world["id"], "code": world["code"], "name": world["name"], "flags": world["flags"], "hour": world["hour"],
		"day": world["day"], "boss": (world["boss"] as Dictionary).duplicate(), "nodes": (world["nodes"] as Dictionary).duplicate(),
		"dead_mobs": (world["dead_mobs"] as Dictionary).duplicate(), "max": world["max_players"], "now": _text_now(), "members": list,
	}


func _enter() -> Dictionary:
	var id: String = _me["id"]
	var others := 0
	for m: Dictionary in members.values():
		others += 1 if m["character_id"] != id and m["player_id"] != _player and _online(m) else 0
	if others >= SEATS:
		return _refuse("Four players are already in that world")
	var session := _new_id()
	if members.has(id):
		var m: Dictionary = members[id]
		if m["run_cid"] != null and m["run_cid"] == m["session"]:
			_drop_lease(m)
		_put(m, "last_seen", _now)
		_put(m, "left_at", null)
		_put_member(m, "session", session)
	else:
		_put(members, id, {
			"character_id": id, "player_id": _player, "x": null, "z": null, "yaw": 0.0, "dungeon": false, "zone": "over", "flags": {},
			"joined_at": _now, "last_seen": _now, "pos_at": _now, "left_at": null, "session": session,
			"run_zone": null, "run_cid": null, "run_until": null,
			"downed_at": null, "down_x": null, "down_z": null, "down_zone": null, "down_arena": null, "down_bleed": null,
			"down_revived_at": null, "down_revive": null, "engage_at": null, "engage_n": 0,
		})
		_touch(&"member", id)
	_put(_me, "last_world", world["id"])
	_put_char(_me, "updated_at", _now)
	_sync_stats(_me)
	for boss: String in content.bosses:
		if not world["boss"].has(boss):
			_put_boss(boss, _fresh_boss(content.bosses[boss]))
	_tick()
	var m: Dictionary = members[id]
	return {
		"world": world_json(), "character": char_json(id), "session": session,
		"member": {"x": m["x"], "z": m["z"], "yaw": m["yaw"], "zone": m["zone"], "dungeon": m["dungeon"], "flags": m["flags"]},
	}


func _rule_join(a: Dictionary) -> Dictionary:
	var code := ""
	for letter in _text(a, "code").to_upper():
		var at := letter.unicode_at(0)
		if (at >= 48 and at <= 57) or (at >= 65 and at <= 90):
			code += letter
	if world.is_empty() or world["deleted"] or world["code"] != code:
		return _refuse("No world has that code")
	var seated := false
	for m: Dictionary in _roster():
		seated = seated or m["player_id"] == _player
	if not seated and world["owner"] != _player and _seats() >= world["max_players"]:
		return _refuse("That world already has four players")
	return _enter()


func _rule_enter(_a: Dictionary) -> Dictionary:
	if not world.is_empty() and world["deleted"]:
		return _refuse("That world is gone")
	if world.is_empty() or (world["owner"] != _player and not _has_member(_player)):
		return _refuse("Join that world with its code first")
	return _enter()


func _rule_leave(_a: Dictionary) -> Dictionary:
	if members.has(_me["id"]):
		_put(members[_me["id"]], "last_seen", _now - GONE)
		_drop_lease(members[_me["id"]])
	return {}


func _send_away(player: String) -> void:
	for m: Dictionary in members.values():
		if m["player_id"] == player and _is_here(m):
			_put(m, "last_seen", _now - GONE)
			_put_member(m, "left_at", _now)


func _rule_leave_world(_a: Dictionary) -> Dictionary:
	if not world.is_empty() and world["owner"] == _player:
		return _refuse("You made this world: it stays in your list")
	_send_away(_player)
	return _profile()


func _rule_delete_world(_a: Dictionary) -> Dictionary:
	if world.is_empty() or world["owner"] != _player or world["deleted"]:
		return _refuse("Only the world's maker can do that")
	_put_world("deleted", true)
	for m: Dictionary in members.values():
		_put(m, "last_seen", _now - GONE)
		if _is_here(m):
			_put_member(m, "left_at", _now)
	for c: Dictionary in characters.values():
		if c["last_world"] == world["id"]:
			_put_char(c, "last_world", null)
	return _profile()


func _rule_kick(a: Dictionary) -> Dictionary:
	if world.is_empty() or world["owner"] != _player:
		return _refuse("Only the world's maker can do that")
	for m: Dictionary in members.values():
		if _is_here(m) and m["player_id"] != _player and characters[m["character_id"]]["name"] == _text(a, "name"):
			_send_away(m["player_id"])
			return _world_card()
	return _refuse("Nobody by that name")


## Which chapters this realm carries.
func _rule_content(_a: Dictionary) -> Dictionary:
	return {"content": _whole(content.config, "content_version", 2 if content.zones.has("citadel") else 1)}


# ------------------------------------------------------------------ who runs the foes

func _drop_lease(m: Dictionary) -> void:
	_put(m, "run_zone", null)
	_put(m, "run_cid", null)
	_put_member(m, "run_until", null)


## Whether the machine that holds this realm stands in a zone itself: then it runs that zone, without asking.
func _host_runs(zone: String) -> bool:
	if host == "":
		return false
	var h := _member_of(host)
	return not h.is_empty() and _online(h) and h["zone"] == zone


## Who runs a zone's foes now, or null: the host where it stands, elsewhere whoever holds the lease.
func _lease_of(zone: String) -> Variant:
	if _host_runs(zone):
		return {"zone": zone, "cid": _member_of(host)["session"], "ch": host, "ms": LEASE_MS}
	var held: Dictionary = {}
	for m: Dictionary in members.values():
		if _is_here(m) and m["run_zone"] == zone and m["run_until"] > _now and (held.is_empty() or m["run_until"] > held["run_until"]):
			held = m
	if held.is_empty():
		return null
	return {"zone": zone, "cid": held["run_cid"], "ch": held["character_id"], "ms": _ceil_div(int(held["run_until"]) - _now, 1000)}


func _rule_claim_runner(a: Dictionary) -> Dictionary:
	var cid := _text(a, "cid")
	var zone := _text(a, "zone")
	if cid.length() < 4 or cid.length() > 40:
		return _refuse("Bad connection id")
	var m := _my_member()
	if m.is_empty():
		return {}
	if _host_runs(zone):
		return {"granted": _me["id"] == host, "lease": _lease_of(zone)}
	if m["session"] != null and cid != m["session"] and _is_uuid(cid):
		return {"granted": false, "why": "session", "lease": _lease_of(zone)}
	if _yes(a, "release"):
		if m["run_zone"] == zone and m["run_cid"] == cid:
			_drop_lease(m)
		return {"granted": false, "lease": _lease_of(zone)}
	if m["zone"] != zone:
		return {"granted": false, "why": "zone", "lease": _lease_of(zone)}
	var held: Variant = _lease_of(zone)
	if held != null and (held["ch"] != _me["id"] or (held["cid"] != cid and held["ms"] > LEASE_MS - 2500)):
		return {"granted": false, "lease": held}
	_put(m, "run_zone", zone)
	_put(m, "run_cid", cid)
	_put_member(m, "run_until", _now + LEASE_MS * 1000)
	return {"granted": true, "lease": _lease_of(zone)}


static func _is_uuid(text: String) -> bool:
	var parts := text.split("-")
	if parts.size() != 5 or parts[0].length() != 8 or parts[1].length() != 4 or parts[2].length() != 4 or parts[3].length() != 4 or parts[4].length() != 12:
		return false
	return text.replace("-", "").is_valid_hex_number()


func _rule_peer_sessions(_a: Dictionary) -> Dictionary:
	var me: Dictionary = members.get(_me["id"], {})
	if me.is_empty() or not _online(me):
		return _refuse("Not in this world")
	var list: Array = []
	for m: Dictionary in members.values():
		if m["session"] != null and _online(m):
			list.append({"cid": m["session"], "ch": m["character_id"], "ms": _floor_div(int(m["last_seen"]) + AWAY - _now, 1000)})
	return {"sessions": list}


# ------------------------------------------------------------------ the heartbeat

## Health as the character's own game reports it, no higher than time and what was eaten allow.
func _save_health(hp: float, play: int) -> void:
	var v := minf(_me["hp"], _me["max_hp"])
	if not is_nan(hp):
		var at := maxi(_me["last_hp_at"], _now)
		var most := minf(_me["max_hp"], _me["hp"] + _me["hp_heal_overflow"] + 2 * ((at - int(_me["last_hp_at"])) / 1e6))
		v = minf(maxf(hp, 0.0), most)
		_put(_me, "last_hp_at", at)
		_put(_me, "hp_heal_overflow", 0.0)
	_put(_me, "play_seconds", _me["play_seconds"] + clampi(play, 0, 60))
	_put(_me, "updated_at", _now)
	_put_char(_me, "hp", _f4(v))


func shrine_known(flags: Dictionary, shrine: String) -> bool:
	return shrine == "hearthfen" or flags.has("sh_" + shrine) or (shrine == "forest" and flags.has("shrine"))


func _open(flag: Variant) -> bool:
	return flag == null or _yes(world["flags"], flag)


## Whether this world has opened a way on foot to a zone.
func _way_open(zone: String) -> bool:
	var reached: Dictionary = {"over": true}
	var next: Array[String] = ["over"]
	while not next.is_empty():
		for p: Dictionary in content.doors(next.pop_back(), solo):
			if not reached.has(p["to_zone"]) and _open(p["flag"]):
				reached[p["to_zone"]] = true
				next.append(p["to_zone"])
	return reached.has(zone)


## Where somebody with no place yet may wake: the bedroll and the start of the road, a shrine they know, or the front
## door of a dungeon in a zone this world has opened the way to.
func _may_wake(m: Dictionary, zone: String, x: float, z: float) -> bool:
	if zone == "over" and minf(_dist(x, z, ROAD.x, ROAD.y), _dist(x, z, -7.4, -11.9)) < 25:
		return true
	for s: Dictionary in content.shrines.values():
		if s["zone"] == zone and shrine_known(m["flags"], s["id"]) and _dist(x, z, s["x"], s["z"]) < 25:
			return true
	if content.zones[zone]["indoor"]:
		return false
	for p: Dictionary in content.doors(zone, solo):
		if content.zones[p["to_zone"]]["indoor"] and _dist(x, z, p["x"], p["z"]) < p["r"] + 20 and _way_open(zone):
			return true
	return false


## Within a zone a member can only have walked so far since the last save. Changing zone needs an open door near where
## they last stood.
func _may_stand(m: Dictionary, zone: String, x: float, z: float) -> bool:
	if not content.zones.has(zone) or is_nan(x) or is_nan(z):
		return false
	var bounds: Dictionary = content.zones[zone]
	var local := _f4(x - bounds["ox"])
	if local < bounds["min_x"] - 30 or local > bounds["max_x"] + 30 or z < bounds["min_z"] - 30 or z > bounds["max_z"] + 30:
		return false
	if m["x"] == null:
		return _may_wake(m, zone, x, z)
	var dt := maxf(0.2, _age(m))
	if m["zone"] == zone:
		return _dist(x, z, m["x"], m["z"]) <= 9.5 * dt + 8
	for p: Dictionary in content.doors(m["zone"], solo):
		if p["to_zone"] == zone and _dist(m["x"], m["z"], p["x"], p["z"]) < p["r"] + 12 + 9.5 * minf(dt, 6) and _open(p["flag"]):
			return true
	return false


## Every few seconds: saves the place (if it can be true), health and time played, moves the clock on, and answers
## with the world as it stands.
func _rule_heartbeat(a: Dictionary) -> Dictionary:
	if members.has(_me["id"]):
		_tick()
	var m := _my_member()
	if m.is_empty():
		return {}
	var zone := _text(a, "zone") if a.get("zone") != null else ("castle" if _yes(a, "dungeon") else "over")
	var x := _place(a, "x")
	var z := _place(a, "z")
	var ok := _may_stand(m, zone, x, z)
	_put(m, "last_seen", _now)
	if ok:
		var yaw := _place(a, "yaw")
		if not is_nan(yaw):
			_put(m, "yaw", yaw)
		_stand(m, zone, x, z, _now)
	_save_health(_place(a, "hp"), _whole(a, "play", 0))
	if m["run_zone"] != null and m["run_zone"] != m["zone"]:
		_drop_lease(m)
	var on := 0
	for other: Dictionary in members.values():
		on += 1 if _seen_since(other, AWAY) else 0
	return {
		"ok": ok, "zone": m["zone"], "hour": world["hour"], "day": world["day"], "flags": world["flags"],
		"boss": (world["boss"] as Dictionary).duplicate(), "now": _text_now(), "lease": _lease_of(m["zone"]), "online": on,
	}


## Rest at the bedroll mends the character. The clock moves on only when nobody else is about: it belongs to everyone.
func _rule_rest(_a: Dictionary) -> Dictionary:
	var m := _member_of(_me["id"])
	if m.is_empty() or not _online(m):
		return _refuse("Not active in this world")
	if m["zone"] != "over" or m["x"] == null or _dist(m["x"], m["z"], -7.4, -11.9) > 16:
		return _refuse("Your bedroll is in Hearthfen")
	_tick()
	_put(_me, "last_hp_at", _now)
	_put(_me, "hp_heal_overflow", 0.0)
	_put(_me, "updated_at", _now)
	_put_char(_me, "hp", float(_me["max_hp"]))
	for other: Dictionary in members.values():
		if other["player_id"] != _player and other["character_id"] != _me["id"] and _online(other):
			return {"hour": world["hour"], "day": world["day"], "slept": false}
	var hour: float = world["hour"]
	_put_world("hour", _f4(6.6 if hour > 18 or hour < 6 else hour + 2))
	if hour > 18:
		_put_world("day", world["day"] + 1)
	_put(world, "clock_at", _now)
	return {"hour": world["hour"], "day": world["day"], "slept": true}
