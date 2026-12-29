class_name QuestBook
extends RefCounted
## The quests that can be walked in the native land, by the shipping ids, words, steps and pay (data/quests.json). It
## keeps nothing itself: a character's own records are in `Progress`, in the shape the realm keeps them: {s, b, done},
## the step, what was already counted when it began, and whether it is over. The rules are web/src/game/systems/quests.ts.

## Those whose people, places and foes are here, in the live game's order. The rest wait: Sera's wolves for a wolf, Cookie's
## road for his castle.
const HERE: Array[String] = ["q_mara", "q_penn", "q_first_hearth", "q_stilt_camp", "q_bridge_timber"]
## Where the native land differs from the words of the live one.
const WHERE := {
	"q_first_hearth": ["In the forest, past the north stakes", "Deep in the forest. Look from outside the standing stones"],
	"q_stilt_camp": ["In the forest, past the north stakes", "At the stilt camp in the forest"],
}


static func def(id: String) -> Dictionary:
	return GameData.quest(id)


static func done(p: Progress, id: String) -> bool:
	match id:
		# these two are kept by the first loop and by the boss's own flag
		"q_bell":
			return p.marks.has("ember")
		"q_cookie":
			return p.flags.has("cookie")
	return p.quests.has(id) and bool(p.quests[id].done)


static func active(p: Progress, id: String) -> bool:
	return p.quests.has(id) and not bool(p.quests[id].done)


## Everything before it is done, so all that may still be wanting is a level.
static func known(p: Progress, id: String) -> bool:
	return id in HERE and not p.quests.has(id) and def(id).requires.all(func(r: String) -> bool: return done(p, r))


## The main road never refuses for a level.
static func may(p: Progress, id: String) -> bool:
	return known(p, id) and (def(id).main or p.level() >= int(def(id).level))


## The step an open quest is at, or {}: also for one a newer build saved, which is kept but not walked here.
static func step(p: Progress, id: String) -> Dictionary:
	return def(id).steps[_s(p, id)] if id in HERE and active(p, id) else {}


## Whether the step it is at is the one that pays.
static func at_last(p: Progress, id: String) -> bool:
	return _s(p, id) == def(id).steps.size() - 1


## A save's step number, held to those there are, so a damaged one can still be finished.
static func _s(p: Progress, id: String) -> int:
	return clampi(int(p.quests[id].s), 0, def(id).steps.size() - 1)


static func take_up(p: Progress, id: String) -> bool:
	if not may(p, id):
		return false
	p.quests[id] = _at(p, id, 0)
	p.follow = id
	p.changed.emit()
	return true


## How far a step is, [have, wanted], or [] for one that is not counted.
static func count(p: Progress, bag: Inventory, id: String) -> Array[int]:
	var s := step(p, id)
	match s.get("k", ""):
		"give":
			return [mini(bag.count_of(s.item), int(s.n)), int(s.n)]
		"kill":
			return [clampi(int(p.kills.get(s.kind, 0)) - int(p.quests[id].b), 0, int(s.n)), int(s.n)]
	return []


## How many of an item open quests still wait for. That many may be picked up however laden the hero is: nothing here
## lightens a pack full of stone, and without this a quest could never be finished.
static func owed(p: Progress, bag: Inventory, item: String) -> int:
	var most := 0
	for id in HERE:
		var s := step(p, id)
		if s.get("k", "") == "give" and s.item == item:
			most = maxi(most, int(s.n) - bag.count_of(item))
	return most


## Whether the step can be passed, standing at `web` (the web map's x and z) or, for talk and give, before `npc`.
static func met(p: Progress, bag: Inventory, id: String, web: Vector2, npc := "") -> bool:
	var s := step(p, id)
	match s.get("k", ""):
		"talk":
			return npc == s.npc
		"give":
			return npc == s.npc and bag.count_of(s.item) >= int(s.n)
		"kill":
			var n := count(p, bag, id)
			return n[0] >= n[1]
		"reach":
			return web.distance_to(Vector2(s.x, s.z)) < float(s.r)
	return false


## Passes a step that is met, taking what it asks for. "" nothing happened, "step", or "done" when that was the last and
## it has been paid.
static func pass_step(p: Progress, bag: Inventory, id: String, web: Vector2, npc := "") -> String:
	if not met(p, bag, id, web, npc):
		return ""
	var s := step(p, id)
	if s.k == "give" and not bag.take(s.item, int(s.n)):
		return ""
	var next := _s(p, id) + 1
	if next < def(id).steps.size():
		p.quests[id] = _at(p, id, next)
		p.changed.emit()
		return "step"
	p.quests[id] = {"s": next, "b": 0, "done": true}
	if p.follow == id:
		p.follow = ""
		for other in HERE:
			if active(p, other):
				p.follow = other
	var pay: Dictionary = def(id).rewards
	p.xp += int(pay.xp)
	p.crowns += int(pay.crowns)
	for r: Array in pay.items:
		p.owe(r[0], int(r[1]))
	p.changed.emit()
	return "done"


## The HUD's card for a quest: its step, what is wanted, and where.
static func card(p: Progress, bag: Inventory, id: String) -> Dictionary:
	var s := step(p, id)
	if s.is_empty():
		return {}
	var at := _s(p, id)
	# Mara's copper taken with no pick to break it (web lost-path.ts copperLine + copper-loop.ts): the card
	# leads to a stone pick first — gather what it takes, then the bench — and only then to the copper.
	if id == "q_mara" and s.k == "give" and bag.count_of(s.item) < int(s.n) and not GameData.table("loops").lost_path.PICKS.any(func(pick: String) -> bool: return bag.count_of(pick) > 0):
		var loop: Dictionary = GameData.table("loops").copper_loop
		var needs: Array[Dictionary] = []
		var miss := {}
		for i: Dictionary in loop.PICK.inputs:
			var need := {"id": i.id, "name": GameData.item(i.id).name, "have": mini(int(i.n), bag.count_of(i.id)), "n": int(i.n)}
			needs.append(need)
			if miss.is_empty() and need.have < need.n:
				miss = need
		var pick := {"name": def(id).name, "needs": needs, "of": int(loop.COPPER_STEPS)}
		if miss.is_empty():
			pick.merge({"stage": "make", "step": 2, "title": "Make a " + str(loop.NAME), "where": str(loop.PICK_BENCH)})
		else:
			pick.merge({"stage": "gather", "step": 1, "item": miss.id, "title": "Gather " + str(miss.name).to_lower(), "where": str(loop.FROM[miss.id])})
		pick.where += "\nPays " + pay_words(id)
		return pick
	var where: Array = WHERE.get(id, [])
	var out := {"name": def(id).name, "title": s.text, "where": where[at] if at < where.size() else s.sub, "step": at + 1, "of": def(id).steps.size()}
	var n := count(p, bag, id)
	if not n.is_empty():
		out.needs = [{"id": id, "name": GameData.item(s.item).name if s.k == "give" else str(s.kind).capitalize() + "s", "have": n[0], "n": n[1]}]
		if s.k == "give" and n[0] >= n[1]:
			out.where = "Take it to %s" % GameData.npc(s.npc).name
	# the ford tells it (web ford-lead.ts): the work on the card says what it pays, while it stands
	out.where += "\nPays " + pay_words(id)
	return out


## "60 XP · 15 crowns · 2 × Bandage", as the live noticeboard writes it. When it is paid the live game says "2 Bandage".
static func pay_words(id: String, times := " × ") -> String:
	var pay: Dictionary = def(id).rewards
	var out: Array[String] = ["%d XP" % pay.xp, "%d crowns" % pay.crowns]
	for r: Array in pay.items:
		var called: String = GameData.item(r[0]).name
		out.append("%d%s%s" % [r[1], times, called] if int(r[1]) > 1 else called)
	return " · ".join(out)


static func _at(p: Progress, id: String, s: int) -> Dictionary:
	var next: Dictionary = def(id).steps[s]
	return {"s": s, "b": int(p.kills.get(next.kind, 0)) if next.k == "kill" else 0, "done": false}
