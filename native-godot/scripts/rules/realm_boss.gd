extends "realm_foes.gd"
## The great foes, falling and being pulled up again, and the flags a world, a character and a member carry.

const OATH: Array[String] = ["arm_bk_head", "arm_bk_chest", "arm_bk_hands", "arm_bk_legs", "arm_bk_feet"]
const EDGE_FAMILIES: Array[String] = ["dagger", "sword", "axe", "mace", "spear", "greatsword"]
const FIRST_EDGES: Array[String] = ["wpn_stone_knife", "wpn_copper_sword", "wpn_iron_sword", "wpn_cookie_blade", "wpn_smacko"]
const REVIVE_POOL: Array[int] = [0, 2, 2, 3]
## What a fight is by party size, unless the boss or the realm's settings say otherwise.
const PARTY: Dictionary = {
	"hp": [1.0, 2.0, 3.1, 4.3], "dmg": [1.0, 1.10, 1.20, 1.30], "poise": [1.0, 1.6, 2.2, 2.8], "adds": [0, 1, 2, 3], "revives": [0, 2, 2, 3],
}


# ------------------------------------------------------------------ flags

## Doors, levers and puzzles: only flags with a rule, and only once the rule's foe is dead or the flag before it set.
func _rule_world_flag(a: Dictionary) -> Dictionary:
	if _my_member().is_empty():
		return {}
	var flag := _text(a, "flag")
	if flag == "causeway" or content.boss_flags.has(flag):
		return _refuse("That is not yours to open")
	if not content.flag_rules.has(flag):
		return _refuse("Unknown flag")
	var r: Dictionary = content.flag_rules[flag]
	if r["needs_mob"] != null and not world["dead_mobs"].has(r["needs_mob"]):
		return _refuse("It will not budge while its keeper still stands")
	if r["needs_flag"] != null and not _yes(world["flags"], r["needs_flag"]):
		return _refuse("It does not answer yet")
	_set_flag(flag)
	return world["flags"]


func _rule_char_flag(a: Dictionary) -> Dictionary:
	var flag := _text(a, "flag")
	if flag == "ember":
		var edge := false
		for item: Dictionary in _bag(_me["id"]).values():
			var d: Dictionary = content.items[item["def"]]
			edge = edge or (d["kind"] == "weapon" and (d["family"] in EDGE_FAMILIES or d["id"] in FIRST_EDGES))
		if not edge:
			return _refuse("Tanic wants to see an edge first")
		_put(_me, "mana_max", 30 + 2 * (level_of(_me["xp"]) - 1))
	elif not flag in ["talked", "voss", "ended"]:
		return _refuse("Unknown flag")
	_put(_me, "updated_at", _now)
	_put_char(_me, "flags", _with(_me["flags"], flag, true))
	return char_json(_me["id"])


## A character's own marks in this world: caches opened (once, standing by them), shrines found, and two older ones.
func _rule_member_flag(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var flag := _text(a, "flag")
	if flag != "shrine" and flag != "entered":
		var at: Dictionary = content.shrines.get(flag.substr(3), {}) if flag.begins_with("sh_") else content.cache_spots.get(flag, {})
		if at.is_empty():
			return _refuse("Unknown flag")
		if m["x"] == null or not _near(m, at["zone"], at["x"], at["z"], 6 + 8):
			return _refuse("Too far away")
	var drops: Array = []
	var full := 0
	if not m["flags"].has(flag):
		# a cache is opened once, so it stays shut until all of its healing items fit: nothing in it is lost
		var healing := 0
		for r: Dictionary in content.caches.get(flag, []):
			if content.items[r["item"]]["heals"]:
				healing += r["n"]
		if _heal_room(id) < healing:
			return _refuse(HEAL_FULL)
		var inside: Array = content.caches.get(flag, []).map(func(r: Dictionary) -> Dictionary: return {"def": r["item"], "n": r["n"]})
		if not _places_for(id, inside):
			return _refuse(BAG_FULL)
		for r: Dictionary in content.caches.get(flag, []):
			var got := _earn(id, r["item"], r["n"])
			full += r["n"] - got
			if got > 0:
				drops.append({"item": r["item"], "n": got})
		_put_member(m, "flags", _with(m["flags"], flag, true))
	return {"items": _items_json(id), "drops": drops, "full": full, "flags": m["flags"]}


# ------------------------------------------------------------------ a boss's fight

## The boss a call names (the first one when it names none), or none and a refusal.
func _boss_def(a: Dictionary) -> Dictionary:
	var def: Dictionary = content.bosses.get("cookie" if a.get("boss") == null else _text(a, "boss"), {})
	if def.is_empty():
		_refuse("Unknown foe")
	return def


func _in_arena(m: Dictionary, def: Dictionary) -> bool:
	return _near(m, def["zone"], def["x"], def["z"], def["reach"])


func _boss_json(id: String, hp: int, most: int, dead: bool, dealt: int) -> Dictionary:
	return {"boss": id, "hp": hp, "max": most, "dead": dead, "dealt": dealt}


## A blow on a boss. The realm checks the hitter stands in the arena, prices the blow by weapon and level, spaces the
## blows out, and on the last one marks the world and pays everyone who fought or stood there, once.
func _rule_boss_hit(a: Dictionary) -> Dictionary:
	var def := _boss_def(a)
	if def.is_empty():
		return {}
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var boss: String = def["id"]
	if m["x"] == null or m["last_seen"] < _now - 20 * SECOND or not _in_arena(m, def):
		return _refuse(def["name"] + " is not within reach")
	var b: Dictionary = world["boss"].get(boss, {})
	if b.is_empty():
		b = _fresh_boss(def)
	var hp: int = b["hp"]
	var most: int = b["max"]
	var fight := _whole(b, "fight", 1)
	var fire := _yes(a, "fire")
	var heavy := _yes(a, "heavy")
	var perched := _yes(a, "perched")
	var dead := _yes(b, "dead")
	var mine: Dictionary = _fight_page(boss_hits, boss, fight).get(id, {})
	if fire:
		if _me["mana_max"] <= 0:
			return _refuse("You do not know Ember")
		if not mine.is_empty() and mine["fire_at"] != null and mine["fire_at"] > _now - 900000:
			var early := _boss_json(boss, hp, most, dead, 0)
			early["throttled"] = true
			return early
	if dead:
		var over := _boss_json(boss, 0, most, true, 0)
		over["granted"] = grants.get(id, {}).has(boss)
		return over
	if not mine.is_empty() and mine["last_at"] > _now - 250000:
		var early := _boss_json(boss, hp, most, false, 0)
		early["throttled"] = true
		return early
	var power := _power(level_of(_me["xp"]))
	var dmg := 21 * power
	if not fire:
		var weapon := _worn(id, "main")
		var d: Dictionary = content.items[weapon["def"] if not weapon.is_empty() else "wpn_fists"]
		var better: float = content.mods[weapon["mod"]]["dmg"] if not weapon.is_empty() and weapon["mod"] != null else 0.0
		dmg = d["damage"] * power * (1.6 if heavy else 1.0) * (0.92 + _random() * 0.16) * (1 + better)
		if heavy and _yes(a, "behind") and not perched:
			dmg *= 1.3
		if perched:
			dmg *= 0.5
	if _yes(a, "dizzy"):
		dmg *= 1.3
	# the Black Knight's Oath: all five pieces worn
	var worn := 0
	for item: Dictionary in _bag(id).values():
		worn += 1 if item["equipped"] and item["def"] in OATH else 0
	if worn == OATH.size():
		dmg *= 1.15
	var dealt := maxi(1, _rint(dmg))
	hp = maxi(0, hp - dealt)
	var hits := _of_fight(boss_hits, boss, fight)
	_put(hits, id, {
		"dmg": mine.get("dmg", 0) + dealt, "first_at": mine.get("first_at", _now), "last_at": _now,
		"fire_at": _now if fire else mine.get("fire_at"),
	})
	b = b.duplicate()
	b["hp"] = hp
	b["dead"] = hp <= 0
	_put_boss(boss, b)
	var out := _boss_json(boss, hp, most, hp <= 0, dealt)
	out["granted"] = false
	if hp <= 0:
		_set_flag(def["flag"])
		_pay_boss(def, fight)
		out["granted"] = grants.get(id, {}).has(boss)
		out["character"] = char_json(id)
		if _waits > 0:
			out["full"] = _waits
	return out


## Pays a boss's fall, once for each character: the rewards, the experience, the crowns and the boss's own mark.
func _pay_boss(def: Dictionary, fight: int) -> void:
	var boss: String = def["id"]
	var hits := _fight_page(boss_hits, boss, fight)
	var paid: Dictionary = {}
	for id: String in hits:
		paid[id] = true
	for m: Dictionary in members.values():
		if _is_here(m) and m["x"] != null and _seen_since(m, 60 * SECOND) and _in_arena(m, def):
			paid[m["character_id"]] = true
	for id: String in paid:
		if not characters.has(id) or grants.get(id, {}).has(boss):
			continue
		if world["boss_elig"] == "fight" and not _earned(boss, fight, id):
			continue
		if not grants.has(id):
			_put(grants, id, {})
		_put(grants[id], boss, _now)
		var c: Dictionary = characters[id]
		for reward: Array in def["rewards"]:
			_earn(id, reward[0], reward[1])
		_add_xp(c, def["xp"])
		_add_item(id, "coin_crown", def["crowns"])
		_put(c, "updated_at", _now)
		_put_char(c, "flags", _with(c["flags"], boss, true))


## The strict rule: there for at least half of the fight, and a fair part of the damage.
func _earned(boss: String, fight: int, id: String) -> bool:
	var hits := _fight_page(boss_hits, boss, fight)
	if not hits.has(id):
		return false
	var first := _now
	for hit: Dictionary in hits.values():
		first = mini(first, hit["first_at"])
	var b: Dictionary = world["boss"][boss]
	var roster: Array = b.get("roster", [])
	var n := mini(4, maxi(1, maxi(roster.size(), hits.size())))
	if hits[id]["dmg"] < maxf(0.03, 0.35 / n) * maxf(b["max"], 1):
		return false
	var there: Dictionary = _fight_page(presence, boss, fight).get(id, {})
	var secs: float = there["secs"] + clampf((_now - int(there["last_at"])) / 1e6, 0, 10) if not there.is_empty() else 0.0
	return secs >= 0.5 * maxf((_now - first) / 1e6, 0)


## A fight starts over at full health when everyone has fallen or left. Health grows with those standing in the arena.
func _rule_boss_reset(a: Dictionary) -> Dictionary:
	var def := _boss_def(a)
	if def.is_empty() or _my_member().is_empty():
		return {}
	var boss: String = def["id"]
	var b: Dictionary = world["boss"].get(boss, {})
	if b.is_empty():
		b = _fresh_boss(def)
		b["fight"] = 0
	var fought := false
	for hit: Dictionary in boss_hits.get(boss, {}).get("by", {}).values():
		fought = fought or hit["last_at"] > _now - 15 * SECOND
	# a fight still being fought is not reset: somebody with an old picture of it may ask
	if _yes(b, "dead") or fought:
		return (world["boss"] as Dictionary).duplicate()
	var roster: Array = []
	for m: Dictionary in members.values():
		if _is_here(m) and m["x"] != null and _seen_since(m, 20 * SECOND) and _in_arena(m, def):
			roster.append({"character": m["character_id"], "zone": m["zone"], "x": m["x"], "z": m["z"], "last_seen": _iso(m["last_seen"])})
	var n := clampi(roster.size(), 1, 4)
	var most := _round_up(def["hp"] * (1 + def["scale"] * (n - 1)))
	b = b.duplicate()
	b.erase("stagger_at")
	b.erase("parry_at")
	b["fight"] = _whole(b, "fight", 0) + 1
	b["dead"] = false
	b["roster"] = roster
	if world["boss_elig"] == "fight":
		# the party is who has joined from inside the arena in the last ten seconds, and its size is locked
		var party: Array = _party_here(def)
		n = clampi(party.size(), 1, 4)
		most = _round_up(def["hp"] * _party(def, "hp", n))
		b.merge({"n_locked": n, "dmg": _party(def, "dmg", n), "lock_at": _now / 1e6, "low_since": null, "downscaled": false}, true)
		for e: Dictionary in party:
			_put(e, "counted_fight", b["fight"])
	b["hp"] = most
	b["max"] = most
	_put_boss(boss, b)
	return (world["boss"] as Dictionary).duplicate()


## From now on this world runs its fights by the party that joined them, and pays only those who fought.
func _rule_boss_rules(_a: Dictionary) -> Dictionary:
	if _my_member().is_empty():
		return {}
	if world["boss_elig"] != "fight":
		_put_world("boss_elig", "fight")
	return {"rule": "fight"}


# ------------------------------------------------------------------ fights by party

func _party(def: Dictionary, what: String, n: int) -> float:
	var table: Variant = def["party"] if def["party"] != null else content.setting("party")
	if table is Dictionary and table.get(what) is Array and table[what].size() >= n:
		return table[what][n - 1]
	return PARTY[what][n - 1]


## In the arena by their saved place, and heard from in the last ten seconds.
func _enc_here(m: Dictionary, def: Dictionary) -> bool:
	return _is_here(m) and m["x"] != null and _seen_since(m, 10 * SECOND) and _in_arena(m, def)


## The encounter records of those who joined in the last ten seconds and are still there.
func _party_here(def: Dictionary) -> Array:
	var out: Array = []
	var joined: Dictionary = encounters.get(def["id"], {})
	for id: String in joined:
		if joined[id]["last_at"] > _now - 10 * SECOND and members.has(id) and _enc_here(members[id], def):
			out.append(joined[id])
	return out


## "I am inside this boss's arena." In a fight's first twenty seconds somebody new makes it one larger; after that its
## size is frozen, and comes down by one, once, if too few stay for half a minute.
func _rule_encounter_join(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var def := _boss_def(a)
	if def.is_empty():
		return {}
	var x := _place(a, "x")
	var z := _place(a, "z")
	if not _could_be_at(m, x, z):
		return _refuse("You are not where you say")
	var boss: String = def["id"]
	var b: Dictionary = world["boss"].get(boss, {})
	if world["boss_elig"] != "fight":
		return _no("rules")
	if _yes(b, "dead"):
		return _no("dead")
	if m["zone"] != def["zone"] or _dist(x, z, def["x"], def["z"]) > def["reach"]:
		return _no("away")
	if not encounters.has(boss):
		_put(encounters, boss, {})
	if not encounters[boss].has(id):
		_put(encounters[boss], id, {"joined_at": _now, "last_at": _now, "counted_fight": null})
	var me: Dictionary = encounters[boss][id]
	_put(me, "last_at", _now)
	if not b.has("n_locked"):
		return {"ok": true, "locked": false}
	var fight := _whole(b, "fight", 0)
	var n: int = b["n_locked"]
	var size := n
	var age: float = _now / 1e6 - (b["lock_at"] if b.get("lock_at") != null else 0.0)
	var counted := false
	var next := b.duplicate()
	if me["counted_fight"] != fight and age <= 20:
		if n < 4:
			size = n + 1
			counted = true
		_put(me, "counted_fight", fight)
	if not counted and age > 20 and n > 1 and not _yes(b, "downscaled"):
		var still := 0
		for e: Dictionary in _party_here(def):
			still += 1 if e["counted_fight"] == fight else 0
		if still >= n - 1:
			next["low_since"] = null
		elif b.get("low_since") == null:
			next["low_since"] = _now / 1e6
		elif _now / 1e6 - b["low_since"] >= 30:
			size = n - 1
			next["downscaled"] = true
			next["low_since"] = null
	if size != n:
		var most := _round_up(def["hp"] * _party(def, "hp", size))
		next["hp"] = maxi(1, _round_up(float(b["hp"]) * most / maxi(b["max"], 1)))
		next["max"] = most
		next["n_locked"] = size
		next["dmg"] = _party(def, "dmg", size)
	if next != b:
		_put_boss(boss, next)
	return {
		"ok": true, "locked": true, "n_locked": size, "max": next["max"], "hp": next["hp"], "fight": fight, "counted": counted,
		"frozen": age > 20, "boss": next,
	}


## A place the member could have walked to since the last saved one.
func _could_be_at(m: Dictionary, x: float, z: float) -> bool:
	return not is_nan(x) and not is_nan(z) and m["x"] != null and _dist(x, z, m["x"], m["z"]) <= 9.5 * maxf(_age(m), 0) + 8


## Whoever runs the zone asks before a parry staggers a boss: at most once in eight seconds, whoever parried.
func _rule_parry(a: Dictionary) -> Dictionary:
	if _my_member().is_empty():
		return {}
	var def := _boss_def(a)
	if def.is_empty():
		return {}
	var boss: String = def["id"]
	if not _runs(def["zone"]):
		return _denied("lease")
	var b: Dictionary = world["boss"].get(boss, {})
	if b.is_empty() or _yes(b, "dead") or b["hp"] <= 0:
		return _denied("dead")
	var by := _member_of(_text(a, "by"))
	if by.is_empty() or not _enc_here(by, def):
		return _denied("away")
	var age := _whole(a, "age", -1 if a.has("age") else 0)
	if age < 0 or age > 1500:
		return _denied("window")
	var at := _now / 1e6
	if b.has("parry_at") and at - b["parry_at"] < 0.3:
		return _denied("rate")
	b = _with(b, "parry_at", at)
	if b.has("stagger_at") and at - b["stagger_at"] < 8:
		_put_boss(boss, b)
		var no := _denied("immune")
		no["immune_s"] = _tenths(8 - (at - b["stagger_at"]))
		return no
	b["stagger_at"] = at
	_put_boss(boss, b)
	return {"ok": true, "granted": true, "immune_s": 8}


static func _denied(why: String) -> Dictionary:
	return {"ok": true, "granted": false, "why": why}


# ------------------------------------------------------------------ falling, and being pulled up

## The boss whose live fight a place is inside, if any: the arena's rules hold there.
func _arena_at(zone: String, x: float, z: float) -> Variant:
	for def: Dictionary in content.bosses_by_zone.get(zone, []):
		if _dist(x, z, def["x"], def["z"]) <= def["reach"] and _live_fight(def["id"]) >= 0:
			return def["id"]
	return null


## "I am down." Only with somebody else about: alone, death is death. Bleeding out takes 30 seconds, 20 in a boss's
## arena, and half that for a second fall within a minute.
func _rule_down(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var x := _place(a, "x")
	var z := _place(a, "z")
	if not _could_be_at(m, x, z):
		return _refuse("You are not where you say")
	if _is_downed(m):
		return {"ok": true, "already": true, "bleed_left": _tenths(m["down_bleed"] - (_now - int(m["downed_at"])) / 1e6)}
	var alone := true
	for other: Dictionary in members.values():
		alone = alone and (other["character_id"] == _me["id"] or not _online(other))
	if alone:
		return _no("solo")
	var arena: Variant = _arena_at(m["zone"], x, z)
	var bleed := 30.0 if arena == null else 20.0
	if m["downed_at"] != null and _now - int(m["downed_at"]) < 60 * SECOND:
		bleed /= 2
	_put(m, "down_x", x)
	_put(m, "down_z", z)
	_put(m, "down_zone", m["zone"])
	_put(m, "down_arena", arena)
	_put(m, "down_bleed", bleed)
	_put(m, "down_revived_at", null)
	_put(m, "down_revive", null)
	_put_member(m, "downed_at", _now)
	return {"ok": true, "bleed": bleed, "arena": arena}


func _is_open(r: Dictionary) -> bool:
	return r["finished_at"] == null and r["cancelled_at"] == null


func _within_reach(rescuer: Dictionary, fallen: Dictionary) -> bool:
	return rescuer["x"] != null and _near(rescuer, fallen["down_zone"], fallen["down_x"], fallen["down_z"], 3.0)


## "I am kneeling by them to pull them up." One rescuer at a time, not the same two again within a minute, and in an
## arena only while the fight's shared pool of rescues lasts.
func _rule_revive_start(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var target := _text(a, "target")
	if target == id:
		return _no("self")
	var t := _member_of(target)
	if t.is_empty():
		return _refuse("Not in this world")
	if _is_downed(m):
		return _no("downed")
	if not _is_downed(t):
		return _no("not_downed")
	if m["last_seen"] < _now - 20 * SECOND or not _within_reach(m, t):
		return _no("far")
	var arena: Variant = t["down_arena"]
	var again := (60 if arena == null else 45) * SECOND
	for r: Dictionary in rescues["list"]:
		if r["rescuer"] == id and r["target"] == target and r["finished_at"] != null and r["finished_at"] > _now - again:
			return _no("cooldown")
	for r: Dictionary in rescues["list"]:
		if r["target"] == target and r["down_at"] == t["downed_at"] and r["rescuer"] != id and _is_open(r) and r["started_at"] > _now - 8 * SECOND:
			return _no("busy")
	if arena != null:
		var b: Dictionary = world["boss"].get(arena, {})
		var roster: Array = b.get("roster", [null])
		var pool := REVIVE_POOL[clampi(_whole(b, "n_locked", roster.size()), 1, 4) - 1]
		if _fight_page(revive_use, arena, _whole(b, "fight", 1)).get("used", 0) >= pool:
			return _no("pool")
	var kept: Array = []
	for r: Dictionary in rescues["list"]:
		if r["rescuer"] == id and _is_open(r):
			_put(r, "cancelled_at", _now)
		# an attempt that ended more than a minute ago has nothing left to say
		if _is_open(r) or maxi(r["finished_at"] if r["finished_at"] != null else 0, r["cancelled_at"] if r["cancelled_at"] != null else 0) > _now - 60 * SECOND:
			kept.append(r)
	var need := 3.0 if arena == null else 4.0
	var attempt := _new_id()
	kept.append({
		"id": attempt, "rescuer": id, "target": target, "down_at": t["downed_at"], "arena": arena, "need_s": need,
		"started_at": _now, "finished_at": null, "cancelled_at": null,
	})
	_put(rescues, "list", kept)
	return {"ok": true, "need": need, "attempt": attempt}


## "I knelt the whole time." Stands the fallen up with some health, spends the fight's rescue, and leaves them the
## terms to read.
func _rule_revive_finish(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var target := _text(a, "target")
	var r: Dictionary = {}
	for e: Dictionary in rescues["list"]:
		if e["rescuer"] == id and e["target"] == target and _is_open(e) and (r.is_empty() or e["started_at"] > r["started_at"]):
			r = e
	if r.is_empty():
		return _no("no_attempt")
	if (_now - int(r["started_at"])) / 1e6 < r["need_s"]:
		return _no("too_soon")
	var t := _member_of(target)
	if t.is_empty() or not _is_downed(t) or t["downed_at"] != r["down_at"]:
		_put(r, "cancelled_at", _now)
		return _no("gone")
	if _is_downed(m) or not _within_reach(m, t):
		_put(r, "cancelled_at", _now)
		return _no("moved")
	var arena: Variant = r["arena"]
	if arena != null:
		var used := _of_fight(revive_use, arena, _whole(world["boss"].get(arena, {}), "fight", 1))
		_put(used, "used", used.get("used", 0) + 1)
	var part := 0.30 if arena == null else 0.25
	var terms := {
		"token": _new_id(), "hp_frac": part, "iframe": 2.0 if arena == null else 1.5, "shaken_s": 10 if arena == null else 15,
		"by": id, "arena": arena,
	}
	_put(r, "finished_at", _now)
	_put(t, "down_revive", terms)
	_put_member(t, "down_revived_at", _now)
	var c: Dictionary = characters[target]
	_put(c, "last_hp_at", _now)
	_put(c, "hp_heal_overflow", 0.0)
	_put(c, "updated_at", _now)
	_put_char(c, "hp", float(maxi(1, _rint(c["max_hp"] * part))))
	var out := terms.duplicate()
	out["ok"] = true
	return out


## "I was hit" or "I let go". The rescuer ends their own attempt; whoever runs the zone may end it for them.
func _rule_revive_cancel(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var who: String = _me["id"] if a.get("rescuer") == null else _text(a, "rescuer")
	if who != _me["id"] and not _runs(m["zone"]):
		return _no("lease")
	var n := 0
	for r: Dictionary in rescues["list"]:
		if r["rescuer"] == who and r["target"] == _text(a, "target") and _is_open(r):
			_put(r, "cancelled_at", _now)
			n += 1
	return {"ok": true, "cancelled": n}


## What a downed player asks while they lie there: still down, pulled up (and on what terms), or bled out.
func _rule_down_status(_a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	if m["downed_at"] == null:
		return {"state": "up"}
	if m["down_revived_at"] != null and m["down_revived_at"] >= m["downed_at"]:
		var out := {"state": "revived"}
		out.merge(m["down_revive"] if m["down_revive"] != null else {})
		return out
	var left: float = m["down_bleed"] - (_now - int(m["downed_at"])) / 1e6
	if left <= 0:
		return {"state": "bled_out"}
	var by: Variant = null
	var since := _now - 8 * SECOND
	for r: Dictionary in rescues["list"]:
		if r["target"] == _me["id"] and r["down_at"] == m["downed_at"] and _is_open(r) and r["started_at"] > since:
			by = r["rescuer"]
			since = r["started_at"]
	return {"state": "down", "bleed_left": _tenths(left), "rescuer": by}


## You wake somewhere else: the next heartbeat must be at a place you can wake.
func _rule_died(_a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	_put(m, "x", null)
	_put_member(m, "z", null)
	_put(_me, "deaths", _me["deaths"] + 1)
	_put(_me, "last_hp_at", _now)
	_put(_me, "hp_heal_overflow", 0.0)
	_put(_me, "updated_at", _now)
	_put_char(_me, "hp", float(_me["max_hp"]))
	return char_json(_me["id"])
