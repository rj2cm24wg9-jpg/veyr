extends Node
## Taking, following and finishing quests (web/src/game/systems/quests.ts, Play.ts questTick and questResult). The realm
## decides; this knows when to ask, what to announce and what the objective line says. A journal reads active(), done()
## and steps(id).

var _wait: Dictionary = {}
var _asking: Dictionary = {}
var _objective := ""
var _clock := 0.0


func _ready() -> void:
	Tick.add(self, 4.0)
	# a line set by someone else gives way while a quest is being followed
	Events.objective.connect(func(text: String) -> void:
		if _objective != "" and text != _objective:
			_say_objective.call_deferred())
	Events.view_changed.connect(func(_what: String) -> void: _write_journal())


func think(dt: float) -> void:
	_clock += dt
	if Play.realm == null or not Play.playing:
		return
	for q: Dictionary in _all():
		if not book().has(q.id):
			if q.main and q.offer.is_empty() and can_start(q):
				_call(q.id, "start")
		elif _looks_done(q.id):
			_call(q.id, "step")
	var text := objective_text()
	if text != _objective:
		_objective = text
		_say_objective()


func book() -> Dictionary:
	return Play.view.get("quests", {})


func def(id: String) -> Dictionary:
	return PeopleRules.quest_def(id)


func is_active(id: String) -> bool:
	return book().has(id) and not book()[id].done


func is_done(id: String) -> bool:
	return book().get(id, {}).get("done", false)


func can_start(q: Dictionary) -> bool:
	for other: String in q.get("excludes", []):
		if book().has(other):
			return false
	if book().has(q.id) or not q.requires.all(is_done):
		return false
	return q.main or Play.level() >= int(q.level)


## What a person has for the hero: {"kind": "offer", "quest"} or {"kind": "step", "quest", "step", "ready"}, or {}.
func business(npc: String) -> Dictionary:
	var after := {"q_coal": "q_holt_rivets", "q_stew": "q_odo_board", "q_hides": "q_holt_rivets"}
	var waiting: Dictionary = {}
	for q: Dictionary in _all():
		if not is_active(q.id):
			continue
		var step := _step(q.id)
		if step.get("npc", "") != npc or not step.k in ["talk", "give"]:
			continue
		var ready: bool = step.k == "talk" or _carried(step.item) >= int(step.get("n", 1))
		var found := {"kind": "step", "quest": q, "step": step, "ready": ready}
		if not waiting.is_empty():
			if ready and q.id == after.get(waiting.quest.id, ""):
				return found
		elif not ready and after.has(q.id):
			waiting = found
		else:
			return found
	for q: Dictionary in _all():
		if not waiting.is_empty() and q.id != after.get(waiting.quest.id, ""):
			continue
		if q.giver == npc and not q.offer.is_empty() and can_start(q):
			return {"kind": "offer", "quest": q}
	return waiting


func start(id: String) -> void:
	await _call(id, "start", true)


## Passes the current step (a talk or a hand-in). Returns the realm's answer.
func advance(id: String) -> Dictionary:
	return await _call(id, "step", true)


## The quest the objective line follows: the first live main quest, else the first live one.
func tracked() -> Dictionary:
	for main: bool in [true, false]:
		for q: Dictionary in _all():
			if q.main == main and is_active(q.id):
				return q
	return {}


func objective_text() -> String:
	var q := tracked()
	if q.is_empty():
		return ""
	var count := progress(q.id)
	return str(_step(q.id).text) + ("  " + count if count else "")


## The journal screen reads a "quests" table of {name, text}: kept as the story of each quest taken stands now.
func _write_journal() -> void:
	var table: Dictionary = GameData.table("quests")
	table.clear()
	for q: Dictionary in _all():
		if not book().has(q.id):
			continue
		var out: PackedStringArray = []
		if is_done(q.id):
			out.append("Done.")
		for s: Dictionary in steps(q.id):
			if s.current:
				out.append(str(s.text) + ("  " + progress(q.id) if progress(q.id) else ""))
				out.append(str(s.sub))
		table[q.id] = {"name": q.name + ("  (done)" if is_done(q.id) else ""), "text": "\n\n".join(out)}


## "2/4" for a step that counts, else "".
func progress(id: String) -> String:
	var step := _step(id)
	if step.is_empty():
		return ""
	var n := int(step.get("n", 1))
	if step.k == "kill":
		return "%d/%d" % [clampi(int(Play.view.get("kill_counts", {}).get(step.kind, 0)) - int(book()[id].b), 0, n), n]
	if step.k in ["have", "give"] and n > 1:
		return "%d/%d" % [mini(n, _carried(step.item)), n]
	return ""


## Live quests, the main road first: {id, name, main, step, sub, progress}.
func active() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for main: bool in [true, false]:
		for q: Dictionary in _all():
			if q.main == main and is_active(q.id):
				var s := _step(q.id)
				out.append({"id": q.id, "name": q.name, "main": q.main, "step": s.text, "sub": s.sub, "progress": progress(q.id)})
	return out


func done() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for q: Dictionary in _all():
		if is_done(q.id):
			out.append({"id": q.id, "name": q.name, "main": q.main})
	return out


## Every step of a quest: {text, sub, done, current}. Steps not yet reached are left out.
func steps(id: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if not book().has(id):
		return out
	var at := int(book()[id].s)
	var all: Array = def(id).steps
	for i in mini(all.size(), at + 1):
		out.append({"text": all[i].text, "sub": all[i].sub, "done": i < at, "current": i == at and not book()[id].done})
	return out


func _all() -> Array:
	return GameData.table("people").quests


func _step(id: String) -> Dictionary:
	if not is_active(id):
		return {}
	return def(id).steps[int(book()[id].s)]


func _carried(items: String) -> int:
	var n := 0
	for item in items.split("|"):
		n = maxi(n, Play.count(item))
	return n


## Whether it is worth asking the realm to pass the step (talk and give are judged at the person).
func _looks_done(id: String) -> bool:
	var s := _step(id)
	if s.is_empty():
		return false
	var all: Array = def(id).steps
	for i in range(int(book()[id].s) + 1, all.size()):
		if all[i].k in ["flag", "boss", "cflag", "level"] and _holds(id, all[i]):
			return true
	return _holds(id, s)


func _holds(id: String, step: Dictionary) -> bool:
	var n := int(step.get("n", 1))
	match str(step.k):
		"cflag", "flag": return Play.has_flag(step.flag)
		"have": return _carried(step.item) >= n
		"kill": return int(Play.view.get("kill_counts", {}).get(step.kind, 0)) - int(book()[id].b) >= n
		"reach":
			if Play.zone != step.zone or Play.hero == null:
				return false
			var at := Play.hero.global_position
			return not step.has("x") or Vector2(at.x - float(step.x), at.z - float(step.z)).length() < float(step.get("r", 10))
		"boss": return Play.has_flag(GameData.bosses.get(step.boss, {}).get("flag", step.boss))
		"level": return Play.level() >= n
	return false


func _call(id: String, op: String, now := false) -> Dictionary:
	if _asking.has(id) or (not now and float(_wait.get(id, 0.0)) > _clock):
		return {"error": "busy"}
	_asking[id] = true
	var was := is_done(id)
	var r: Dictionary = await Play.ask("quest", {"quest": id, "op": op})
	_asking.erase(id)
	if r.has("error"):
		_wait[id] = _clock + 4.0
		if now and r.error != "not yet":
			Play.say(r.error, "bad")
		return r
	_announce(id, op, r, was)
	return r


func _announce(id: String, op: String, r: Dictionary, was: bool) -> void:
	var q := def(id)
	if op == "start":
		Play.say(("" if q.main else "New quest: ") + (str(q.name) if not q.main else str(q.steps[0].text)), "good")
	elif r.done and not was:
		var gifts: PackedStringArray = []
		if int(q.rewards.xp) > 0:
			gifts.append("%d XP" % int(q.rewards.xp))
		if int(q.rewards.crowns) > 0:
			gifts.append("%d crowns" % int(q.rewards.crowns))
		for p: Array in q.rewards.items:
			gifts.append(("%d " % int(p[1]) if int(p[1]) > 1 else "") + str(GameData.item(p[0]).get("name", p[0])))
		Play.say("%s · Quest complete · %s" % [q.name, " · ".join(gifts)], "good", 6.0)
	elif not r.done:
		Play.say(str(q.steps[int(r.step)].text), "good")
	think(0.0)


func _say_objective() -> void:
	Events.objective.emit(_objective)
