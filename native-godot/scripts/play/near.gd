extends Node
## Autoload. What X would do here. Anything in the land that can be used puts itself in once; the nearest in reach and in
## front shows its words, and X runs it. Looked through a few times a second, not every frame.

signal prompt(text: String)

class Thing:
	var id := ""
	var at := Vector3.ZERO
	var reach := 2.6
	## The words shown, or a Callable that gives them: "" hides it for now.
	var words: Variant = ""
	var act := Callable()
	## Higher wins over a nearer one: a person over the bench they stand at.
	var weight := 0.0
	## Follows this node instead of standing at `at`.
	var on: Node3D

	func text() -> String:
		return words.call() if words is Callable else words

	func spot() -> Vector3:
		return on.global_position if is_instance_valid(on) else at

const EVERY := 0.1

var chosen: Thing
var _things: Dictionary = {}
var _since := 0.0
var _shown := ""


func put(id: String, at: Vector3, words: Variant, act: Callable, reach := 2.6, weight := 0.0, on: Node3D = null) -> Thing:
	var t := Thing.new()
	t.id = id
	t.at = at
	t.words = words
	t.act = act
	t.reach = reach
	t.weight = weight
	t.on = on
	_things[id] = t
	return t


func drop(id: String) -> void:
	_things.erase(id)


func clear() -> void:
	_things.clear()
	_choose(null)


func use() -> bool:
	look()
	if chosen == null or not chosen.act.is_valid():
		return false
	chosen.act.call()
	return true


func _process(dt: float) -> void:
	_since += dt
	if _since >= EVERY:
		_since = 0.0
		look()


func look() -> void:
	var me := Fighter.mine
	if me == null or me.dead or me.downed:
		_choose(null)
		return
	var best: Thing = null
	var score := INF
	var here := me.global_position
	var ahead := Vector3(sin(me.yaw), 0, cos(me.yaw))
	for t: Thing in _things.values():
		var to := t.spot() - here
		if absf(to.y) > 3.0:
			continue
		to.y = 0.0
		var d := to.length()
		if d > t.reach:
			continue
		var s := d - t.weight - (ahead.dot(to / d) if d > 0.3 else 1.0)
		if s < score and t.text() != "":
			score = s
			best = t
	_choose(best)


func _choose(t: Thing) -> void:
	chosen = t
	var words := t.text() if t else ""
	if words != _shown:
		_shown = words
		prompt.emit(words)
