extends "realm_gather.gd"
## Foes: who fought one, who may say it fell, and what each fighter gets for it.

const RESPAWN := 150 * SECOND
## What a party of one to four divides a foe's experience by.
const XP_SPLIT: Array[float] = [1.0, 1.6, 2.1, 2.6]


func _near_foe(m: Dictionary, spawn: Dictionary) -> bool:
	return m["x"] != null and (spawn["zone"] == null or m["zone"] == spawn["zone"])


## Dead now: the time it rises again is still ahead, or it never will.
func _is_dead(mob: String) -> bool:
	if not world["dead_mobs"].has(mob):
		return false
	var until: Variant = world["dead_mobs"][mob]
	return until == null or _us(until) > _now


## The life the foe standing now is on: its deaths so far, plus one.
func spawn_gen(mob: String) -> int:
	return int(world["mob_gen"].get(mob, 0)) + 1


## Records a death. Every new one moves the foe on to its next life.
func _record_death(mob: String) -> void:
	var until: Variant = _iso(_now + RESPAWN) if content.spawns[mob]["respawns"] else null
	var dead: Dictionary = world["dead_mobs"]
	if not dead.has(mob) or dead[mob] != until:
		_put(world["mob_gen"], mob, spawn_gen(mob))
	_put(dead, mob, until)
	_touch(&"dead", mob)


func _count_kill(c: Dictionary, kind: String) -> void:
	_put_char(c, "kill_counts", _with(c["kill_counts"], kind, _whole(c["kill_counts"], kind, 0) + 1))


## A foe dies once for each time it rises. The first claim records the death, rolls the drops and pays the killer;
## a later claim gets nothing. It also counts for party members in this land whose party mission asks for this kind
## right now. Personal quests and the main road are never credited by another's claim.
func _rule_loot(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var mob := _text(a, "mob")
	if not content.spawns.has(mob):
		return _refuse("Unknown foe")
	var s: Dictionary = content.spawns[mob]
	# foes chase, so the reach is wide
	if not _near_foe(m, s) or (s["x"] != null and _dist(m["x"], m["z"], s["x"], s["z"]) > 70 + 9.5 * minf(_age(m), 6)):
		return _refuse("That foe is not near you")
	if _is_dead(mob):
		return {
			"items": _items_json(id), "drops": [], "dup": true, "xp_gained": 0, "level": level_of(_me["xp"]),
			"crowns": _count(id, "coin_crown"),
		}
	_record_death(mob)
	var kind: String = s["kind"]
	var drops: Array = []
	var full := 0
	for r: Dictionary in content.loot.get(kind, []):
		if _random() < r["chance"]:
			full += _drop_into(id, r, drops)
	_put(_me, "kills", _me["kills"] + 1)
	_count_kill(_me, kind)
	var shared := 0
	for other: Dictionary in members.values():
		if other["character_id"] != id and other["zone"] == m["zone"] and _online(other):
			var c: Dictionary = characters[other["character_id"]]
			if _party_wants(c, kind):
				_count_kill(c, kind)
				shared += 1
	var xp: int = content.mob_xp.get(kind, 0)
	var level := _add_xp(_me, xp)
	return {
		"shared": shared, "items": _items_json(id), "drops": drops, "full": full, "dup": false, "xp_gained": xp,
		"level": level, "xp": _me["xp"], "crowns": _count(id, "coin_crown"),
	}


## Hands over one drop and notes it. Returns how many did not fit. Where the bag's places are counted those wait, but what
## heals is left behind over its limit as ever: else every fight would lay up more of it.
func _drop_into(id: String, r: Dictionary, drops: Array) -> int:
	var n: int = r["n"]
	if bag_slots > 0 and content.items[r["item"]]["heals"]:
		var waiting := 0
		for def: String in characters[id]["owed"]:
			waiting += characters[id]["owed"][def] if content.items.has(def) and content.items[def]["heals"] else 0
		n = mini(n, maxi(_room_for(id, r["item"]), _heal_room(id) - waiting))
	var got := _earn(id, r["item"], n)
	if got > 0:
		drops.append({"item": r["item"], "n": got})
	return int(r["n"]) - got


func _party_wants(c: Dictionary, kind: String) -> bool:
	for quest in content.shared_quests:
		var q: Variant = c["quests"].get(quest)
		if q is Dictionary and not _yes(q, "done"):
			var steps: Array = content.quests[quest]["steps"]
			var at := _whole(q, "s", 0)
			if at < steps.size() and steps[at]["k"] == "kill" and steps[at].get("kind") == kind:
				return true
	return false


## "I am fighting this foe." Once for each character in each of its lives; a repeat only refreshes the time. At most
## four new ones a second.
func _rule_mob_engage(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var mob := _text(a, "mob")
	var x := _place(a, "x")
	var z := _place(a, "z")
	if not content.spawns.has(mob):
		return _refuse("Unknown foe")
	var s: Dictionary = content.spawns[mob]
	if is_nan(x) or is_nan(z) or not _near_foe(m, s) or _dist(x, z, m["x"], m["z"]) > 9.5 * maxf(_age(m), 0) + 8 \
			or (s["x"] != null and _dist(x, z, s["x"], s["z"]) > 70):
		return _refuse("That foe is not near you")
	var gen := spawn_gen(mob)
	if _is_dead(mob):
		return {"ok": true, "dead": true, "gen": gen}
	var page: Dictionary = engagements.get(mob, {})
	if page.get("gen", 0) == gen and page["by"].has(id):
		_put(page["by"][id], "last_at", _now)
		return {"ok": true, "gen": gen, "new": false}
	if m["engage_at"] == null or _now - int(m["engage_at"]) >= SECOND:
		_put(m, "engage_at", _now)
		_put(m, "engage_n", 1)
	elif m["engage_n"] >= 4:
		return {"ok": false, "limited": true, "gen": gen}
	else:
		_put(m, "engage_n", m["engage_n"] + 1)
	if page.get("gen", 0) != gen:
		page = {"gen": gen, "by": {}}
		_put(engagements, mob, page)
	_put(page["by"], id, {"first_at": _now, "last_at": _now})
	return {"ok": true, "gen": gen, "new": true}


static func _no(why: String) -> Dictionary:
	return {"ok": false, "why": why}


func _runs(zone: String) -> bool:
	var lease: Variant = _lease_of(zone)
	return lease != null and lease["ch"] == _me["id"]


static func _power(level: int) -> float:
	return (100 + 3 * (level - 1)) / 100.0


## "This foe just fell." Only whoever runs the zone's foes may say so; the foe must be alive, somebody must have
## engaged it, and it must not have fallen faster than those who did could manage.
func _rule_mob_killed(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var mob := _text(a, "mob")
	var x := _place(a, "x")
	var z := _place(a, "z")
	if not content.spawns.has(mob):
		return _refuse("Unknown foe")
	var s: Dictionary = content.spawns[mob]
	var zone: String = s["zone"] if s["zone"] != null else m["zone"]
	var gen := spawn_gen(mob)
	if not _runs(zone):
		return _no("lease")
	if is_nan(x) or is_nan(z) or (s["x"] != null and _dist(x, z, s["x"], s["z"]) > 90):
		return _no("far")
	if _is_dead(mob):
		if kills.get(mob, {}).get("gen", 0) == gen - 1:
			return {"ok": true, "dup": true, "gen": gen - 1}
		return _no("dead")
	var page: Dictionary = engagements.get(mob, {})
	var by: Dictionary = page["by"] if page.get("gen", 0) == gen else {}
	if by.is_empty():
		return _no("unengaged")
	var hp: int = content.mob_hp.get(s["kind"], 0)
	if hp > 0:
		var dps := 0.0
		var first := _now
		for id: String in by:
			first = mini(first, by[id]["first_at"])
			var best := 0
			for item: Dictionary in _bag(id).values():
				if item["equipped"] and content.items[item["def"]]["kind"] == "weapon":
					best = maxi(best, content.items[item["def"]]["damage"])
			# generous on purpose: three times for openings and talents, 2.5 swings a second, and 30 of spells
			dps += (best if best > 0 else 4) * _power(level_of(characters[id]["xp"])) * 3.0 * 2.5 + 30
		if (_now - first) / 1e6 < hp / maxf(dps, 1) * 0.7:
			return _no("too_fast")
	_record_death(mob)
	_put(kills, mob, {"gen": gen, "kind": s["kind"], "zone": zone, "x": x, "z": z, "killed_at": _now, "killer": _me["id"], "n": by.size()})
	_cut(rewards, mob)
	return {"ok": true, "gen": gen, "n": by.size()}


## Whether the member stood with the pack a foe fell from: near where it fell, having fought another of its kind
## in the twenty seconds before.
func _fought_beside(m: Dictionary, k: Dictionary, s: Dictionary) -> bool:
	if m["x"] == null or m["pos_at"] <= _now - 30 * SECOND or not _near(m, k["zone"], k["x"], k["z"], 30):
		return false
	for mob: String in engagements:
		var mine: Dictionary = engagements[mob]["by"].get(_me["id"], {})
		if mine.is_empty() or mine["last_at"] < int(k["killed_at"]) - 20 * SECOND:
			continue
		var other: Dictionary = content.spawns[mob]
		if other["zone"] == s["zone"] and (other["x"] == null or s["x"] == null or _dist(other["x"], other["z"], s["x"], s["z"]) <= 30):
			return true
	return false


## "Pay me for the foe that just fell." Once for each character and death; a retry gets the same answer. Experience
## is split by how many fought, materials roll a little rarer each, and the kill counts in full for everyone.
func _rule_mob_reward(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var mob := _text(a, "mob")
	if not content.spawns.has(mob):
		return _refuse("Unknown foe")
	var s: Dictionary = content.spawns[mob]
	var gen := spawn_gen(mob) - 1
	var paid: Dictionary = rewards.get(mob, {})
	if paid.get("gen", -1) == gen and paid["by"].has(id):
		return (paid["by"][id] as Dictionary).duplicate(true)
	var k: Dictionary = kills.get(mob, {})
	if k.get("gen", -1) != gen:
		return _no("not_killed")
	if k["killed_at"] < _now - 30 * SECOND:
		return _no("late")
	var page: Dictionary = engagements.get(mob, {})
	if not (page.get("gen", -1) == gen and page["by"].has(id)) and not _fought_beside(m, k, s):
		return _no("not_eligible")
	var kind: String = s["kind"]
	var n := maxi(k["n"], 1)
	var drops: Array = []
	var full := 0
	for r: Dictionary in content.shared_loot.get(kind, []):
		if _random() < r["chance"] * (maxf(1.0 / n, 0.4) if content.items[r["item"]]["kind"] == "mat" else 1.0):
			full += _drop_into(id, r, drops)
	var xp: int = content.mob_xp.get(kind, 0)
	if xp > 0:
		xp = maxi(1, _rint(xp / XP_SPLIT[mini(n, 4) - 1]))
	_put(_me, "kills", _me["kills"] + 1)
	_count_kill(_me, kind)
	var level := _add_xp(_me, xp)
	var result := {
		"ok": true, "items": _items_json(id), "drops": drops, "full": full, "dup": false, "xp_gained": xp, "level": level,
		"xp": _me["xp"], "crowns": _count(id, "coin_crown"), "n": n, "gen": gen,
	}
	if paid.get("gen", -1) != gen:
		paid = {"gen": gen, "by": {}}
		_put(rewards, mob, paid)
	_put(paid["by"], id, result.duplicate(true))
	return result
