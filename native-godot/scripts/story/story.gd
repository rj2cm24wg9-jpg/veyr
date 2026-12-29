class_name Story
extends Node3D
## Hearthfen's people and what they ask. Main tells it what happened and asks it three things: who and what X could turn to
## here, what the card says, and where the mark goes. All else about quests is here and in QuestBook.

const PEOPLE: Array[String] = ["tanic", "mara", "penn", "bramble", "sera", "corrin", "v1", "v2", "v3", "child1", "child2", SecondBell.WIFE]
## Errands off the main path, picked off the board before their giver is spoken to (web penn/bramble loops).
const ERRANDS: Array[String] = ["q_penn", "q_bridge_timber"]
const TICK := 0.2
const CAMP_WAKE := 22.0 ## the camp's goblins stand still until the hero is this near and there is ground under them
const CAMP_BACK := 75.0 ## walked this far off from an empty camp, it fills again
const READ_REACH := 2.2

var main: Main
var people: Dictionary = {} ## id -> Villager
var places: QuestPlaces
var camp: Array[SliceFoe] = []

var _since := 0.0
var _decks: Dictionary = {} ## who -> what they have not said yet
var _last: Dictionary = {} ## who -> what they said last
var _told: Dictionary = {} ## who -> the bosses whose fall they have spoken of
var _level := 1
var _fill := true ## the camp has not been filled since this journey was opened


static func make(main_: Main) -> Story:
	var s := Story.new()
	s.main = main_
	s.name = "Story"
	return s


func _ready() -> void:
	places = QuestPlaces.make(main.world.wilds.shape)
	add_child(places)
	for id in PEOPLE:
		people[id] = Villager.make(id, main.player, places.ground)
		add_child(people[id])
	GameData.table("strings") # read now, and not when the first of them is said
	main.player.progress.changed.connect(_signs)
	main.player.bag.changed.connect(_signs)
	begin()


## A journey starts, is loaded, or begins again.
func begin() -> void:
	_level = main.player.progress.level()
	_decks.clear()
	_last.clear()
	_told.clear()
	_fill = true
	_clear_camp()
	_signs()


func _process(dt: float) -> void:
	main.world.tanic = people.tanic.global_position
	_listen()
	_since += dt
	if _since < TICK:
		return
	_since = 0.0
	var p := main.player.progress
	_camp() # also while we lie waiting for a friend: they may be standing in it
	if main.player.hp <= 0.0:
		return
	for id in QuestBook.HERE:
		if QuestBook.active(p, id):
			_after(id, QuestBook.pass_step(p, main.player.bag, id, _here()))
	hand_over()
	var up := new_level()
	if up:
		main.hud.finished(up.get_slice(" · ", 0), up.substr(up.find(" · ") + 3), "", 5.0)
		Sound.play(&"reward")


## "Level 3 · Health 118 · Stamina 106", once for each level reached, or "": whoever shows a banner of its own says it there.
## A new level makes whole again, in a shower of gold.
func new_level() -> String:
	var hero := main.player
	var up := hero.progress.level() > _level
	_level = hero.progress.level()
	if not up:
		return ""
	hero.hp = hero.progress.max_hp()
	hero.stamina = hero.progress.max_stamina()
	Fx.burst(40, hero.global_position + Vector3(0, 1.2, 0), 3.0, Color("ffd86a"), 1.2, 0.22, 3.0, -0.5)
	return "Level %d · Health %d · Stamina %d" % [_level, hero.hp, hero.stamina]


## Whoever is being spoken with stands and faces the hero, and half a second longer.
func _listen() -> void:
	var who := "" if main._lines.is_empty() else main._speaker
	for v: Villager in people.values():
		v.talk = 999.0 if who and GameData.npc(v.id).name == who else minf(v.talk, 0.5)


func fell(f: SliceFoe) -> void:
	# whoever fights the camp has found it, from however far off; in a friend's world the camp is theirs
	var theirs := main.coop.visiting and f.global_position.distance_to(places.ground(QuestPlaces.CAMP)) < CAMP_WAKE
	if (f in camp or theirs) and QuestBook.step(main.player.progress, "q_stilt_camp").get("k", "") == "reach":
		_after("q_stilt_camp", QuestBook.pass_step(main.player.progress, main.player.bag, "q_stilt_camp", QuestPlaces.CAMP))
	main.player.progress.count_kill(f.kind)


## Gives what is owed, as far as the pack has room. The rest stays owed, and is saved.
func hand_over() -> void:
	var p := main.player.progress
	for id: String in p.owed.keys():
		var got := main.player.bag.add(id, int(p.owed[id]))
		if got == 0:
			continue
		p.owed[id] -= got
		if p.owed[id] <= 0:
			p.owed.erase(id)
		Fx.number("+%d %s" % [got, GameData.item(id).name], main.player.global_position + Vector3(0, 2.0, 0), "xp")


# ------------------------------------------------------------------ what Main asks

## Who can be spoken with from here and what can be read, for Main._in_reach.
func in_reach() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var here := main.player.global_position
	for v: Villager in people.values():
		if v.global_position.distance_to(here) < Main.TALK_REACH:
			var act := main._tanic if v.id == "tanic" else main.second_bell.talk if v.id == SecondBell.WIFE else _speak.bind(v)
			out.append({"at": v.global_position, "tall": 1.94, "wide": 0.38, "label": "Talk · " + GameData.npc(v.id).name, "act": act})
	var stone := places.ground(Vector2(places.hearth.x, places.hearth.z))
	if stone.distance_to(here) < READ_REACH and not main.player.progress.marks.has(places.hearth.id):
		out.append({"at": stone, "label": said("buildInteracts", 1), "act": _read})
	return out


## The words of the live game's own code (Game.ts), by the function they stand in and their place there.
static func said(where: String, nth: int) -> String:
	return GameData.table("strings")["game/Game.ts"]["mountGame." + where][nth]


## The followed quest's card, or {} when the road itself is followed.
func card() -> Dictionary:
	return QuestBook.card(main.player.progress, main.player.bag, main.player.progress.follow)


## Where the followed quest is, or null.
func place() -> Variant:
	var p := main.player.progress
	var s := QuestBook.step(p, p.follow)
	match s.get("k", ""):
		"talk":
			return people[s.npc].global_position
		"reach":
			return places.ground(Vector2(s.x, s.z))
		"kill":
			return places.ground(QuestPlaces.CAMP)
		"give":
			var guide := card() # pickless on Mara's copper: the mark follows the pick card, not the copper
			if guide.get("stage", "") == "gather":
				return main.nearest(guide.item)
			if guide.get("stage", "") == "make":
				for st: Dictionary in GameData.rows("stations"):
					if st.zone == "over" and st.kind == "bench":
						return places.ground(Vector2(st.x, st.z))
			var n := QuestBook.count(p, main.player.bag, p.follow)
			if n[0] >= n[1]:
				return people[s.npc].global_position
			var at: Variant = main.nearest(s.item)
			if at == null and s.item == "mat_copper": # the hill has some when the creek's rocks have given all
				return GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(0, 5, 0)
			return at
	return null


## The live noticeboard's list, as far as it can be walked here, and after it whatever else has been taken or answered,
## which the journal wants: each {id, name, about, state, stamp, steps}. The stamp and the steps are the live board's
## (web Noticeboard STAMP and first-ten steps): Done, Under way, Start here for the first work that can be taken now,
## Open for the rest that can, Later for what is gated; needs are the live board's chips for the step in hand
## (what it asks for, how much is held, how much is still wanted), and following says whose card stands.
## Tanic's own notice stands above these and leads until it is
## answered, so no notice here says Start here before the ember. All of it is read from this player's own progress,
## so a guest's board is their own and nothing is stored twice.
func notices() -> Array[Dictionary]:
	var p := main.player.progress
	var out: Array[Dictionary] = []
	var listed := {}
	for o: Dictionary in GameData.table("loops").first_ten.ORDER:
		if o.id in QuestBook.HERE:
			listed[o.id] = o
	var led := not p.marks.has("ember") # Tanic's notice leads first
	for id: String in listed.keys() + QuestBook.HERE.filter(func(q: String) -> bool: return not listed.has(q) and p.quests.has(q)):
		var d := QuestBook.def(id)
		var row := {"id": id, "name": d.name, "state": "", "about": "", "stamp": "Later", "steps": [], "needs": [], "following": p.follow == id,
			"picked": picked() == id, "pickable": _pickable(id)}
		if QuestBook.done(p, id):
			row.state = "answered"
			row.stamp = "Done"
		elif QuestBook.active(p, id):
			var n := QuestBook.count(p, main.player.bag, id)
			row.state = "taken"
			row.stamp = "Under way"
			row.about = QuestBook.step(p, id).text + ("   %d / %d" % n if not n.is_empty() else "")
			if not n.is_empty():
				var s := QuestBook.step(p, id)
				row.needs = [{"name": GameData.item(s.item).name if s.k == "give" else str(s.kind).capitalize() + "s", "have": n[0], "n": n[1]}]
		else:
			var o: Dictionary = listed[id]
			row.about = "“%s”\n%s. %s.\nPays %s" % [o.get("plea", d.offer[0]), o.who, o.where, QuestBook.pay_words(id)]
			if not QuestBook.known(p, id):
				row.state = "after Tanic's notice"
			elif not QuestBook.may(p, id):
				row.state = "when you reach level %d" % d.level
			elif led:
				row.stamp = "Open"
			else:
				row.stamp = "Start here"
				led = true
		if row.picked:
			row.stamp = "Picked"
		row.steps = _notice_steps(id, listed.get(id, {}))
		out.append(row)
	return out


## One notice's steps as the live board lists them: speak to its giver first when it is asked for in words, then the
## quest's own steps, each done, now or next, the one in hand saying where and how far it is.
func _notice_steps(id: String, o: Dictionary) -> Array[Dictionary]:
	var p := main.player.progress
	var d := QuestBook.def(id)
	var who: String = o.get("who", GameData.npc(d.giver).name)
	var ask: Array[Dictionary] = []
	if not d.offer.is_empty():
		ask.append({"text": "Speak to " + who, "where": o.get("where", "")})
	var at := ask.size() + clampi(int(p.quests[id].s), 0, d.steps.size() - 1) if QuestBook.active(p, id) else 0
	if QuestBook.done(p, id):
		at = ask.size() + d.steps.size()
	var where: Array = QuestBook.WHERE.get(id, [])
	var steps: Array[Dictionary] = []
	for i in ask.size() + d.steps.size():
		var s: Dictionary = ask[i] if i < ask.size() else d.steps[i - ask.size()]
		var step := {"text": s.text, "where": where[i - ask.size()] if i >= ask.size() and i - ask.size() < where.size() else s.get("where", s.get("sub", "")),
			"progress": "", "state": "done" if i < at else "now" if i == at else "next"}
		if i == at and QuestBook.active(p, id):
			var n := QuestBook.count(p, main.player.bag, id)
			if not n.is_empty():
				step.progress = "%d / %d" % n
		steps.append(step)
	return steps


## How far through the board the player is, for its heading (web boardTally): Tanic's notice and every
## notice the board actually shows; ones still waiting on Tanic are only counted in its later line.
func tally() -> Array[int]:
	var done := 1 if main.player.progress.marks.has("ember") else 0
	var of := 1
	for n in notices():
		if n.state == "after Tanic's notice":
			continue
		of += 1
		if n.state == "answered":
			done += 1
	return [done, of]


func follow(id: String) -> void:
	main.player.progress.follow = id
	main.player.progress.changed.emit()


## An errand that can be picked off the board now: Tanic answered, its giver not yet spoken to, and
## nothing gating it. Picking never takes the work — it only leads to the giver, who still asks.
func _pickable(id: String) -> bool:
	var p := main.player.progress
	return id in ERRANDS and p.marks.has("ember") and QuestBook.may(p, id)


## The errand picked off the board, or "" — kept as a mark in the player's own save, so a guest's
## pick is their own and Continue keeps it. Once the giver is spoken to the work is under way and
## the pick is spent, exactly as the live board puts it back.
func picked() -> String:
	for id in ERRANDS:
		if main.player.progress.marks.has("pick:" + id) and _pickable(id):
			return id
	return ""


## Pick an errand off the board, or put it back. One at a time, as the live board keeps it.
func pick(id: String, on: bool) -> void:
	var p := main.player.progress
	if on and not _pickable(id):
		return
	for other in ERRANDS:
		p.marks.erase("pick:" + other)
	if on:
		p.marks.append("pick:" + id)
	p.changed.emit()


## The picked errand's card: speak to its giver, where they stand. {} when nothing is picked.
func picked_card() -> Dictionary:
	var id := picked()
	if not id:
		return {}
	for o: Dictionary in GameData.table("loops").first_ten.ORDER:
		if o.id == id:
			return {"title": "Speak to " + o.who, "where": o.where}
	return {}


## Where the picked errand's giver stands, or null.
func picked_place() -> Variant:
	var id := picked()
	return people[QuestBook.def(id).giver].global_position if id else null


# ------------------------------------------------------------------ talking

## What they say, as the live game puts it (quests.ts npcBusiness): first about an open quest that is waiting on them, then
## what they would ask, then small talk.
func _speak(v: Villager) -> void:
	var p := main.player.progress
	var who: String = GameData.npc(v.id).name
	var at := v.global_position
	var open := _about(v.id)
	if open:
		var s := QuestBook.step(p, open)
		var pass_ := func() -> void:
			if _after(open, QuestBook.pass_step(p, main.player.bag, open, _here(), v.id)) == "done":
				main._talk(who, at, QuestBook.def(open).thanks)
		if not _ready_for(v.id):
			main._talk(who, at, ["%s. You have %d of %d." % ([s.text] + QuestBook.count(p, main.player.bag, open))])
		elif s.k == "give":
			main._talk(who, at, ["You hand over %d %s." % [s.n, GameData.item(s.item).name]], pass_)
		else:
			pass_.call()
		return
	for id in QuestBook.HERE:
		if QuestBook.def(id).giver == v.id and QuestBook.may(p, id):
			main._talk(who, at, QuestBook.def(id).offer, _take_up.bind(id), "I'll do it")
			return
	main._talk(who, at, _small_talk(v.id))


## Read once, as in the live game.
func _read() -> void:
	main.player.progress.mark(places.hearth.id)
	main.hud.say(places.hearth.text, 9.0)
	Sound.play(&"quest")


func _take_up(id: String) -> void:
	if QuestBook.take_up(main.player.progress, id):
		main.hud.say("New quest: " + QuestBook.step(main.player.progress, id).text, 5.0)
		Sound.play(&"quest")


## Tells what passing a step brought, and gives it back: "", "step" or "done".
func _after(id: String, what: String) -> String:
	if what == "":
		return what
	Pad.rumble(0.15, 0.3, 0.12)
	if what == "step":
		main.hud.say(QuestBook.step(main.player.progress, id).text, 5.0)
		Sound.play(&"quest")
		return what
	var p := main.player.progress
	var last := new_level()
	hand_over()
	if not p.owed.is_empty():
		last += (". " if last else "") + "You can carry no more of these yet. The rest is kept for you."
	main.hud.finished(QuestBook.def(id).name, "Quest complete · " + QuestBook.pay_words(id, " "), last)
	Sound.play(&"reward")
	if main.saving:
		main.save()
	return what


## What they say when there is no business, by the live game's rules (Game.ts talkTo): news of the last boss to fall, once
## from each of them, then their lines. Sera and the children say all of theirs; the rest one at a time, none again before
## all are said, and never the same twice running.
func _small_talk(id: String) -> Array:
	var flags := main.player.progress.flags
	var kind := "villager" if id in ["v1", "v2", "v3"] else ("child" if id.begins_with("child") else id)
	var more: Dictionary = GameData.table("npc_reactions").content.MORE_LINES
	var lines: Array = more.childAfter if kind == "child" and flags.has("cookie") else more[kind]
	if kind != "sera" and kind != "child":
		if not _decks.get(id, []):
			_decks[id] = lines.duplicate()
			_decks[id].shuffle()
			if _decks[id][-1] == _last.get(id, ""):
				_decks[id].reverse()
		_last[id] = _decks[id].pop_back()
		lines = [_last[id]]
	var fallen := GameData.boss_order.filter(func(b: String) -> bool: return flags.has(GameData.bosses[b].flag))
	var news: Dictionary = GameData.table("npc_reactions").npc_reactions.BOSS_NEWS.get(kind, {})
	if fallen and news.has(fallen[-1]) and _told.get(id, "") != fallen[-1]:
		_told[id] = fallen[-1]
		return [news[fallen[-1]]] + lines
	return lines


## The open quest whose step is about this person, or "".
func _about(npc: String) -> String:
	for id in QuestBook.HERE:
		if QuestBook.step(main.player.progress, id).get("npc", "") == npc:
			return id
	return ""


## That quest, if its step can be taken right now, or "".
func _ready_for(npc: String) -> String:
	var id := _about(npc)
	return id if id and QuestBook.met(main.player.progress, main.player.bag, id, _here(), npc) else ""


func _offers(npc: String) -> bool:
	return QuestBook.HERE.any(func(id: String) -> bool: return QuestBook.def(id).giver == npc and QuestBook.may(main.player.progress, id))


func _business(npc: String) -> bool:
	return _ready_for(npc) != "" or _offers(npc)


func _signs() -> void:
	places.glow(not main.player.progress.marks.has(places.hearth.id))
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
