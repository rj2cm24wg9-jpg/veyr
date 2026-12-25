class_name PeopleRules
## The smallest honest versions of the realm's quest and counter rules (web/server/schema.sql: vm_quest, vm_buy,
## vm_sell), for LocalRealm. The full realm replaces them. null means the rule is not one of these.


static func ask(r: LocalRealm, rule: String, args: Dictionary) -> Variant:
	match rule:
		"quest": return _quest(r, str(args.get("quest", "")), str(args.get("op", "")))
		"buy": return _buy(r, str(args.get("shop", "")), str(args.get("item", "")), int(args.get("n", 0)))
		"sell": return _sell(r, str(args.get("shop", "")), str(args.get("uid", "")), int(args.get("n", 0)))
		"consume":
			if not r.bag.take(str(args.get("item", "")), int(args.get("n", 1))):
				return _no("You do not have that.")
			return {"items": r.bag.stacks}
	return null


static func quest_def(id: String) -> Dictionary:
	for q: Dictionary in GameData.table("people").quests:
		if q.id == id:
			return q
	return {}


static func shop_def(id: String) -> Dictionary:
	for s: Dictionary in GameData.table("people").shops:
		if s.id == id:
			return s
	return {}


## The most of any one of "a|b|c" carried.
static func count_any(bag: Inventory, items: String) -> int:
	var n := 0
	for id in items.split("|"):
		n = maxi(n, bag.count_of(id))
	return n


## Whether a step's condition is true now.
static func met(r: LocalRealm, step: Dictionary, base: int) -> bool:
	var n := int(step.get("n", 1))
	match str(step.k):
		"talk": return true
		"cflag": return r.member_flags.has(step.flag)
		"have", "give": return count_any(r.bag, step.item) >= n
		"kill": return int(r.kills.get(step.kind, 0)) - base >= n
		"reach":
			if Play.zone != step.zone or Play.hero == null:
				return false
			if not step.has("x"):
				return true
			var at := Play.hero.global_position
			return Vector2(at.x - float(step.x), at.z - float(step.z)).length() <= float(step.get("r", 10)) + 1.0
		"flag": return r.member_flags.has(step.flag) or r.progress.flags.has(step.flag)
		"boss": return r.progress.flags.has(GameData.bosses.get(step.boss, {}).get("flag", step.boss))
		"level": return r.progress.level() >= n
	return false


static func _quest(r: LocalRealm, id: String, op: String) -> Dictionary:
	var def := quest_def(id)
	if def.is_empty():
		return _no("Unknown quest")
	var book: Dictionary = r.people.get_or_add("quests", {})
	var steps: Array = def.steps
	if op == "start":
		if book.has(id):
			return _no("You already have that quest")
		for need: String in def.requires:
			if not book.get(need, {}).get("done", false):
				return _no("Not yet: another quest comes first")
		if r.progress.level() < int(def.level) and not def.main:
			return _no("You need to be level %d for that" % int(def.level))
		book[id] = {"s": 0, "b": _base(r, steps[0]), "done": false}
		if def.has("startFlag"):
			r.member_flags[def.startFlag] = true
		return _answer(r, book, id)
	if op != "step":
		return _no("Unknown quest action")
	if not book.has(id):
		return _no("You do not have that quest")
	var st: Dictionary = book[id]
	if st.done:
		return _no("That quest is done")
	var s := int(st.s)
	var step: Dictionary = steps[s]
	var skip := false
	for i in range(s + 1, steps.size()):
		if steps[i].k in ["flag", "boss", "cflag", "level"] and met(r, steps[i], 0):
			skip = true
			break
	var taken := ""
	if not skip:
		if not met(r, step, int(st.b)):
			return _no("not yet")
		if step.k == "give":
			for item: String in str(step.item).split("|"):
				if r.bag.count_of(item) >= int(step.get("n", 1)):
					taken = item
					break
	s += 1
	var got: Dictionary = {}
	if s >= steps.size():
		var pay: Array = def.rewards.items.duplicate()
		if int(def.rewards.crowns) > 0:
			pay.append(["coin_crown", def.rewards.crowns])
		# never paid into a full pack: the step waits until there is room
		var trial := Inventory.new()
		trial.from_data(r.bag.to_data())
		if taken:
			trial.take(taken, int(step.get("n", 1)))
		for p: Array in pay:
			if trial.add(p[0], int(p[1])) < int(p[1]):
				return _no("Your pack is full. Make room for the reward.")
	if taken:
		r.bag.take(taken, int(step.get("n", 1)))
	if s >= steps.size():
		book[id] = {"s": s, "b": 0, "done": true}
		r.progress.gain(int(def.rewards.xp))
		for p: Array in def.rewards.items:
			got[p[0]] = r.bag.add(p[0], int(p[1]))
		if int(def.rewards.crowns) > 0:
			got["coin_crown"] = r.bag.add("coin_crown", int(def.rewards.crowns))
	else:
		book[id] = {"s": s, "b": _base(r, steps[s]), "done": false}
	var out := _answer(r, book, id)
	out.got = got
	return out


static func _buy(r: LocalRealm, shop: String, item: String, n: int) -> Dictionary:
	var s := shop_def(shop)
	if s.is_empty():
		return _no("No such shop")
	if not _at_counter(s):
		return _no("Stand at the counter")
	var price := 0
	for row: Dictionary in s.stock:
		if row.item == item:
			price = int(row.price) if int(row.price) > 0 else int(GameData.item(item).get("value", 0))
	var d := GameData.item(item)
	if price <= 0 or d.is_empty() or d.soulbound or d.kind == "coin":
		return _no("Not for sale here")
	if n < 1 or n > 20:
		return _no("Buy between 1 and 20")
	var cost := price * n
	if r.bag.count_of("coin_crown") < cost:
		return _no("You cannot afford that")
	if r.bag.room_for(item) < n:
		return _no("There is no room for it.")
	r.bag.take("coin_crown", cost)
	r.bag.add(item, n)
	return {"items": r.bag.stacks, "crowns": r.bag.count_of("coin_crown"), "item": item, "n": n, "cost": cost}


static func _sell(r: LocalRealm, shop: String, uid: String, n: int) -> Dictionary:
	var s := shop_def(shop)
	if s.is_empty():
		return _no("No such shop")
	if not s.buys:
		return _no("They do not buy here")
	if not _at_counter(s):
		return _no("Stand at the counter")
	for i in r.bag.stacks.size():
		var stack := r.bag.stacks[i]
		if stack.uid != uid:
			continue
		var d := GameData.item(stack.def)
		if d.soulbound or d.kind in ["key", "coin"] or stack.equipped:
			return _no("They will not buy that")
		if n < 1 or n > int(stack.count):
			return _no("You do not have that many")
		var each := floori(float(d.value) * float(GameData.table("people").sellRate))
		if each < 1:
			return _no("Not worth a crown")
		var def: String = stack.def
		stack.count -= n
		if stack.count <= 0:
			r.bag.stacks.remove_at(i)
		r.bag.add("coin_crown", each * n)
		r.bag.changed.emit()
		return {"items": r.bag.stacks, "crowns": r.bag.count_of("coin_crown"), "item": def, "n": n, "paid": each * n}
	return _no("You do not have that")


static func _at_counter(s: Dictionary) -> bool:
	if Play.hero == null or Play.zone != s.zone:
		return false
	var at := Play.hero.global_position
	return Vector2(at.x - float(s.x), at.z - float(s.z)).length() <= 14.0


static func _base(r: LocalRealm, step: Dictionary) -> int:
	return int(r.kills.get(step.kind, 0)) if step.k == "kill" else 0


static func _answer(r: LocalRealm, book: Dictionary, id: String) -> Dictionary:
	return {"quests": book, "items": r.bag.stacks, "done": book[id].done, "step": book[id].s, "xp": r.progress.xp, "level": r.progress.level()}


static func _no(why: String) -> Dictionary:
	return {"error": why}
