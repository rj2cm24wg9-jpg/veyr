extends "realm_boss.gd"
## Quests, personal and party, and the shrines a member travels between.

## Steps a veteran is not sent back for: one of these holding later in the quest passes the step before it too.
const LASTING: Array[String] = ["flag", "boss", "cflag", "level"]


static func _segment_dist(x: float, z: float, x1: float, z1: float, x2: float, z2: float) -> float:
	var dx := x2 - x1
	var dz := z2 - z1
	var long := dx * dx + dz * dz
	var t := clampf(((x - x1) * dx + (z - z1) * dz) / long, 0.0, 1.0) if long != 0 else 0.0
	return _dist(x, z, x1 + t * dx, z1 + t * dz)


## Is a step's condition true right now? `base` is what was already done when the step began.
func _step_met(c: Dictionary, step: Dictionary, base: int) -> bool:
	var id: String = c["id"]
	var m := _member_of(id)
	var n := _whole(step, "n", 1)
	match step["k"]:
		"talk":
			# the caller must be by the ground this person walks; one with none in the data goes unchecked
			if not content.npc_paths.has(step["npc"]):
				return true
			if m.is_empty() or m["x"] == null or not _online(m):
				return false
			for leg: Dictionary in content.npc_paths[step["npc"]]:
				if leg["zone"] == m["zone"] and _segment_dist(m["x"], m["z"], leg["x1"], leg["z1"], leg["x2"], leg["z2"]) <= 2.4 + 8:
					return true
			return false
		"cflag":
			return _yes(c["flags"], step["flag"])
		"have", "give":
			return _count_any(id, step["item"]) >= n
		"kill":
			return _whole(c["kill_counts"], step["kind"], 0) - base >= n
		"reach":
			if m.is_empty() or m["zone"] != step.get("zone"):
				return false
			if step.get("x") == null or step.get("z") == null:
				return true
			var r: float = step["r"] if step.get("r") != null else 10.0
			return m["x"] != null and content.zones.has(m["zone"]) \
					and _dist(m["x"], m["z"], content.zones[m["zone"]]["ox"] + step["x"], step["z"]) <= r + 8
		"flag":
			return _yes(world["flags"], step["flag"])
		"boss":
			var boss: String = step["boss"]
			if grants.get(id, {}).has(boss):
				return true
			# it fell before they came and will not rise again: whoever walks to where it lay may go on
			var def: Dictionary = content.bosses.get(boss, {})
			return not def.is_empty() and _yes(world["flags"], def["flag"]) and not m.is_empty() and m["zone"] == def["zone"] and _online(m)
		"level":
			return level_of(c["xp"]) >= n
	return false


## A step's baseline as it begins: kill steps count from the kills already made.
func _step_base(c: Dictionary, step: Dictionary) -> int:
	return _whole(c["kill_counts"], step["kind"], 0) if step["k"] == "kill" else 0


## The party: everybody else in the world who is about.
func _mates() -> Array:
	var out: Array = []
	for m: Dictionary in members.values():
		if m["character_id"] != _me["id"] and _online(m):
			out.append(characters[m["character_id"]])
	return out


func _has_done(c: Dictionary, quest: String) -> bool:
	return c["quests"].get(quest) is Dictionary and _yes(c["quests"][quest], "done")


func _may_have(c: Dictionary, def: Dictionary) -> bool:
	if c["quests"].has(def["id"]) or level_of(c["xp"]) < _whole(def, "level", 1):
		return false
	for needs: String in def.get("requires", []):
		if not _has_done(c, needs):
			return false
	return true


func _put_quest(c: Dictionary, quest: String, record: Dictionary) -> void:
	_put(c, "updated_at", _now)
	_put_char(c, "quests", _with(c["quests"], quest, record))


func _on_step(c: Dictionary, def: Dictionary, s: int) -> Dictionary:
	return {"s": s, "b": _step_base(c, def["steps"][s]), "done": false}


func _pay_quest(c: Dictionary, def: Dictionary) -> int:
	var rewards_: Dictionary = def.get("rewards", {})
	var gain := maxi(0, _whole(rewards_, "xp", 0))
	_add_xp(c, gain)
	_add_item(c["id"], "coin_crown", _whole(rewards_, "crowns", 0))
	for item: Array in rewards_.get("items", []):
		_earn(c["id"], item[0], item[1] if item.size() > 1 else 1)
	return gain


## "start" takes a quest up; "step" passes the current step once its condition holds, and the last one pays, once. A
## party mission is taken up, and each step passed, for everybody in the party.
func _rule_quest(a: Dictionary) -> Dictionary:
	var quest := _text(a, "quest")
	if not content.quests.has(quest):
		return _refuse("Unknown quest")
	if _my_member().is_empty():
		return {}
	var def: Dictionary = content.quests[quest]
	var party := 0
	var gain := 0
	var warn := false
	match _text(a, "op"):
		"start":
			var level := _whole(def, "level", 1)
			if _me["quests"].has(quest):
				return _refuse("You already have that quest")
			for needs: String in def.get("requires", []):
				if not _has_done(_me, needs):
					return _refuse("Not yet: another quest comes first")
			if level_of(_me["xp"]) < level:
				# the main road only advises a level; side work still asks for it
				if not _yes(def, "main"):
					return _refuse("You need to be level %d for that" % level)
				warn = true
			_put_quest(_me, quest, _on_step(_me, def, 0))
			if _yes(def, "shared"):
				for c: Dictionary in _mates():
					if _may_have(c, def):
						_put_quest(c, quest, _on_step(c, def, 0))
						party += 1
			if def.get("startFlag") is String and def["startFlag"] != "":
				_set_flag(def["startFlag"])
		"step":
			var steps: Array = def["steps"]
			var s := _pass_step(quest, def)
			if s < 0:
				return {}
			var last := s >= steps.size()
			_put_quest(_me, quest, {"s": s, "b": 0, "done": true} if last else _on_step(_me, def, s))
			if last:
				gain = _pay_quest(_me, def)
			if _yes(def, "shared"):
				for c: Dictionary in _mates():
					var theirs: Variant = c["quests"].get(quest)
					if not theirs is Dictionary or _yes(theirs, "done") or _whole(theirs, "s", 0) != s - 1:
						continue
					if last:
						_put_quest(c, quest, {"s": s, "b": 0, "done": true})
						_pay_quest(c, def)
					else:
						var record := _on_step(c, def, s)
						record["at"] = _now_ms()
						_put_quest(c, quest, record)
					party += 1
		_:
			return _refuse("Unknown quest action")
	var id: String = _me["id"]
	var out := {
		"quests": _me["quests"], "items": _items_json(id), "xp": _me["xp"], "xp_gained": gain, "level": level_of(_me["xp"]),
		"crowns": _count(id, "coin_crown"), "done": _has_done(_me, quest), "step": _me["quests"][quest]["s"], "warn": warn,
		"party": party, "character": char_json(id),
	}
	if _waits > 0:
		out["full"] = _waits
	return out


func _now_ms() -> int:
	@warning_ignore("integer_division")
	return (_now + 500) / 1000


## Checks and passes the current step, taking what it asks for. Returns the next step's number, or -1 and a refusal.
func _pass_step(quest: String, def: Dictionary) -> int:
	var steps: Array = def["steps"]
	var mine: Variant = _me["quests"].get(quest)
	var record: Dictionary = mine if mine is Dictionary else {}
	# a step a mate has just passed for this character: a request already on its way was meant for the one before
	if _yes(def, "shared") and _whole(record, "at", 0) > _now_ms() - 3000:
		_refuse("Not yet")
		return -1
	if record.is_empty():
		_refuse("You do not have that quest")
		return -1
	if _yes(record, "done"):
		_refuse("That quest is done")
		return -1
	var s := _whole(record, "s", 0)
	if s >= steps.size():
		return s + 1
	for i in range(s + 1, steps.size()):
		if steps[i]["k"] in LASTING and _step_met(_me, steps[i], 0):
			return s + 1
	var step: Dictionary = steps[s]
	var met := _step_met(_me, step, _whole(record, "b", 0))
	if met and step["k"] == "give":
		met = false
		var n := _whole(step, "n", 1)
		for def_id: String in (step["item"] as String).split("|"):
			if _count(_me["id"], def_id) >= n:
				met = _take_item(_me["id"], def_id, n)
				break
	if not met:
		_refuse("not yet")
		return -1
	return s + 1


## What a member is owed on joining a party, or on hearing its missions moved: every party mission another holds that
## this character may have, at the party's lowest step.
func _rule_quest_sync(_a: Dictionary) -> Dictionary:
	if _my_member().is_empty():
		return {}
	var got: Array = []
	var mates := _mates()
	for quest in content.shared_quests:
		var least := -1
		for c: Dictionary in mates:
			if c["quests"].get(quest) is Dictionary and not _has_done(c, quest):
				var s := _whole(c["quests"][quest], "s", 0)
				least = s if least < 0 else mini(least, s)
		if least >= 0 and _may_have(_me, content.quests[quest]):
			_put_quest(_me, quest, _on_step(_me, content.quests[quest], least))
			got.append(quest)
	return {"got": got, "character": char_json(_me["id"]), "items": _items_json(_me["id"])}


# ------------------------------------------------------------------ shrines

## From any shrine found, standing by it, to any other.
func _rule_travel(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var t: Dictionary = content.shrines.get(_text(a, "shrine"), {})
	if t.is_empty():
		return _refuse("Unknown shrine")
	if not shrine_known(m["flags"], t["id"]):
		return _refuse("You have not found that shrine")
	var by := false
	for s: Dictionary in content.shrines.values():
		by = by or (m["x"] != null and shrine_known(m["flags"], s["id"]) and _near(m, s["zone"], s["x"], s["z"], 6 + 8))
	if not by:
		return _refuse("Travel from a shrine you have found")
	_put(m, "last_seen", _now)
	_stand(m, t["zone"], t["x"], t["z"] + 1.5, _now)
	return {"zone": m["zone"], "x": m["x"], "z": m["z"]}


## Resting at a shrine mends the character, every visit.
func _rule_shrine_rest(a: Dictionary) -> Dictionary:
	var t: Dictionary = content.shrines.get(_text(a, "shrine"), {})
	if t.is_empty():
		return _refuse("Unknown shrine")
	var m := _member_of(_me["id"])
	if m.is_empty() or not _online(m):
		return _refuse("Not active in this world")
	if m["x"] == null or not _near(m, t["zone"], t["x"], t["z"], 6 + 8):
		return _refuse("Too far away")
	_put(_me, "last_hp_at", _now)
	_put(_me, "hp_heal_overflow", 0.0)
	_put(_me, "updated_at", _now)
	_put_char(_me, "hp", float(_me["max_hp"]))
	return {"hp": _me["hp"]}
