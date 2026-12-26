extends "realm_quest.gd"
## Trading between players, and what lies on the ground. A trade is one record both sides see: any change to an offer
## clears both acceptances, and an acceptance names the version it saw. The items move all together or not at all.

const TRADE_LASTS := 120 * SECOND
const GRACE := 30 * SECOND

## Whether players may trade and drop. The web game keeps it off until its realm is told otherwise.
var trading := _yes(content.config, "trading")


func _trading_closed() -> bool:
	if not trading:
		_refuse("Trading is not open yet")
	return not trading


## Why two members may not trade right now, or "" when they may.
func _trade_blocker(a: String, b: String) -> String:
	var p := _member_of(a)
	var q := _member_of(b)
	if p.is_empty() or q.is_empty():
		return "gone"
	if p["last_seen"] < _now - AWAY or q["last_seen"] < _now - AWAY:
		return "away"
	if _is_downed(p) or _is_downed(q):
		return "downed"
	if p["x"] == null or q["x"] == null or not _near(p, q["zone"], q["x"], q["z"], 14):
		return "far"
	return ""


## One side's offer against what that character holds now: [{uid, n}] in, the same with def and mod out.
func _check_offer(id: String, offer: Variant) -> Array:
	var out: Array = []
	if not offer is Array:
		_refuse("Bad offer")
		return out
	if offer.size() > 8:
		_refuse("A trade holds at most 8 stacks a side")
		return out
	var seen: Dictionary = {}
	for e: Variant in offer:
		var n := -1
		if e is Dictionary and e.get("uid") is String and _is_number(e, "n") and float(e["n"]) == floorf(e["n"]) and e["n"] < 1000000:
			n = int(e["n"])
		if n < 0 or seen.has(e["uid"]):
			_refuse("Bad offer")
			return out
		var uid: String = e["uid"]
		seen[uid] = true
		var item: Dictionary = _bag(id).get(uid, {})
		if item.is_empty() or n < 1 or n > item["count"]:
			_refuse("You do not have that")
			return out
		var d: Dictionary = content.items[item["def"]]
		if d["soulbound"] or d["kind"] == "key":
			_refuse(d["name"] + " cannot change hands")
			return out
		if item["equipped"]:
			_refuse("Take %s off first" % d["name"])
			return out
		out.append({"uid": uid, "n": n, "def": item["def"], "mod": item["mod"]})
	return out


## Hands items over with their enchantment: a plain stack merges as any gain does, an enchanted piece stays its own.
func _hand(id: String, def: String, n: int, mod: Variant) -> void:
	if mod == null:
		if _put_item(id, def, n) != n:
			_refuse("Could not hand that over")
		return
	_new_stack(id, def, n)
	_put(_bag(id)["i" + str(characters[id]["seq"])], "mod", mod)


func _trade_json(x: Dictionary) -> Dictionary:
	var mine := "a" if x["a"] == _me["id"] else "b"
	var other := "b" if mine == "a" else "a"
	return {
		"id": x["id"], "state": "expired" if x["state"] == "open" and x["expires_at"] < _now else x["state"], "why": x["why"],
		"version": x["version"], "with": x[other], "with_name": characters[x[other]]["name"], "opened_by_me": mine == "a",
		"mine": x["offer_" + mine], "theirs": x["offer_" + other], "my_ok": x["ok_" + mine], "their_ok": x["ok_" + other],
		"expires_in": maxi(0, _round_up(maxf(0, (int(x["expires_at"]) - _now) / 1e6))),
	}


func _end_trade(x: Dictionary, state: String, why: Variant) -> void:
	_put(x, "state", state)
	if why != null:
		_put(x, "why", why)
	if state == "cancelled":
		_put(x, "ok_a", false)
		_put(x, "ok_b", false)
	_put(x, "updated_at", _now)
	_touch(&"exchange", x["id"])


## The caller's trade by its id, lapsed if its time is up; or none and a refusal.
func _my_trade(a: Dictionary) -> Dictionary:
	var x: Dictionary = exchanges.get(_text(a, "xchg"), {})
	if x.is_empty() or not _me["id"] in [x["a"], x["b"]]:
		_refuse("No such trade")
		return {}
	if x["state"] == "open" and x["expires_at"] < _now:
		_end_trade(x, "expired", "time")
	return x


func _open_trade_of(id: String) -> Dictionary:
	for x: Dictionary in exchanges.values():
		if x["state"] == "open" and (x["a"] == id or x["b"] == id):
			return x
	return {}


## Asks another player in reach to trade.
func _rule_xchg_open(a: Dictionary) -> Dictionary:
	if _my_member().is_empty() or _trading_closed():
		return {}
	var id: String = _me["id"]
	var target := _text(a, "target")
	if target == id or not characters.has(target) or characters[target]["deleted"]:
		return _refuse("Pick another player")
	match _trade_blocker(id, target):
		"": pass
		"far": return _refuse("Stand closer to trade")
		"downed": return _refuse("Not while one of you is down")
		_: return _refuse("They are not here")
	var asked := 0
	for key: String in exchanges.keys():
		var x: Dictionary = exchanges[key]
		if x["state"] == "open" and x["expires_at"] < _now and (x["a"] in [id, target] or x["b"] in [id, target]):
			_end_trade(x, "expired", "time")
		asked += 1 if x["a"] == id and x["created_at"] > _now - 60 * SECOND else 0
		if x["updated_at"] < _now - 3600 * SECOND:
			_cut(exchanges, key)
	if not _open_trade_of(id).is_empty():
		return _refuse("You are already trading")
	if not _open_trade_of(target).is_empty():
		return _refuse("They are already trading")
	if asked >= 6:
		return _refuse("Too many trade requests, wait a moment")
	var x := {
		"id": _new_id(), "a": id, "b": target, "offer_a": [], "offer_b": [], "version": 1, "ok_a": false, "ok_b": false,
		"state": "open", "why": null, "created_at": _now, "updated_at": _now, "expires_at": _now + TRADE_LASTS,
	}
	_put(exchanges, x["id"], x)
	_touch(&"exchange", x["id"])
	return {"ok": true, "trade": _trade_json(x)}


## Sets everything the caller offers, in place of what it offered before.
func _rule_xchg_offer(a: Dictionary) -> Dictionary:
	if _my_member().is_empty() or _trading_closed():
		return {}
	var x := _my_trade(a)
	if x.is_empty():
		return {}
	if x["state"] != "open":
		return {"ok": false, "trade": _trade_json(x)}
	if x["version"] >= 200:
		_put(x, "state", "cancelled")
		_put(x, "why", "changes")
		_touch(&"exchange", x["id"])
		return {"ok": false, "trade": _trade_json(x)}
	var offer := _check_offer(_me["id"], a.get("offer"))
	if _refusal != "":
		return {}
	_put(x, "offer_a" if x["a"] == _me["id"] else "offer_b", offer)
	_put(x, "version", x["version"] + 1)
	_put(x, "ok_a", false)
	_put(x, "ok_b", false)
	_put(x, "updated_at", _now)
	_put(x, "expires_at", _now + TRADE_LASTS)
	_touch(&"exchange", x["id"])
	return {"ok": true, "trade": _trade_json(x)}


static func _healing(items: Dictionary, offer: Array) -> int:
	var n := 0
	for e: Dictionary in offer:
		n += e["n"] if items[e["def"]]["heals"] else 0
	return n


## Why the trade both sides have accepted cannot be made after all, or "".
func _trade_problem(x: Dictionary) -> String:
	var why := _trade_blocker(x["a"], x["b"])
	if why != "":
		return why
	for side: String in ["a", "b"]:
		var now_offered := _check_offer(x[side], x["offer_" + side])
		if _refusal != "" or now_offered != x["offer_" + side]:
			_refusal = ""
			return "items"
	# the healing limit, for each receiver, counting what they hand away
	var from_a := _healing(content.items, x["offer_a"])
	var from_b := _healing(content.items, x["offer_b"])
	if (from_a > 0 and _heal_count(x["b"]) - from_b + from_a > HEAL_CAP) or (from_b > 0 and _heal_count(x["a"]) - from_a + from_b > HEAL_CAP):
		return "full"
	if not _places_for(x["a"], x["offer_b"], x["offer_a"]) or not _places_for(x["b"], x["offer_a"], x["offer_b"]):
		return "full"
	return ""


func _held_by(ids: Array) -> Dictionary:
	var out: Dictionary = {}
	for id: String in ids:
		for item: Dictionary in _bag(id).values():
			out[item["def"]] = out.get(item["def"], 0) + item["count"]
	return out


## Accepts the trade as the caller saw it. When both have accepted the same version the items move.
func _rule_xchg_accept(a: Dictionary) -> Dictionary:
	if _my_member().is_empty() or _trading_closed():
		return {}
	var x := _my_trade(a)
	if x.is_empty():
		return {}
	var id: String = _me["id"]
	if x["state"] != "open":
		return {"ok": x["state"] == "done", "trade": _trade_json(x), "items": _items_json(id)}
	if _whole(a, "version", -1) != x["version"]:
		return {"ok": false, "why": "changed", "trade": _trade_json(x)}
	_put(x, "ok_a" if x["a"] == id else "ok_b", true)
	_put(x, "updated_at", _now)
	_touch(&"exchange", x["id"])
	if not (x["ok_a"] and x["ok_b"]):
		return {"ok": true, "trade": _trade_json(x)}
	var why := _trade_problem(x)
	if why != "":
		_end_trade(x, "cancelled", why)
		return {"ok": false, "why": why, "trade": _trade_json(x), "items": _items_json(id)}
	var sides := [x["a"], x["b"]]
	var before := _held_by(sides)
	for e: Dictionary in x["offer_a"]:
		_take_item(x["a"], e["def"], e["n"], e["uid"])
	for e: Dictionary in x["offer_b"]:
		_take_item(x["b"], e["def"], e["n"], e["uid"])
	for e: Dictionary in x["offer_a"]:
		_hand(x["b"], e["def"], e["n"], e["mod"])
	for e: Dictionary in x["offer_b"]:
		_hand(x["a"], e["def"], e["n"], e["mod"])
	# nothing made, nothing lost: a mismatch undoes the whole call
	if _held_by(sides) != before:
		return _refuse("Trade did not balance")
	_end_trade(x, "done", null)
	return {"ok": true, "trade": _trade_json(x), "items": _items_json(id)}


func _rule_xchg_cancel(a: Dictionary) -> Dictionary:
	var x := _my_trade(a)
	if x.is_empty():
		return {}
	if x["state"] == "open":
		_end_trade(x, "cancelled", "cancelled")
	return {"ok": true, "trade": _trade_json(x)}


## The caller's open trade, or the one named, to learn how it ended.
func _rule_xchg_status(a: Dictionary) -> Dictionary:
	if _my_member().is_empty():
		return {}
	var x: Dictionary = {}
	if a.get("xchg") != null:
		x = exchanges.get(_text(a, "xchg"), {})
		if not x.is_empty() and not _me["id"] in [x["a"], x["b"]]:
			x = {}
	else:
		x = _open_trade_of(_me["id"])
		if not x.is_empty() and x["expires_at"] < _now:
			x = {}
	return {"on": trading, "trade": null if x.is_empty() else _trade_json(x)}


# ------------------------------------------------------------------ the ground

func _lies(g: Dictionary) -> bool:
	return g["claimed_at"] == null and g["expires_at"] >= _now


## Puts some of one stack on the ground where the realm last saw the caller.
func _rule_drop(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty() or _trading_closed():
		return {}
	if m["x"] == null:
		return _refuse("You are not in the world yet")
	if _is_downed(m):
		return _refuse("Not while you are down")
	var id: String = _me["id"]
	var n := _whole(a, "n", 0)
	if a.get("uid") == null or n < 1 or n > 999999:
		return _refuse("You do not have that")
	var offer := _check_offer(id, [{"uid": _text(a, "uid"), "n": n}])
	if _refusal != "":
		return {}
	var mine := 0
	var all := 0
	for g: Dictionary in ground.values():
		if _lies(g):
			all += 1
			mine += 1 if g["dropper"] == id else 0
	if mine >= 12:
		return _refuse("Pick up what you dropped first")
	if all >= 200:
		return _refuse("The ground here is full")
	var e: Dictionary = offer[0]
	_take_item(id, e["def"], n, e["uid"])
	var g := _lay(m, e["def"], n, e["mod"], false)
	return {
		"ok": true, "items": _items_json(id),
		"drop": {"id": g["id"], "def": g["def"], "count": n, "mod": g["mod"], "zone": g["zone"], "x": g["x"], "z": g["z"]},
	}


## Takes a dropped stack. For its first thirty seconds only whoever dropped it may; after five minutes it is gone.
func _rule_pickup(a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var id: String = _me["id"]
	var g: Dictionary = ground.get(_text(a, "id"), {})
	if not g.is_empty() and not g["terrain"] and _trading_closed():
		return {}
	if _is_downed(m):
		return _refuse("Not while you are down")
	if g.is_empty() or not _lies(g):
		return _no("gone")
	if m["x"] == null or not _near(m, g["zone"], g["x"], g["z"], 6 + 9.5 * minf(_age(m), 2)):
		return _no("far")
	if g["dropper"] != id and _now < int(g["dropped_at"]) + GRACE:
		var early := _no("grace")
		early["wait"] = _ceil_div(int(g["dropped_at"]) + GRACE - _now, SECOND)
		return early
	if _room_for(id, g["def"]) < g["count"]:
		return _no("full")
	_put(g, "claimed_by", id)
	_put(g, "claimed_at", _now)
	_touch(&"ground", g["id"])
	_hand(id, g["def"], g["count"], g["mod"])
	return {"ok": true, "items": _items_json(id), "got": {"def": g["def"], "count": g["count"], "mod": g["mod"]}}


func _ground_json(g: Dictionary, id: String) -> Dictionary:
	return {
		"id": g["id"], "def": g["def"], "count": g["count"], "mod": g["mod"], "x": g["x"], "z": g["z"], "mine": g["dropper"] == id,
		"zone": g["zone"], "terrain": g["terrain"], "free_in": maxi(0, _ceil_div(int(g["dropped_at"]) + GRACE - _now, SECOND)),
		"gone_in": maxi(0, _ceil_div(int(g["expires_at"]) - _now, SECOND)),
	}


## What lies on the ground in the caller's zone.
func _rule_ground_near(_a: Dictionary) -> Dictionary:
	var m := _my_member()
	if m.is_empty():
		return {}
	var list: Array = []
	for g: Dictionary in ground.values():
		if g["zone"] == m["zone"] and _lies(g) and list.size() < 200:
			list.append(_ground_json(g, _me["id"]))
	return {"on": trading, "ground": list}
