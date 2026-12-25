class_name NightWatch
## Which of the night's own stand in the world (web/src/game/systems/night/director.ts). A group wakes whole, after dusk (or
## at any hour in a cave), some way off and never beside you; a zone holds only so many; one that fell rests a while.


static func is_night(hour: float) -> bool:
	return hour >= 20.5 or hour < 5.5


## Dusk begins a new night, so the small hours belong to the evening before.
static func night_of(day: int, hour: float) -> int:
	return day - 1 if hour < 5.5 else day


## 0 to 1, the same for a group all night and another the next (FNV-1a, as the web game rolls it).
static func roll(night: int, group: String) -> float:
	var h := 2166136261
	for c in ("%d:%s" % [night, group]).to_ascii_buffer():
		h = ((h ^ c) * 16777619) & 0xffffffff
	return (h % 10000) / 10000.0


## `standing` is key -> is it fighting; `resting` holds the keys of the fallen not yet rested. Answers {wake: [slots], rest: [keys]}.
static func plan(slots: Array, at: Vector2, day: int, hour: float, standing: Dictionary, resting: Dictionary) -> Dictionary:
	var rule: Dictionary = GameData.table("mobs").director
	var wake: Array = []
	var rest: Array = []
	var groups: Dictionary = {}
	var count := 0
	var elites := 0
	for s: Dictionary in slots:
		var up: bool = s.when == "always" or is_night(hour)
		if standing.has(s.key):
			if not standing[s.key] and (not up or Vector2(s.x, s.z).distance_to(at) > float(rule.restAt)):
				rest.append(s.key)
				continue
			count += 1
			elites += 1 if s.get("elite", false) else 0
		if up:
			if not groups.has(s.group):
				groups[s.group] = []
			groups[s.group].append(s)
	var near: Array = []
	for g: String in groups:
		var mid := Vector2.ZERO
		for s: Dictionary in groups[g]:
			mid += Vector2(s.x, s.z) / groups[g].size()
		var far := mid.distance_to(at)
		if far >= float(rule.wakeMin) and far <= float(rule.wakeMax):
			near.append([far, g])
	near.sort()
	for n: Array in near:
		var all: Array = groups[n[1]]
		if all[0].has("chance") and roll(night_of(day, hour), n[1]) >= float(all[0].chance):
			continue
		var ready := all.filter(func(s: Dictionary) -> bool: return not standing.has(s.key) and not resting.has(s.key))
		var elite: bool = all[0].get("elite", false)
		if ready.is_empty() or (elite and elites >= int(rule.elites)) or count + ready.size() > int(rule.most):
			continue
		if ready.any(func(s: Dictionary) -> bool: return Vector2(s.x, s.z).distance_to(at) < float(rule.wakeMin)):
			continue
		wake.append_array(ready)
		count += ready.size()
		elites += 1 if elite else 0
	return {"wake": wake, "rest": rest}
