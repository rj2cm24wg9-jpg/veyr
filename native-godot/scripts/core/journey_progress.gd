class_name JourneyProgress
extends Progress
## What the character of the journey being played has lived, for whoever reads a Progress: the same names, but the realm
## holds the truth (Game.sheet, Game.world and the diary, Game.codex). It also walks the main road as the web game's
## questTick does: a main quest with nothing to say begins by itself, and its steps pass once what they ask is so.

## A quest of the main road moved by itself: "start", "step" or "done" (and paid). Not the first loop's own, which Tanic tells.
signal walked(id: String, what: String)

const BELL := "q_bell"
## Steps that, once so, stay so: one of these further on passes the steps before it.
const LASTING: Array[String] = ["flag", "boss", "cflag", "level"]

## How the names of a cave's hoards, rune stones and ore walls begin.
const FOUND: Array[String] = ["c_", "s_", "v_"]

var _growth := Growth.new()
var _grown_from: Dictionary = {}
var _shown: Array = []
var _held := 0
var _due := false
## The visit being told. A new journey's sheet comes before its diary, and one put away leaves an empty sheet: neither is news.
var _session := ""


func follow_game() -> void:
	if not Game.changed.is_connected(_on_changed):
		Game.changed.connect(_on_changed)
		Game.entered.connect(_on_entered)
		changed.connect(_keep_follow)
	_on_entered()


func let_go() -> void:
	if Game.changed.is_connected(_on_changed):
		Game.changed.disconnect(_on_changed)
		Game.entered.disconnect(_on_entered)
		changed.disconnect(_keep_follow)


# ------------------------------------------------------------------ the numbers the hero fights with

func level() -> int:
	return _growth.level


func power() -> float:
	return _growth.power


func max_hp() -> int:
	return roundi(float(Game.sheet.get("max_hp", 100)) + (0.0 if Game.shared() else _growth.health))


func max_stamina() -> int:
	return roundi(_growth.stamina)


func max_mana() -> int:
	var breath := float(Game.sheet.get("mana_max", 0))
	return roundi(breath + _growth.mana) if breath > 0.0 else 0


# ------------------------------------------------------------------ what the hero does

func mark(id: String) -> bool:
	if id == "ember":
		return finish_first_loop()
	if not Game.playing() or marks.has(id):
		return false
	_hold()
	var ok := true
	match id:
		"read":
			Game.note("read", true)
		"talked":
			ok = not Game.at_once("char_flag", {"flag": "talked"}).has("error")
		_ when id.left(2) in FOUND:
			Game.beat() # nearness is measured from the last beat
			ok = not Game.at_once("find", {"id": id}).has("error")
		_:
			push_error("Nobody keeps a mark called " + id)
			ok = false
	_release()
	return ok


## Tanic has seen the knife: the ember, and the quest's pay from the realm. False without an edge in the bag.
func finish_first_loop() -> bool:
	if not Game.playing() or _my_flag("ember"):
		return false
	_hold()
	var ok := not Game.at_once("char_flag", {"flag": "ember"}).has("error")
	_release()
	return ok


func live(beat: String) -> bool:
	if not Game.playing() or not can_live(beat):
		return false
	_hold()
	Game.note("sb", beats + ([beat] as Array[String]))
	_release()
	return true


## The map walked so far is a page of the diary, as in the web game (Game.ts, codex.survey).
func walked_on(zone: String, x: float, z: float) -> void:
	if not Game.playing():
		return
	var was := survey.duplicate()
	super(zone, x, z)
	if survey != was:
		_hold()
		Game.note("survey", survey.duplicate())
		_held -= 1
		_shown = _all() # the map asks for it itself, and nobody else needs to hear


## Takes a quest up. The answers of QuestBook.take_up.
func take_up(id: String) -> bool:
	if not Game.playing() or not QuestBook.may(self, id):
		return false
	_hold()
	var ok := not Game.at_once("quest", {"quest": id, "op": "start"}).has("error")
	if ok:
		Game.note("follow", id)
	_release()
	return ok


## Passes a step that is met. The answers of QuestBook.pass_step: "", "step" or "done". The realm pays; what has no
## room waits in `owed`.
func pass_step(bag: Inventory, id: String, web: Vector2, npc := "") -> String:
	if not Game.playing() or not QuestBook.met(self, bag, id, web, npc):
		return ""
	_hold()
	if QuestBook.step(self, id).k in ["talk", "reach"]:
		Game.beat() # nearness is measured from the last beat
	var r := Game.at_once("quest", {"quest": id, "op": "step"})
	if not r.has("error") and r.done and follow == id:
		_take_in()
		var next := ""
		for other in QuestBook.HERE:
			if QuestBook.active(self, other):
				next = other
		Game.note("follow", next)
	_release()
	return "" if r.has("error") else ("done" if r.done else "step")


# ------------------------------------------------------------------ what only a rule may do

func gain(_n: int) -> void:
	push_error("Only a rule gives experience: ask Game")


func count_kill(_kind: String) -> void:
	push_error("Only a rule counts a kill: ask Game")


func owe(_id: String, _n: int) -> void:
	push_error("Only a rule owes something: ask Game")


func defeat(_id: String) -> Array:
	push_error("Only a rule fells a boss: ask Game")
	return []


func from_data(_d: Dictionary) -> void:
	push_error("Progress comes from the journey: Game.open or Game.begin")


# ------------------------------------------------------------------ following Game

func _on_entered() -> void:
	_session = Game.session
	_show()
	_walk_soon()


func _on_changed(part: StringName) -> void:
	if _held > 0 or not _ours():
		return
	if part == &"sheet" or part == &"bag" or part == &"world":
		_show()
	_walk_soon()


## Whoever writes `follow` says `changed` after it, as Story does. Then it goes into the diary.
func _keep_follow() -> void:
	if _held == 0 and _ours() and follow != _followed():
		Game.note("follow", follow)
		_shown = _all()


func _ours() -> bool:
	return Game.playing() and Game.session == _session


## Between these two, many answers of the realm are one change.
func _hold() -> void:
	_held += 1


func _release() -> void:
	var news := _walk()
	_held -= 1
	if _held == 0:
		_show()
	for n: Array in news:
		walked.emit(n[0], n[1])


func _show() -> void:
	_take_in()
	var now := _all()
	if now != _shown:
		_shown = now
		changed.emit()


func _all() -> Array:
	return [to_data(), level(), max_hp(), max_stamina(), max_mana()].duplicate(true)


func _take_in() -> void:
	var s := Game.sheet
	if not is_same(s, _grown_from):
		_grown_from = s
		_growth = Growth.of(s, Game.codex)
	xp = int(s.get("xp", 0))
	crowns = Game.count("coin_crown")
	kills = Progress._read(s.get("kill_counts"), Progress._whole)
	owed = Progress._read(s.get("owed"), Progress._whole)
	survey = Progress._read(Game.codex.get("survey"), func(h: Variant) -> Variant: return h if h is String else null)
	follow = _followed()
	beats.assign(_words(Game.codex.get("sb")))
	marks.clear()
	if Realm._yes(Game.codex, "read"):
		marks.append("read")
	for f: String in ["talked", "ember"]:
		if _my_flag(f):
			marks.append(f)
	marks.append_array(_words(Game.codex.get("fd")) + _words(Game.codex.get("mg")))
	flags.clear()
	for id: String in GameData.bosses:
		if _world_flag(GameData.bosses[id].flag):
			flags.append(GameData.bosses[id].flag)
	quests = {}
	var book := _book()
	for id: String in book:
		# the main road is told by the card of the road, not as work taken from somebody
		if book[id] is Dictionary and (id in QuestBook.HERE or not GameData.quest(id).get("main", false)):
			quests[id] = {"s": int(book[id].get("s", 0)), "b": int(book[id].get("b", 0)), "done": bool(book[id].get("done", false))}


static func _words(list: Variant) -> Array:
	return list.filter(func(w: Variant) -> bool: return w is String) if list is Array else []


static func _followed() -> String:
	var id: Variant = Game.codex.get("follow")
	return id if id is String else ""


static func _book() -> Dictionary:
	return Game.sheet.get("quests", {})


static func _my_flag(id: String) -> bool:
	return Realm._yes(Game.sheet.get("flags", {}), id)


## From the realm itself where it is ours: Game tells of the sheet first and of the world after, and a boss's fall is one change.
static func _world_flag(id: String) -> bool:
	return Realm._yes((Game.realm.world if Game.realm else Game.world).get("flags", {}), id)


# ------------------------------------------------------------------ the main road

## Not within Game's own telling, where a new question would overtake the answer still being told.
func _walk_soon() -> void:
	if not _due:
		_due = true
		_walk_now.call_deferred()


func _walk_now() -> void:
	_due = false
	if Game.changed.is_connected(_on_changed) and _ours():
		_hold()
		_release()


## Asks the realm for every step of the main road that looks due (web/src/game/systems/quests.ts autoStarts, readyToStep).
## Only with the realm in this process; a guest's own road waits.
func _walk() -> Array:
	var news: Array = []
	if Game.realm == null or not Game.playing():
		return news
	for id: String in GameData.table("quests"):
		var def := GameData.quest(id)
		if not def.main or id in QuestBook.HERE:
			continue
		if not _book().has(id):
			if not _may_begin(def) or Game.at_once("quest", {"quest": id, "op": "start"}).has("error"):
				continue
			_tell(news, id, "start")
		while _due_step(def):
			var r := Game.at_once("quest", {"quest": id, "op": "step"})
			if r.has("error"):
				break
			_tell(news, id, "done" if r.done else "step")
	return news


static func _tell(news: Array, id: String, what: String) -> void:
	if id != BELL:
		news.append([id, what])


static func _may_begin(def: Dictionary) -> bool:
	var over := func(id: String) -> bool: return _book().has(id) and bool(_book()[id].get("done", false))
	return def.offer.is_empty() and def.requires.all(over) and not def.get("excludes", []).any(func(id: String) -> bool: return _book().has(id))


## Whether the step it is at, or a lasting one further on, looks met. The realm has the last word.
static func _due_step(def: Dictionary) -> bool:
	var at: Dictionary = _book().get(def.id, {})
	var s := int(at.get("s", 0))
	if at.is_empty() or at.get("done", false) or s >= def.steps.size():
		return false
	if _looks_met(def.steps[s], int(at.get("b", 0))):
		return true
	return def.steps.slice(s + 1).any(func(later: Dictionary) -> bool: return later.k in LASTING and _looks_met(later, 0))


static func _looks_met(step: Dictionary, base: int) -> bool:
	var n := int(step.get("n", 1))
	match step.k:
		"cflag":
			return _my_flag(step.flag)
		"have":
			return Array(str(step.item).split("|")).any(func(id: String) -> bool: return Game.count(id) >= n)
		"kill":
			return int(Game.sheet.get("kill_counts", {}).get(step.kind, 0)) - base >= n
		"reach":
			return Game.zone == step.zone and (step.get("x") == null or Game.place.is_finite() and Zones.web(Game.place).distance_to(Vector2(step.x, step.z)) < float(step.get("r", 10)))
		"flag":
			return _world_flag(step.flag)
		"boss":
			return _world_flag(GameData.bosses[step.boss].flag)
		"level":
			return int(Game.sheet.get("level", 1)) >= n
	return false # to talk and to give is done before somebody
