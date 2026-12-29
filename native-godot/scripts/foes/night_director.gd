class_name NightDirector
extends RefCounted
## The night director (web systems/night/director.ts, ticket 42): which night slots (data/night_spawns.json)
## stand in the world right now. Pure: Main asks once a second and does what it says — wakes a slot (makes
## its foe), puts one to rest (takes it away). The rules are the web game's, and its numbers are the
## exported ones (data/night.json): night slots only after dusk, "always" slots at any hour; a group wakes
## whole, only 24–78 m from the hero and only in the hero's land; at most 8 standing and 1 elite, nearer
## groups first; a chance group rolls once a night; a killed slot rests 180 s; a fighting foe is never
## pulled away, an idle one is put to rest at dawn or past 105 m.

## Every kind a night slot can wake (data/night_spawns.json), in every land: their cries and loot
## are the web foe table's own (data/foes.json), read where they are used.
const KINDS: Array[String] = ["warg", "gravewolf", "spider", "broodmother", "bat", "skel_archer",
	"wraith", "bear", "ooze"]


## Night in Veyrmarch: the same hours the web world's own night check uses (encounters.ts isNightHour).
static func is_night(hour: float) -> bool:
	return hour >= 20.5 or hour < 5.5


## Which night it is: dusk (20.5) starts a new one, so the small hours belong to the evening before.
static func night_of(day: int, hour: float) -> int:
	return day - 1 if hour < 5.5 else day


## A 0..1 roll from a night and a group (FNV-1a, as the web game rolls it): the same all night,
## different the next.
static func roll(night: int, group: String) -> float:
	var h := 2166136261
	for b: int in ("%d:%s" % [night, group]).to_utf8_buffer():
		h = ((h ^ b) * 16777619) & 0xffffffff
	return float(h % 10000) / 10000.0


## `slots` are night_spawns rows; `at` is the hero in the web map's own coordinates (the slots'); `active`
## is key -> fighting for the slots standing now; `died` is key -> when its foe died, in the same seconds
## as `now`; `rolled` answers a group's 0..1 for tonight. Answers {wake: [slot], rest: [key]}.
static func plan(slots: Array, hour: float, zone: String, at: Vector2, now: float,
		active: Dictionary, died: Dictionary, rolled: Callable) -> Dictionary:
	var rules: Dictionary = GameData.table("night").director
	var wake_min := float(rules.WAKE_MIN)
	var wake_max := float(rules.WAKE_MAX)
	var rest_at := float(rules.REST_AT)
	var rest: Array[String] = []
	var by_key := {}
	for s: Dictionary in slots:
		by_key[s.key] = s
	var count := 0
	var elites := 0
	for key: String in active:
		if not by_key.has(key):
			continue
		var s: Dictionary = by_key[key]
		var far: bool = s.zone != zone or Vector2(s.x, s.z).distance_to(at) > rest_at
		if not active[key] and (far or not _awake(s, hour)):
			rest.append(key)
			continue
		if s.zone == zone:
			count += 1
			if s.get("elite", false):
				elites += 1
	# the groups that could wake, nearest first
	var groups := {}
	for s: Dictionary in slots:
		if s.zone != zone or not _awake(s, hour):
			continue
		if not groups.has(s.group):
			groups[s.group] = []
		groups[s.group].append(s)
	var order: Array = []
	for id: String in groups:
		var list: Array = groups[id]
		var centre := Vector2.ZERO
		for s: Dictionary in list:
			centre += Vector2(s.x, s.z)
		centre /= list.size()
		var d := centre.distance_to(at)
		if d >= wake_min and d <= wake_max:
			order.append({"id": id, "list": list, "d": d})
	order.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.d < b.d)
	var wake: Array = []
	for o: Dictionary in order:
		var list: Array = o.list
		var first: Dictionary = list[0]
		if first.has("chance") and float(rolled.call(o.id)) >= float(first.chance):
			continue
		var ready: Array = list.filter(func(s: Dictionary) -> bool:
			return not active.has(s.key) and not _rested(s.key, died, now, float(rules.REST)))
		if ready.is_empty():
			continue
		# nothing wakes within WAKE_MIN of the hero, even inside a group that is far enough as a whole
		var clear: Array = ready.filter(func(s: Dictionary) -> bool:
			return Vector2(s.x, s.z).distance_to(at) >= wake_min)
		if clear.size() < ready.size():
			continue
		if first.get("elite", false) and elites >= int(rules.MAX_ELITE):
			continue
		if count + clear.size() > int(rules.MAX_ACTIVE):
			continue
		wake.append_array(clear)
		count += clear.size()
		if first.get("elite", false):
			elites += 1
	return {"wake": wake, "rest": rest}


static func _awake(s: Dictionary, hour: float) -> bool:
	return s.when == "always" or is_night(hour)


static func _rested(key: String, died: Dictionary, now: float, rest: float) -> bool:
	return died.has(key) and now - float(died[key]) < rest
