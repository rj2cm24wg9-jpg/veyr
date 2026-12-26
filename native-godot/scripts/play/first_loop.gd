class_name FirstLoop
extends RefCounted
## A new character's first loop, as web/src/game/systems/first-loop.ts words it: read the noticeboard, speak to Tanic,
## gather, make a knife, go back to him. It keeps nothing itself: `Progress` and the bag decide which step it is.

static func data() -> Dictionary:
	return GameData.table("loops").first_loop


static func recipe() -> Dictionary:
	return data().KNIFE


## An edge is any of the weapons the quest accepts, as in the live game.
static func has_edge(bag: Inventory) -> bool:
	for id in str(data().BELL.steps[1].item).split("|"):
		if bag.count_of(id) > 0:
			return true
	return false


## What the HUD shows now: stage, step, of, title, where, needs. {} once Tanic has seen the knife.
static func card(p: Progress, bag: Inventory) -> Dictionary:
	if p.marks.has("ember"):
		return {}
	var steps: Array = data().BELL.steps
	if not p.marks.has("talked"):
		if p.marks.has("read"):
			return _card("speak", 2, steps[0].text, steps[0].sub)
		return _card("read", 1, "Read the noticeboard", "Beside the road, just ahead")
	if has_edge(bag):
		return _card("return", 5, "Return to Tanic", "Show him the knife, in Workshop lane")
	var needs := needs_of(recipe(), bag)
	for n: Dictionary in needs:
		if n.have < n.n:
			var c := _card("gather", 3, "Gather " + str(n.name).to_lower(), data().FROM[n.id], needs)
			c.item = n.id
			return c
	return _card("make", 4, "Make a Stone Knife", "You have everything it takes", needs)


## Each thing a recipe takes: id, name, how many are carried (never more than it takes), how many it takes.
static func needs_of(r: Dictionary, bag: Inventory) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for i: Dictionary in r.inputs:
		var n := int(i.n)
		out.append({"id": i.id, "name": GameData.item(i.id).name, "have": mini(n, bag.count_of(i.id)), "n": n})
	return out


## How many of a raw material must fit however full the pack is, so the first knife can always be made.
static func owed(def: String, p: Progress, bag: Inventory) -> int:
	if p.marks.has("ember") or has_edge(bag):
		return 0
	for i: Dictionary in recipe().inputs:
		if i.id == def:
			return maxi(0, int(i.n) - bag.count_of(def))
	return 0


static func _card(stage: String, step: int, title: String, where: String, needs: Array[Dictionary] = []) -> Dictionary:
	return {"stage": stage, "step": step, "of": int(data().LOOP_STEPS), "title": title, "where": where, "needs": needs}
