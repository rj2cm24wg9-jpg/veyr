class_name MenuRepeat
extends RefCounted
## Holding the D-pad or a stick in a menu goes on moving, as a held key does. The engine repeats keys only, and without
## this a setting of forty steps is forty presses.

const WAIT := 0.42
const EVERY := 0.085
const WAYS: Array[StringName] = [&"ui_up", &"ui_down", &"ui_left", &"ui_right"]

var _way := &""
var _left := 0.0
## False until everything is let go: the press that opened a screen is not also a hold in it.
var _ready_to := false


func rest() -> void:
	_way = &""
	_ready_to = false


func run(view: Viewport, dt: float) -> void:
	var held := &""
	if Pad.using_pad:
		for w in WAYS:
			if Input.is_action_pressed(w):
				# two at once is a thumb rolling over: neither goes on
				held = w if held == &"" else &""
				if held == &"":
					break
	if not _ready_to:
		_ready_to = held == &""
		return
	if held != _way or held == &"":
		_way = held
		_left = WAIT
		return
	_left -= dt
	if _left > 0.0:
		return
	_left += EVERY
	# told to the menu alone: play and the input state hear nothing of it
	var e := InputEventAction.new()
	e.action = held
	e.pressed = true
	view.push_input(e)
