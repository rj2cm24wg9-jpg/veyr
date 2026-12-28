class_name Progress
extends RefCounted
## What the character has lived: experience, boss flags, and The Second Bell's beats. The Second Bell gates nothing
## (as in the shipping game); the bosses open in Charlie's order.

signal changed

## What must come before each beat. Beats not listed can be met at any time.
const NEEDS := {"lunch": ["knocks"], "lid": ["lunch"], "home": ["lid"]}

var xp := 0
var crowns := 0
var flags: Array[String] = []
var beats: Array[String] = []
## The first loop's own flags, by the live game's names: talked, ember. "read" is the noticeboard; a rune stone is its id.
var marks: Array[String] = []
## Every other quest: id -> {s, b, done} (see QuestBook); which one is followed, "" for the road; who has been beaten;
## and what is earned but found no room in the pack yet, id -> how many.
var quests: Dictionary = {}
var follow := ""
var kills: Dictionary = {}
var owed: Dictionary = {}
## The ground walked in each land, as the web game keeps it: zone -> hex (see Survey).
var survey: Dictionary = {}
## First-fight coach lessons already said (data/combat.json coach), once per character ever.
var coach: Array[String] = []
## Soil dug up and kept in hand, as the web earthworks keep it: whole units, and points toward the next.
var soil := 0
var soil_spare := 0
var _coach_last := -INF


func level() -> int:
	var l := 1
	while l < GameData.level_xp.size() and xp >= GameData.level_xp[l]:
		l += 1
	return l


func power() -> float:
	return 1.0 + 0.03 * (level() - 1)


func max_hp() -> int:
	return 100 + 9 * (level() - 1)


func max_stamina() -> int:
	return 100 + 3 * (level() - 1)


func gain(n: int) -> void:
	xp += n
	changed.emit()


## A first-fight moment happened at `now` (seconds): the lesson to show, or "". Each once, never two within the
## gap, and nothing past the level where a veteran would only be lectured (web: systems/combat/coach.ts).
func note_coach(event: String, now: float) -> String:
	var c: Dictionary = GameData.table("combat").coach
	if level() > int(c.COACH_MAX_LEVEL) or coach.has(event) or not c.COACH_LINES.has(event) or now - _coach_last < float(c.COACH_GAP):
		return ""
	coach.append(event)
	_coach_last = now
	changed.emit()
	return c.COACH_LINES[event]


## Dug soil points banked: DigField.PER_ITEM points make one soil to backfill with, as stone is won.
func add_soil_points(n: int) -> void:
	if n <= 0:
		return
	soil_spare += n
	soil += soil_spare / DigField.PER_ITEM
	soil_spare %= DigField.PER_ITEM
	changed.emit()


func count_kill(kind: String) -> void:
	kills[kind] = int(kills.get(kind, 0)) + 1
	changed.emit()


func owe(id: String, n: int) -> void:
	owed[id] = int(owed.get(id, 0)) + n


func mark(id: String) -> bool:
	if marks.has(id):
		return false
	marks.append(id)
	changed.emit()
	return true


## Tanic has seen the knife: the ember and the quest's pay, once.
func finish_first_loop() -> bool:
	if marks.has("ember"):
		return false
	var pay: Dictionary = FirstLoop.data().BELL.rewards
	marks.append("ember")
	xp += int(pay.xp)
	crowns += int(pay.crowns)
	changed.emit()
	return true


func max_mana() -> int:
	return int(GameData.level_row(level()).mana) if marks.has("ember") else 0


## The first boss in the order still standing, or "" when all five have fallen.
func next_boss() -> String:
	for id in GameData.boss_order:
		if not flags.has(GameData.bosses[id].flag):
			return id
	return ""


func boss_open(id: String) -> bool:
	return id == next_boss()


## Marks a boss fallen, once, in order. Returns its rewards, or nothing if it was not its turn.
func defeat(id: String) -> Array:
	if not boss_open(id):
		return []
	var def: Dictionary = GameData.bosses[id]
	flags.append(def.flag)
	xp += int(def.get("xp", 0))
	crowns += int(def.get("crowns", 0))
	changed.emit()
	return def.get("rewards", [])


func can_live(beat: String) -> bool:
	if beats.has(beat) or not GameData.story.beats.has(beat):
		return false
	if beat == "hand" and not flags.has("cookie"):
		return false
	return NEEDS.get(beat, []).all(func(b: String) -> bool: return beats.has(b))


func live(beat: String) -> bool:
	if not can_live(beat):
		return false
	beats.append(beat)
	changed.emit()
	return true


## The Journal, newest first, each with where to look next until that has been followed.
func journal() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for e: Dictionary in GameData.story.entries:
		if beats.has(e.id):
			var told := e.duplicate()
			var lead: Dictionary = GameData.story.leads.get(e.id, {})
			if lead and not beats.has(lead.until) and not flags.has(lead.until):
				told.lead = lead.text
				told.text += "\n" + lead.text
			out.push_front(told)
	return out


## Lifts the fog from the map round a place, in the web game's coordinates.
func walked(zone: String, x: float, z: float) -> void:
	var seen := Survey.read(survey.get(zone, ""))
	if Survey.walk(seen, GameData.table("zones")[zone].bounds, x, z):
		survey[zone] = Survey.write(seen)


func to_data() -> Dictionary:
	return {"xp": xp, "crowns": crowns, "flags": flags.duplicate(), "sb": beats.duplicate(), "marks": marks.duplicate(),
		"quests": quests.duplicate(true), "follow": follow, "kills": kills.duplicate(), "owed": owed.duplicate(), "survey": survey.duplicate(),
		"coach": coach.duplicate(), "soil": soil, "soil_spare": soil_spare}


func from_data(d: Dictionary) -> void:
	xp = maxi(0, int(SaveGame.part(d, "xp", 0)))
	crowns = maxi(0, int(SaveGame.part(d, "crowns", 0)))
	flags.assign(SaveGame.part(d, "flags", []))
	beats.assign(SaveGame.part(d, "sb", []))
	# a journey from before the first loop was here, already past where it stands, is not sent back to the start
	var past := not d.has("marks") and (not flags.is_empty() or beats.has("knocks"))
	marks.assign(["read", "talked", "ember"] if past else SaveGame.part(d, "marks", []))
	quests = _read(d.get("quests"), func(q: Variant) -> Variant: return {"s": int(q.get("s", 0)), "b": int(q.get("b", 0)), "done": bool(q.get("done", false))} if q is Dictionary else null)
	kills = _read(d.get("kills"), _whole)
	owed = _read(d.get("owed"), _whole)
	follow = SaveGame.part(d, "follow", "")
	survey = _read(d.get("survey"), func(s: Variant) -> Variant: return s if s is String else null)
	coach.assign(SaveGame.part(d, "coach", []).filter(func(e: Variant) -> bool: return e is String and GameData.table("combat").coach.COACH_LINES.has(e)))
	soil = maxi(0, int(SaveGame.part(d, "soil", 0)))
	soil_spare = clampi(int(SaveGame.part(d, "soil_spare", 0)), 0, DigField.PER_ITEM - 1)
	changed.emit()


static func _whole(n: Variant) -> Variant:
	return int(n) if (n is float or n is int) and n > 0 else null


## A saved table with every entry read by `as_`; one that cannot be read is left out.
static func _read(d: Variant, as_: Callable) -> Dictionary:
	var out: Dictionary = {}
	if d is Dictionary:
		for k: Variant in d:
			var v: Variant = as_.call(d[k])
			if v != null:
				out[str(k)] = v
	return out
