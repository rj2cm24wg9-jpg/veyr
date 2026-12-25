class_name HeroMarks
extends RefCounted
## What a hero does often enough leaves a mark, and each mark makes them a little better at it (web/src/game/data/marks.ts).
## The realm keeps the counts; this reads them, and works the bonuses out again only when the realm's view changes.

var _give: Dictionary = {} ## effect -> bonus
var _kinds: Dictionary = {} ## foe kind -> bonus
var _last := -1.0


func _init() -> void:
	Events.view_changed.connect(_read)
	_read("all")


## 1 and a bit: how much harder a blow lands on this kind of foe.
func versus(kind: String) -> float:
	return 1.0 + float(_kinds.get(kind, 0.0))


## 1 and a bit, for "heavy", "bow", "ember"...
func bonus(effect: String) -> float:
	return 1.0 + float(_give.get(effect, 0.0))


## The bare share, for what gets cheaper or wider: "roll", "sprint", "guard", "parry".
func share(effect: String) -> float:
	return float(_give.get(effect, 0.0))


## Tells the realm of a deed only this machine saw: "parry", "dodge", "burn" or "arrow".
func note(what: String) -> void:
	var now := Game.hero.clock if Game.hero else 0.0
	if now - _last < 0.4:
		return
	_last = now
	Game.ask("mark_note", {"what": what})


static func def(id: String) -> Dictionary:
	for m: Dictionary in Moves.table().marks:
		if m.id == id:
			return m
	return {}


static func count(m: Dictionary) -> int:
	var kept: Variant = Game.view.get("marks", {})
	var marks: Dictionary = kept if kept is Dictionary else {}
	if m.src is Dictionary:
		var kills: Dictionary = marks.get("k", Game.view.get("kill_counts", {}))
		var n := 0
		for k: String in m.src.kills:
			n += int(kills.get(k, 0))
		return n
	if m.src == "bosses":
		return GameData.bosses.values().filter(func(b: Dictionary) -> bool: return Game.has_flag(str(b.get("flag", "")))).size()
	if m.src == "zones":
		return (marks.get("z", []) as Array).size()
	return int(marks.get(m.src, 0))


func _read(_what: String) -> void:
	_give.clear()
	_kinds.clear()
	for m: Dictionary in Moves.table().marks:
		var n := count(m)
		var rank := 0
		for at: float in m.at:
			rank += 1 if n >= int(at) else 0
		if rank == 0:
			continue
		var by := float(m.give[rank - 1])
		_give[m.effect] = by
		if m.src is Dictionary:
			for k: String in m.src.kills:
				_kinds[k] = by
