class_name Survival
extends Node
## Hunger and healing, as web/src/game/systems/hunger.ts has them: the meter falls slowly, faster in a fight; a full
## stomach mends wounds, an empty one opens them, though never to death. Meals fill it (WorldRules).

const REGEN := 2.0 ## health a second, out of a fight, when satisfied
const STRUCK := 4.0 ## seconds a blow taken keeps the fight on
const STRIKING := 3.0 ## and one given
const WAIT := 6.0 ## seconds after a wound, or after coming back to a journey, before anything mends
const KEEP_EVERY := 10.0

var food := 100.0
var state: Dictionary = {}

var _rules: Dictionary = {}
var _sent := 100.0
var _fight := 0.0
var _wait := 0.0
var _since := 0.0


func _ready() -> void:
	_rules = GameData.table("world").hunger
	food = float(Play.view.get("food", 100.0))
	_sent = food
	state = state_at(food)
	Events.view_changed.connect(_on_view)
	Events.hero_struck.connect(func(_n: int, _how: String, _from: Vector3) -> void:
		_fight = STRUCK
		_wait = WAIT)
	Events.foe_struck.connect(func(_f: Node3D, _n: int, _how: String, _at: Vector3) -> void: _fight = maxf(_fight, STRIKING))
	Events.hero_rose.connect(_on_rose)
	Tick.add(self, 2.0)


func state_at(n: float) -> Dictionary:
	for s: Dictionary in _rules.states:
		if n >= s.from:
			return s
	return _rules.states[-1]


func fighting() -> bool:
	return _fight > 0.0


## What a stomach in this state does to breath coming back: 1.1 well fed, 0.7 starving.
func breath() -> float:
	return float(state.get("stamRegen", 1.0))


func think(dt: float) -> void:
	var h := Play.hero
	if not Play.playing or h == null or h.hp <= 0.0 or get_tree().paused:
		return
	_fight = maxf(0.0, _fight - dt)
	_wait = maxf(0.0, _wait - dt)
	food = maxf(0.0, food - float(_rules.drain) / 60.0 * (float(_rules.combat) if fighting() else 1.0) * dt)
	_tell()
	var top := h.max_hp()
	if state.bleed > 0.0:
		var least: float = top * float(_rules.floor)
		if h.hp > least:
			h.hp = maxf(least, h.hp - float(state.bleed) * dt)
	elif not fighting() and _wait <= 0.0 and h.hp < top:
		h.hp = minf(top, h.hp + REGEN * float(state.hpRegen) * dt)
	_since += dt
	if _since >= KEEP_EVERY:
		_since = 0.0
		_keep()


func _keep() -> void:
	_sent = food
	Play.ask("save_health", {"hp": Play.hero.hp, "food": food})


## Shows the meter as it is now, and says so when hunger changes its name for the worse.
func _tell() -> void:
	Play.view["food"] = food
	var s := state_at(food)
	if s.id != state.id:
		var worse: bool = s.from < state.from
		state = s
		if worse and s.id == "hungry":
			Play.say("Hungry. Eat something.")
		elif worse and s.id == "starving":
			Play.say("Starving. Your wounds will not close until you eat.", "bad")


## The realm has answered: what it added since we last told it is a meal.
func _on_view(_what: String) -> void:
	var theirs := float(Play.view.get("food", food))
	if absf(theirs - _sent) > 0.01 and theirs != food:
		food = clampf(food + theirs - _sent, 0.0, 100.0)
	_sent = theirs
	var meal := WorldRules.meal
	_tell()
	if not meal.is_empty():
		WorldRules.meal = {}
		var words := "Ate %s." % GameData.item(meal.id).name
		if meal.healed > 0:
			words += " +%d health." % meal.healed
		Play.say("%s %s." % [words, state.name], "good")


func _on_rose() -> void:
	food = maxf(food, float(_rules.wake))
	_fight = 0.0
	_keep()


func to_data() -> Dictionary:
	return {"food": food}


func from_data(d: Dictionary) -> void:
	food = clampf(float(d.get("food", food)), 0.0, 100.0)
	state = state_at(food)
	_wait = WAIT
	_keep()
