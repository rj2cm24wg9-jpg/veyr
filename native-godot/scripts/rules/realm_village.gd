extends "realm_save.gd"
## What the running village needs decided until the game's own foes, great foes and consoles stand in it. None of this is the web
## game's, and only the member whose machine runs the realm may ask. `felled` goes with slices 3 and 7 of GB-GODOT-01, `set_down`
## with GB-GODOT-80.


## "One of the prototype's own foes fell to us": `kind`, a foe the realm has no spawn for, paid as single player pays one of its
## kind; or `boss`, a great foe that fell by its own health and not by boss_hit, paid once for each character.
func _rule_felled(a: Dictionary) -> Dictionary:
	if _runner().is_empty():
		return {}
	return _felled_boss(a) if a.get("boss") != null else _felled_foe(_text(a, "kind"))


func _felled_foe(kind: String) -> Dictionary:
	if not content.mob_xp.has(kind):
		return _refuse("Unknown foe")
	var id: String = _me["id"]
	var drops: Array = []
	var full := 0
	for r: Dictionary in content.loot.get(kind, []):
		if _random() < r["chance"]:
			full += _drop_into(id, r, drops)
	_put(_me, "kills", _me["kills"] + 1)
	_count_kill(_me, kind)
	var xp: int = content.mob_xp[kind]
	var level := _add_xp(_me, xp)
	return {
		"items": _items_json(id), "drops": drops, "full": full, "xp_gained": xp, "level": level, "xp": _me["xp"],
		"crowns": _count(id, "coin_crown"),
	}


func _felled_boss(a: Dictionary) -> Dictionary:
	var def := _boss_def(a)
	if def.is_empty():
		return {}
	var id: String = _me["id"]
	var boss: String = def["id"]
	var due: bool = not grants.get(id, {}).has(boss)
	if due:
		var b: Dictionary = world["boss"].get(boss, _fresh_boss(def)).duplicate()
		var fight := _whole(b, "fight", 1)
		b["hp"] = 0
		b["dead"] = true
		_put_boss(boss, b)
		_set_flag(def["flag"])
		_put(_of_fight(boss_hits, boss, fight), id, {"dmg": b["max"], "first_at": _now, "last_at": _now, "fire_at": null})
		_pay_boss(def, fight)
	var out := {"granted": due and grants.get(id, {}).has(boss), "character": char_json(id)}
	if _waits > 0:
		out["full"] = _waits
	return out


## "The game itself put us here": waking, coming home from a friend's world, being freed from rock. Nobody walked that way, so a
## heartbeat would not believe it.
func _rule_set_down(a: Dictionary) -> Dictionary:
	var m := _runner()
	if m.is_empty():
		return {}
	var zone := _text(a, "zone")
	var x := _place(a, "x")
	var z := _place(a, "z")
	if not _in_zone(zone, x, z):
		return _refuse("There is no such place")
	_put(m, "last_seen", _now)
	_stand(m, zone, x, z, _now)
	return {"zone": zone, "x": m["x"], "z": m["z"]}


## The caller's member row if it is their machine that runs this realm, or none and a refusal.
func _runner() -> Dictionary:
	if host != _me["id"]:
		_refuse("Only the world's own console can say that")
		return {}
	return _my_member()
