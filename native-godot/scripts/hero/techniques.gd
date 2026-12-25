class_name Techniques
extends Node
## The Techniques the March opens to a hero who already fights that way, and the few held in focus. Numbers, names and
## needs are the web game's (data/disciplines.ts, systems/techniques.ts); the menus read list() and call toggle().

var focus: Array[String] = []
## what this device has been told of the hero's deeds, until the next answer of the realm
var _rush := -1.0
var _kindled := -1.0
var _slip := -1.0
var _stood := -INF
var _all: Dictionary = {}
var _tech: Dictionary


func _ready() -> void:
	_tech = Moves.table().tech
	for t: Dictionary in Moves.table().techniques:
		_all[t.id] = t
	Game.hero.techniques = self
	Events.foe_fell.connect(func(_f: Node3D) -> void:
		if has("bloodrush"):
			_rush = _now() + float(_tech.rushWindow))
	Events.hero_struck.connect(_on_hero_struck)
	Events.hero_rose.connect(func() -> void: _rush = -1.0; _kindled = -1.0; _slip = -1.0)


func has(id: String) -> bool:
	return focus.has(id)


# ------------------------------------------------------------------ choosing

func slots() -> int:
	var n := 0
	for l: float in Moves.table().focusLevels:
		if Game.level() >= int(l):
			n += 1
	return n


func open(id: String) -> bool:
	return _all.has(id) and needs(id) == ""


## What still stands between the hero and a Technique, in words; "" once it is open.
func needs(id: String) -> String:
	var t: Dictionary = _all[id]
	var out: PackedStringArray = []
	if Game.level() < int(t.level):
		out.append("Level %d" % int(t.level))
	var m := HeroMarks.def(t.mark)
	var have := HeroMarks.count(m)
	var want := int(m.at[int(t.rank) - 1])
	if have < want:
		out.append("%s %s (%d/%d)" % [m.name, ["", "I", "II", "III"][int(t.rank)], have, want])
	return " · ".join(out)


## Puts a Technique in focus or takes it out. Says why when it cannot.
func toggle(id: String) -> bool:
	if hero_fighting():
		Game.say("Not in the middle of a fight.", "bad")
		return false
	if focus.has(id):
		focus.erase(id)
		return true
	if not _all.has(id) or not open(id):
		return false
	if focus.size() >= slots():
		Game.say("Your focus is full. Let one go first.", "bad")
		return false
	focus.append(id)
	return true


## For the menus: [{id, name, text, discipline, open, focused, needs}]
func list() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for id: String in _all:
		var why := needs(id)
		out.append({"id": id, "name": _all[id].name, "text": _all[id].text, "discipline": _all[id].discipline, "open": why == "", "focused": focus.has(id), "needs": why})
	return out


func hero_fighting() -> bool:
	return Game.hero != null and Game.hero.fighting > 0.0


# ------------------------------------------------------------------ in a fight

func rush() -> bool:
	return has("bloodrush") and _now() <= _rush


func arc_mul(slot: String) -> float:
	return float(_tech.reapArc) if slot == "light3" and has("reaping") else 1.0


func reach_add(slot: String) -> float:
	return float(_tech.reapReach) if slot == "light3" and has("reaping") else 0.0


func speed_mul() -> float:
	return float(_tech.slipSpeed) if has("slipstream") and _now() <= _slip else 1.0


## A swing of the hero's own connected.
func landed(first: Node3D) -> void:
	_rush = -1.0
	if first and has("kindled") and _now() <= _kindled:
		_kindled = -1.0
		_burst(first.global_position, float(_tech.kindleRadius), Ember.damage() * float(_tech.kindleShare))


## An Ember left the hand.
func cast() -> void:
	if has("kindled"):
		_kindled = _now() + float(_tech.kindleWindow)


## The blow that should have killed leaves one health and a breath of safety, once in a long while.
func last_stand(hp: float, n: int) -> int:
	if not has("laststand") or hp <= 1.0 or n < hp or _now() < _stood + float(_tech.standCooldown):
		return n
	_stood = _now()
	Game.hero.safe = float(_tech.standSafe)
	Game.say("Last Stand. Not this time. On your feet.", "good")
	return int(hp) - 1


func _on_hero_struck(_n: int, how: String, _from: Vector3) -> void:
	var h := Game.hero
	if how == "parry" and has("shockguard"):
		for f in Game.foes:
			if HeroAim.fights(f) and f.has_method(&"stagger") and f.global_position.distance_to(h.global_position) < float(_tech.shockRadius) + HeroAim.girth(f):
				f.call(&"stagger", float(_tech.shockStagger))
	elif how == "dodge":
		if has("slipstream"):
			_slip = _now() + float(_tech.slipWindow)
			h.stamina = minf(h.max_stamina(), h.stamina + Hero.DODGE_COST)
		if has("cinderstep"):
			_burst(h.global_position, float(_tech.cinderRadius), float(_tech.cinderDamage))


## Fire round a place, on every foe in it.
func _burst(at: Vector3, r: float, n: float) -> void:
	Ember.flash(at + Vector3.UP, r)
	for f: Node3D in Game.foes.duplicate():
		if HeroAim.fights(f) and f.global_position.distance_to(at) < r + HeroAim.girth(f):
			Game.hero.arms.land_on(f, 1.0, "light1", maxi(1, roundi(n)))


func _now() -> float:
	return Game.hero.clock if Game.hero else 0.0


func to_data() -> Dictionary:
	return {"focus": focus}


func from_data(d: Dictionary) -> void:
	focus.clear()
	for id: Variant in d.get("focus", []):
		if id is String and _all.has(id) and open(id) and not focus.has(id) and focus.size() < slots():
			focus.append(id)
