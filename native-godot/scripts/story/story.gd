class_name Story
extends Node3D
## Hearthfen's people and what they ask. Main tells it what happened and asks it three things: what X would do before
## somebody, what the card says, and where the mark goes. All else about quests is here and in QuestBook.

const PEOPLE: Array[String] = ["mara", "penn", "bramble", "sera", "corrin", "v2", "v3", "child1"]
const REACH := 3.0
const TICK := 0.2
const CAMP_WAKE := 22.0 ## the camp's goblins stand still until the hero is this near and there is ground under them
const CAMP_BACK := 75.0 ## walked this far off from an empty camp, it fills again

var main: Main
var people: Dictionary = {} ## id -> Villager
var places: QuestPlaces
var camp: Array[SliceFoe] = []

var _since := 0.0
var _turn: Dictionary = {} ## who -> how many times they have been spoken to
var _level := 1
var _fill := true ## the camp has not been filled since this journey was opened
var _owed: Dictionary = {} ## what the realm was keeping for us when we last looked


static func make(main_: Main) -> Story:
	var s := Story.new()
	s.main = main_
	s.name = "Story"
	return s


func _ready() -> void:
	places = QuestPlaces.make(main.world.wilds.shape)
	add_child(places)
	for id in PEOPLE:
		people[id] = Villager.make(id, main.player)
		add_child(people[id])
	main.player.progress.changed.connect(_signs)
	main.player.bag.changed.connect(_signs)
	begin()


## A journey starts, is loaded, or begins again.
func begin() -> void:
	_level = main.player.progress.level()
	_turn.clear()
	_fill = true
	_owed = main.player.progress.owed.duplicate()
	_clear_camp()
	_signs()


func _process(dt: float) -> void:
	_since += dt
	if _since < TICK:
		return
	_since = 0.0
	var p: Progress = main.player.progress
	_camp() # also while we lie waiting for a friend: they may be standing in it
	if main.player.hp <= 0.0:
		return
	for id in QuestBook.HERE:
		if QuestBook.active(p, id):
			_after(id, QuestBook.pass_step(p, main.player.bag, id, _here()))
	hand_over()
	if new_level() != "":
		main.hud.finished("Level %d" % _level, "Health %d, stamina %d, ember %d" % [p.max_hp(), p.max_stamina(), p.max_mana()], "Your blows land harder", 5.0)
		Sound.play(&"reward")


## "Level 3 reached", once for each time it is, or "": whoever shows a banner of its own says it there.
func new_level() -> String:
	var up: bool = main.player.progress.level() > _level
	_level = main.player.progress.level()
	return "Level %d reached" % _level if up else ""


func fell(f: SliceFoe) -> void:
	# whoever fights the camp has found it, from however far off; in a friend's world the camp is theirs
	var theirs := main.coop.visiting and f.global_position.distance_to(places.ground(QuestPlaces.CAMP)) < CAMP_WAKE
	if (f in camp or theirs) and QuestBook.step(main.player.progress, "q_stilt_camp").get("k", "") == "reach":
		_after("q_stilt_camp", QuestBook.pass_step(main.player.progress, main.player.bag, "q_stilt_camp", QuestPlaces.CAMP))


## Shows what has come into the pack: `pay`, [[item, count]], and whatever was kept for us until there was room. The realm
## hands it over; the rest stays owed, and is saved.
func hand_over(pay: Array = []) -> void:
	var due := _owed
	for r: Array in pay:
		due[r[0]] = int(due.get(r[0], 0)) + int(r[1])
	_owed = main.player.progress.owed.duplicate()
	for id: String in due:
		var got := int(due[id]) - int(_owed.get(id, 0))
		if got > 0:
			Fx.number("+%d %s" % [got, GameData.item(id).name], main.player.global_position + Vector3(0, 2.0, 0), "xp")


# ------------------------------------------------------------------ what Main asks

## What X would do before whoever is nearest, or {}. Whoever has work to give or to pay for comes before those who only
## pass the time, and `other` says that somebody Main knows stands here, before whom small talk gives way.
func near(other := false) -> Dictionary:
	var best: Villager = null
	var far := INF
	for v: Villager in people.values():
		var d := v.global_position.distance_to(main.player.global_position)
		if d > REACH:
			continue
		var business := _business(v.id)
		if other and not business:
			continue
		if not business:
			d += REACH
		if d < far:
			far = d
			best = v
	if best == null:
		return {}
	var label := "Speak to %s" % GameData.npc(best.id).name
	var ready := _ready_for(best.id)
	if ready and QuestBook.step(main.player.progress, ready).k == "give":
		label = "Give %s the %s" % [GameData.npc(best.id).name, str(GameData.item(QuestBook.step(main.player.progress, ready).item).name).to_lower()]
	return {"label": label, "act": _speak.bind(best)}


## The followed quest's card, or {} when the road itself is followed.
func card() -> Dictionary:
	return QuestBook.card(main.player.progress, main.player.bag, main.player.progress.follow)


## Where the followed quest is, or null.
func place() -> Variant:
	var p: Progress = main.player.progress
	var s := QuestBook.step(p, p.follow)
	match s.get("k", ""):
		"talk":
			return people[s.npc].global_position
		"reach":
			return places.ground(Vector2(s.x, s.z))
		"kill":
			return places.ground(QuestPlaces.CAMP)
		"give":
			var n := QuestBook.count(p, main.player.bag, p.follow)
			if n[0] >= n[1]:
				return people[s.npc].global_position
			if s.item == "mat_copper":
				return GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(0, 5, 0)
			return main.nearest(s.item)
	return null


## The noticeboard and the journal: every quest that can be had here, each {id, name, about, state}.
func notices() -> Array[Dictionary]:
	var p: Progress = main.player.progress
	var out: Array[Dictionary] = []
	for id in QuestBook.HERE:
		var d := QuestBook.def(id)
		var who: Dictionary = GameData.npc(d.giver)
		var row := {"id": id, "name": d.name, "state": "", "about": "Ask %s." % who.name}
		if QuestBook.done(p, id):
			row.state = "answered"
			row.about = "Paid %s." % QuestBook.pay_words(id)
		elif QuestBook.active(p, id):
			var n := QuestBook.count(p, main.player.bag, id)
			row.state = "taken"
			row.about = QuestBook.step(p, id).text + ("   %d / %d" % n if not n.is_empty() else "")
		elif not QuestBook.known(p, id):
			row.state = "after Tanic's notice"
		elif not QuestBook.may(p, id):
			row.state = "from level %d" % d.level
		out.append(row)
	return out


func follow(id: String) -> void:
	main.player.progress.follow = id
	main.player.progress.changed.emit()


# ------------------------------------------------------------------ talking

func _speak(v: Villager) -> void:
	var p: Progress = main.player.progress
	var who: String = GameData.npc(v.id).name
	var at := v.global_position
	v.body.talk(5.0)
	var ready := _ready_for(v.id)
	if ready:
		var said: Array = QuestBook.def(ready).thanks if QuestBook.at_last(p, ready) else [QuestBook.step(p, ready).text]
		main._talk(who, at, said, func() -> void: _after(ready, QuestBook.pass_step(p, main.player.bag, ready, _here(), v.id)))
		return
	for id in QuestBook.HERE:
		if QuestBook.def(id).giver != v.id:
			continue
		if QuestBook.may(p, id):
			main._talk(who, at, QuestBook.def(id).offer, _take_up.bind(id), "I'll do it")
			return
		if QuestBook.active(p, id):
			main._talk(who, at, [QuestBook.def(id).offer[-1]], follow.bind(id))
			return
	main._talk(who, at, [_small_talk(v.id)])


func _take_up(id: String) -> void:
	if QuestBook.take_up(main.player.progress, id):
		main.hud.finished(QuestBook.def(id).name, "Pays " + QuestBook.pay_words(id), "Journal: follow another quest, or the road", 5.0)
		Sound.play(&"quest")


func _after(id: String, what: String) -> void:
	if what == "":
		return
	Pad.rumble(0.15, 0.3, 0.12)
	if what == "step":
		main.hud.say("%s: %s." % [QuestBook.def(id).name, QuestBook.step(main.player.progress, id).text], 5.0)
		Sound.play(&"quest")
		return
	var p: Progress = main.player.progress
	var last := new_level()
	hand_over(QuestBook.def(id).rewards.items)
	if not p.owed.is_empty():
		last += (". " if last else "") + "You can carry no more of these yet. The rest is kept for you."
	elif last == "":
		last = "%d of %d Hearthfen notices answered" % [_answered(), QuestBook.HERE.size()]
	main.hud.finished(QuestBook.def(id).name + " done", "Earned " + QuestBook.pay_words(id), last)
	Sound.play(&"reward")
	if main.saving:
		main.save()


func _answered() -> int:
	return QuestBook.HERE.filter(func(id: String) -> bool: return QuestBook.done(main.player.progress, id)).size()


## News of the last boss to fall, once, then whatever is on their mind.
func _small_talk(id: String) -> String:
	var kind := "villager" if id in ["v1", "v2", "v3"] else ("child" if id.begins_with("child") else id)
	var lines: Dictionary = GameData.table("npc_reactions").content.MORE_LINES
	var news: Dictionary = GameData.table("npc_reactions").npc_reactions.BOSS_NEWS.get(kind, {})
	var said: Array = []
	for b in GameData.boss_order:
		if main.player.progress.flags.has(GameData.bosses[b].flag) and news.has(b):
			said = [news[b]]
	said = said + (lines.childAfter if kind == "child" and main.player.progress.flags.has("cookie") else lines[kind])
	var n: int = _turn.get(id, 0)
	_turn[id] = n + 1
	return said[n % said.size()]


## The quest this person can take the next step of right now, or "".
func _ready_for(npc: String) -> String:
	for id in QuestBook.HERE:
		if QuestBook.active(main.player.progress, id) and QuestBook.met(main.player.progress, main.player.bag, id, _here(), npc) and QuestBook.step(main.player.progress, id).get("npc", "") == npc:
			return id
	return ""


func _offers(npc: String) -> bool:
	return QuestBook.HERE.any(func(id: String) -> bool: return QuestBook.def(id).giver == npc and QuestBook.may(main.player.progress, id))


func _business(npc: String) -> bool:
	return _ready_for(npc) != "" or _offers(npc)


func _signs() -> void:
	for v: Villager in people.values():
		v.show_sign(Villager.PAY if _ready_for(v.id) else (Villager.OFFER if _offers(v.id) else Villager.NOTHING))


# ------------------------------------------------------------------ the camp on stilts

func _camp() -> void:
	if main.coop.visiting: # the goblins there are our friend's, and ours are back when we are
		_clear_camp()
		_fill = true
		return
	var heroes := main.coop.heroes()
	var far := _nearest(heroes, places.ground(QuestPlaces.CAMP))
	camp.assign(camp.filter(func(f: Variant) -> bool: return is_instance_valid(f) and (f as SliceFoe).alive()))
	if camp.size() < QuestPlaces.CAMP_FOES.size() and far < CAMP_BACK + 60.0 and (_fill or far > CAMP_BACK):
		_fill = false
		_clear_camp()
		for web in QuestPlaces.CAMP_FOES:
			var f := main._spawn("goblin", places.ground(web) + Vector3(0, 0.1, 0))
			f.set_physics_process(false)
			camp.append(f)
	for f in camp:
		f.set_physics_process(_nearest(heroes, f.global_position) < CAMP_WAKE and (f.is_physics_processing() or _on_ground(f)))


func _nearest(heroes: Array[Node3D], to: Vector3) -> float:
	var near := INF
	for h in heroes:
		near = minf(near, h.global_position.distance_to(to))
	return near


## The land is made solid on other threads, and may come after the hero does.
func _on_ground(f: SliceFoe) -> bool:
	var q := PhysicsRayQueryParameters3D.create(f.global_position + Vector3.UP, f.global_position + Vector3.DOWN * 2.0, 0xffffffff, [f.get_rid()])
	return not get_world_3d().direct_space_state.intersect_ray(q).is_empty()


func _clear_camp() -> void:
	for f: Variant in camp:
		if is_instance_valid(f):
			main.coop.forget(f)
			f.remove_from_group("foes")
			f.queue_free()
	camp.clear()


## The hero's place on the web's map, which is what the quests are written in.
func _here() -> Vector2:
	return Vector2(-main.player.global_position.x, -main.player.global_position.z)
