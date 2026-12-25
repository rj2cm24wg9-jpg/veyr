class_name Talk
extends Node
## What a person says when the hero speaks to them, in the shipping game's order (Game.ts talkTo): quest business, their
## own conversation, then their lines, with the latest boss news and a remark about the hour or the state of you.

var panel: DialoguePanel
var shop: ShopPanel
var quests: Node
## dialogue memories, saved with the character
var said: Array = []

var _decks: Dictionary = {}
var _last: Dictionary = {}
var _told: Dictionary = {}


func talk_to(who: Villager) -> void:
	var d := who.def
	var id: String = d.id
	who.talking = true
	panel.face = who
	var counter := _shop_of(id)
	var biz: Dictionary = quests.business(id) if quests else {}
	if biz.get("kind", "") == "offer":
		var q: Dictionary = biz.quest
		var lines: Array = q.offer.duplicate()
		if q.main and Game.level() < int(q.level):
			lines.append("The road ahead is dangerous. You are level %d; level %d is advised." % [Game.level(), int(q.level)])
		panel.say(d.name, d.role, lines, func() -> void: quests.start(q.id))
		return
	if biz.get("kind", "") == "step":
		var step: Dictionary = biz.step
		if biz.ready:
			_hand_in(who, biz.quest, step)
			return
		if step.k == "give":
			var have := 0
			for item in str(step.item).split("|"):
				have = maxi(have, Game.count(item))
			panel.say(d.name, d.role, ["%s. You have %d of %d." % [step.text, have, int(step.get("n", 1))]])
			return
	var graph: Dictionary = GameData.table("people").dialogues.get(id, {})
	if not graph.is_empty():
		var remark := _remark(id)
		for s: Dictionary in graph.start:
			if holds(s.get("if", {})):
				_node(d, graph, s.to, [remark] if remark else [], counter)
				return
	_plain(who, counter)


## Whether a condition of the shipping dialogue graphs holds now.
func holds(c: Dictionary) -> bool:
	var night := Game.hour >= 20.5 or Game.hour < 5.5
	for key: String in c:
		var v: Variant = c[key]
		var ok := true
		match key:
			"flag": ok = night if v == "night_foes" else Game.has_flag(v)
			"notFlag": ok = not Game.has_flag(v)
			"said": ok = said.has(v)
			"notSaid": ok = not said.has(v)
			"questDone": ok = quests != null and quests.is_done(v)
			"questActive": ok = quests != null and quests.is_active(v)
			"notQuest": ok = quests == null or not (quests.is_active(v) or quests.is_done(v))
			"night": ok = v == night
			"has": ok = Game.count(v[0]) >= int(v[1])
			"killed":
				var n := 0
				for kind: String in v[0]:
					n += int(Game.view.get("kill_counts", {}).get(kind, 0))
				ok = n >= int(v[1])
			"level": ok = Game.level() >= int(v)
			"all": ok = v.all(holds)
			"any": ok = v.any(holds)
		if not ok:
			return false
	return true


func _hand_in(who: Villager, q: Dictionary, step: Dictionary) -> void:
	var d := who.def
	var lines: Array = step.get("lines", [])
	if lines.is_empty() and step.k == "give":
		lines = ["You hand over %d %s." % [int(step.get("n", 1)), GameData.item(str(step.item).get_slice("|", 0)).get("name", "")]]
	var pass_it := func() -> void:
		var r: Dictionary = await quests.advance(q.id)
		if not r.has("error") and r.done and not q.thanks.is_empty():
			panel.face = who
			panel.say(d.name, d.role, q.thanks)
	if lines.is_empty():
		who.talking = false
		panel.face = null
		pass_it.call()
	else:
		panel.say(d.name, d.role, lines, pass_it)


func _node(d: Dictionary, graph: Dictionary, id: String, before: Array, counter: String) -> void:
	var n: Dictionary = graph.nodes[id]
	var lines: Array = before + n.lines
	if not n.get("pick", []).is_empty():
		lines.append(n.pick.pick_random())
	_effect(n.get("effect", {}))
	var replies: Array = n.get("choices", []).filter(func(c: Dictionary) -> bool: return holds(c.get("if", {})))
	var texts: Array = replies.map(func(c: Dictionary) -> String: return c.text)
	if counter:
		texts.insert(maxi(0, texts.size() - 1), "Show me what you sell.")
		if replies.is_empty():
			texts.append("Goodbye.")
	panel.say(d.name, d.role, lines, Callable(), texts, func(i: int) -> void:
		var text: String = texts[i]
		if counter and text == "Show me what you sell.":
			_trade(counter)
			return
		for c: Dictionary in replies:
			if c.text == text:
				_effect(c.get("effect", {}))
				if c.to != null:
					_node(d, graph, c.to, [], counter)
					return
		panel.close())


## A memory, a gift, something taken or a note, as a node or an answer asks. A gift is given once.
func _effect(e: Dictionary) -> void:
	if e.is_empty():
		return
	var memory: Array = e.get("remember", [])
	var fresh: bool = memory.is_empty() or not memory.all(func(m: String) -> bool: return said.has(m))
	for m: String in memory:
		if not said.has(m):
			said.append(m)
	if fresh:
		var drops: Dictionary = {}
		for g: Array in e.get("give", []):
			drops[g[0]] = int(g[1])
		if not drops.is_empty():
			Game.ask("gather", {"drops": drops})
		for t: Array in e.get("take", []):
			Game.ask("consume", {"item": t[0], "n": int(t[1])})
	if e.has("note"):
		Game.say(e.note)


func _plain(who: Villager, counter: String) -> void:
	var d := who.def
	var id: String = d.id
	var all: Dictionary = GameData.table("people").lines
	var lines: Array = []
	var end := Callable()
	if id == "tanic":
		if not Game.has_flag("talked"):
			lines = all.tanicHello
			end = func() -> void:
				await Game.ask("char_flag", {"flag": "talked"})
				Game.say("New task: gather flint and wood", "good")
		elif _has_edge() and not Game.has_flag("ember"):
			lines = all.tanicKnife + ["Tanic presses a warm coal into your palm. Ember. It spends a little breath, and it burns what is made of cloth and wax."] + all.tanicAfter
			end = func() -> void:
				await Game.ask("char_flag", {"flag": "ember"})
				Game.say("Learned Ember", "good")
		elif Game.has_flag("cookie"):
			lines = all.tanicCookie
		else:
			lines = all.tanicAfter if Game.has_flag("ember") else [all.tanicHello[2]]
	elif id in ["mara", "penn", "bramble", "corrin"]:
		lines = [_next(id, all[id])]
	elif id == "sera":
		lines = all.sera
	elif id.begins_with("child"):
		lines = all.childAfter if Game.has_flag("cookie") else all.child
	elif id == "hale":
		lines = all.haleOpen if Game.has_flag("gate") else all.haleShut
	elif id.begins_with("guard"):
		lines = all.guardOpen if Game.has_flag("gate") else [_next(id, all.guard)]
	elif d.after != null and Game.has_flag(d.after.flag):
		lines = [_next(id, d.after.lines)]
	elif not d.lines.is_empty():
		lines = [_next(id, d.lines)]
	else:
		lines = [_next(id, all.villager)]
	if not end.is_valid():
		var news := _news(id)
		if news:
			lines = [news] + lines
		if lines.size() == 1:
			var extra := _trophy(id)
			if extra == "":
				extra = _remark(id)
			if extra:
				lines = [extra] + lines
	if counter:
		panel.say(d.name, d.role, lines, Callable(), ["Show me what you sell.", "Goodbye."], func(i: int) -> void:
			if i == 0:
				_trade(counter)
			else:
				panel.close())
	else:
		panel.say(d.name, d.role, lines, end)


func _trade(counter: String) -> void:
	var who := panel.face
	panel.close()
	shop.face = who
	# a frame later: the press that chose this must not also buy the first thing on the counter
	shop.open_shop.call_deferred(counter)


func _shop_of(npc: String) -> String:
	for s: Dictionary in GameData.table("people").shops:
		if s.keeper == npc and s.zone == Game.zone:
			return s.id
	return ""


## Something with an edge, as The Bell Rang counts it.
func _has_edge() -> bool:
	var edges: String = PeopleRules.quest_def("q_bell").steps[1].item
	return Array(edges.split("|")).any(func(i: String) -> bool: return Game.count(i) > 0)


## Every line once before any repeats, and never the same one twice running.
func _next(id: String, lines: Array) -> String:
	var deck: Array = _decks.get(id, []).filter(func(l: String) -> bool: return lines.has(l))
	if deck.is_empty():
		deck = lines.duplicate()
		deck.shuffle()
		if deck.size() > 1 and deck.back() == _last.get(id, ""):
			deck.push_front(deck.pop_back())
	var line: String = deck.pop_back()
	_decks[id] = deck
	_last[id] = line
	return line


## The latest boss put down, told once.
func _news(id: String) -> String:
	var news: Dictionary = GameData.table("people").news
	var table: Dictionary = news.village.get(id, news.road.get(id, news.village.villager if id in ["v1", "v2", "v3"] else {}))
	for i in range(news.order.size() - 1, -1, -1):
		var flag: String = news.order[i]
		if Game.has_flag(flag):
			if not table.has(flag) or _told.get(id + "boss", "") == flag:
				return ""
			_told[id + "boss"] = flag
			return table[flag]
	return ""


func _trophy(id: String) -> String:
	var held: String = Game.equipped("main").get("id", "")
	var set_: Array = GameData.table("people").news.trophies.get(held, [])
	if set_.is_empty() or id == "tanic" or id.begins_with("child") or _told.get(id + "held", "") == held:
		return ""
	_told[id + "held"] = held
	return set_[absi(hash(id)) % set_.size()]


## A remark on the moment, once until something changes.
func _remark(id: String) -> String:
	var kind := ""
	if Game.hero and Game.hero.hp < Game.hero.max_hp() / 3.0:
		kind = "hurt"
	elif Game.weather in ["storm", "rain", "snow", "fog"]:
		kind = Game.weather
	elif Game.hour >= 21.0 or Game.hour < 4.5:
		kind = "night"
	elif Game.hour < 6.5:
		kind = "dawn"
	var was: String = _told.get(id + "sky", "")
	_told[id + "sky"] = kind
	if kind == "" or kind == was:
		return ""
	return GameData.table("people").remarks.get(id, {}).get(kind, "")
