class_name WorldRules
## The world's part of the small realm (LocalRealm): gathering, food, rest, shrines, travel, finds and the map walked,
## under the names and answers of web/server/schema.sql. Null means "not one of mine".

const BACK := 75.0

## seconds the realm's clock runs ahead of the machine's. Tests wind it on.
static var ahead := 0.0
## the last thing eaten here, {id, healed}, until survival.gd has told the player of it
static var meal: Dictionary = {}


static func now() -> float:
	return Time.get_unix_time_from_system() + ahead


static func ask(r: LocalRealm, rule: String, a: Dictionary) -> Variant:
	match rule:
		"gather":
			return _gather(r, str(a.node)) if a.has("node") else null
		"use":
			return _eat(r, str(a.get("uid", "")))
		"rest":
			var h := Play.hour
			r.hp = r.progress.max_hp()
			return {"hour": 6.6 if h > 18.0 or h < 6.0 else h + 2.0, "day": Play.day + (1 if h > 18.0 else 0), "slept": true, "hp": r.hp}
		"shrine_rest":
			if Places.find("shrines", str(a.get("shrine", ""))).is_empty():
				return _no("Unknown shrine.")
			r.hp = r.progress.max_hp()
			return {"hp": r.hp}
		"travel":
			var s := Places.find("shrines", str(a.get("shrine", "")))
			if s.is_empty():
				return _no("Unknown shrine.")
			if not known(r.member_flags, s.id):
				return _no("You have not found that shrine.")
			return {"zone": s.zone, "x": s.x, "z": s.z + 1.5}
		"died":
			r.hp = r.progress.max_hp()
			r.food = maxf(r.food, float(GameData.table("world").hunger.wake))
			return {"hp": r.hp, "food": r.food}
		"find":
			return _find(r, str(a.get("id", "")))
		"member_flag": # a chest's own flag opens it, once
			var c := Places.find("caches", str(a.get("flag", "")))
			if c.is_empty() or r.member_flags.has(c.id):
				return null
			return _open(r, c.items, func() -> void: r.member_flags[c.id] = true)
		"survey":
			if not r.land.has("survey"):
				r.land.survey = {}
			r.land.survey[str(a.zone)] = str(a.cells)
			return {}
	return null


static func known(flags: Dictionary, shrine: String) -> bool:
	return shrine == "hearthfen" or flags.has("sh_" + shrine) or (shrine == "forest" and flags.has("shrine"))


## One blow at a tree, a rock or a plant (vm_gather): one item, and the node is whole 75 seconds after the last blow.
static func _gather(r: LocalRealm, id: String) -> Dictionary:
	var n := Places.find("nodes", id)
	if n.is_empty():
		return _no("Nothing to gather there.")
	if n.seal != null and not r.progress.flags.has("cookie"):
		return _no("The vein rings too green. A seal still holds this iron. Something must answer for it first.")
	var best := 0
	for s in r.bag.stacks:
		var d := GameData.item(s.def)
		if d.get("family", "") == n.tool:
			best = maxi(best, int(d.tier))
	if n.tier >= 2 and best < n.tier:
		return _no("That wants a better %s." % n.tool)
	if not r.land.has("nodes"):
		r.land.nodes = {}
	var kept: Dictionary = r.land.nodes
	var left := int(n.max)
	if kept.has(id) and float(kept[id].regrow_at) > now():
		left = int(kept[id].left)
	if left <= 0:
		return _no("The node is spent for now.")
	if r.bag.room_for(n.item) < 1:
		return _no("Your pack is full.")
	kept[id] = {"left": left - 1, "regrow_at": now() + BACK}
	var out := r._give({n.item: 1})
	out.merge({"item": n.item, "node": {"id": id, "left": left - 1, "regrow_at": kept[id].regrow_at}, "now": now()})
	return out


## Food fills the meter as well as mending (systems/hunger.ts); raw food only fills it. Anything else is not for here.
static func _eat(r: LocalRealm, uid: String) -> Variant:
	var i := r._find(uid)
	if i < 0:
		return null
	var d := GameData.item(r.bag.stacks[i].def)
	var foods: Dictionary = GameData.table("world").foods
	if not foods.has(d.id):
		return null
	var heal := float(d.get("heal", 0))
	var hurt := r.hp < r.progress.max_hp()
	if r.food >= 99.5 and not (hurt and heal > 0.0):
		return _no("You are too full to eat.")
	var was := r.hp
	r.bag.take(d.id, 1)
	r.food = minf(100.0, r.food + float(foods[d.id].nourish))
	r.hp = minf(r.progress.max_hp(), r.hp + heal)
	meal = {"id": d.id, "healed": roundi(r.hp - was)}
	var out := r._items()
	out.merge({"hp": r.hp, "healed": roundi(r.hp - was), "food": r.food, "ate": d.id})
	return out


static func _find(r: LocalRealm, id: String) -> Dictionary:
	if not r.land.has("finds"):
		r.land.finds = []
	var f := Places.find("finds", id)
	if f.is_empty() or r.land.finds.has(id):
		return _no("There is nothing left in it.")
	return _open(r, f.get("loot", []), func() -> void: r.land.finds.append(id))


## A chest is opened once, so it waits until everything in it fits.
static func _open(r: LocalRealm, loot: Array, done: Callable) -> Dictionary:
	var drops: Dictionary = {}
	for l: Array in loot:
		if l[0] == "coin_crown":
			continue
		elif r.bag.room_for(l[0]) < int(l[1]):
			return _no("Your pack is too full for what is in it.")
		else:
			drops[l[0]] = int(l[1])
	for l: Array in loot:
		if l[0] == "coin_crown":
			r.progress.crowns += int(l[1])
	done.call()
	return r._give(drops)


static func _no(why: String) -> Dictionary:
	return {"error": why}
