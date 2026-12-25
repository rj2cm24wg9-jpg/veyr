class_name FoeSound
extends Node
## What one SliceFoe sounds like, from where it stands: its cry when it sees the hero, the snarl before a blow, the
## swing, its steps, a wound, and its fall, which the web game leaves silent. It is a child of the foe and only reads it.
## (foes/foe.gd makes its own.)

## A body reaches the ground this long after it falls (combat/foe.gd).
const FALLS := 0.45
## On a guest's console our own blow is heard at once; the host's word on it comes within this long.
const ANSWER := 0.5

var foe: SliceFoe

var _feet: VillageSound.Feet
var _state := SliceFoe.IDLE
var _hp := 0.0
var _most := 0.0
var _struck := false
var _answer := 0.0
var _down := 0.0


func _ready() -> void:
	foe = get_parent()
	var main := foe.get_parent() as Main
	_feet = VillageSound.Feet.new("foe:%d" % foe.get_instance_id(), main.world if main else null)
	_state = foe.state
	_hp = foe.hp
	_most = foe.max_hp
	foe.asked.connect(func(_foe: SliceFoe, _damage: int, _from: Vector3) -> void:
		_struck = true)


func _exit_tree() -> void:
	Sound.forget(_feet.id)


func _process(dt: float) -> void:
	var at := foe.global_position
	var mouth := at + Vector3.UP * float(foe._def.height) * 0.8
	_answer -= dt
	# a boss has less health again when a friend leaves: that is no wound
	var told := foe.hp < _hp and is_equal_approx(foe.max_hp, _most)
	if _struck or told and _answer <= 0.0:
		_wound(mouth)
	if _struck:
		_answer = ANSWER
	elif told:
		_answer = 0.0
	_struck = false
	_hp = foe.hp
	_most = foe.max_hp
	if foe.state != _state:
		if foe.kind == "cookie":
			_cookie(at, mouth)
		else:
			_goblin(at, mouth)
		_state = foe.state
	if foe.alive():
		# one that the host moves never touches the ground here
		_feet.go(at, foe.puppet or foe.is_on_floor(), 1.3 if foe.kind == "cookie" else 0.7)
	elif _down < FALLS:
		_down += dt
		if _down >= FALLS:
			Sound.play(&"thud", at, 1.0 if foe.kind == "cookie" else 0.6, 0.85 if foe.kind == "cookie" else 1.25)


func _wound(mouth: Vector3) -> void:
	if Sound.since(&"burn") > 0.1: # the ember has a sound of its own
		Sound.hit(false, mouth)
	if foe.kind == "cookie" and foe.alive():
		Sound.play(&"clack", mouth)


func _goblin(at: Vector3, mouth: Vector3) -> void:
	match foe.state:
		SliceFoe.CHASE:
			if _state == SliceFoe.IDLE:
				Sound.cry("shriek", mouth)
		SliceFoe.TELL:
			Sound.play(&"growl", mouth, 0.7, 1.5)
		SliceFoe.STRIKE:
			Sound.swing(false, at + Vector3.UP * 0.8)
		SliceFoe.DEAD:
			Sound.play(&"shriek", mouth, 0.8, 0.72)


## A toy: she rings, squeaks and knocks, and nothing about her breathes.
func _cookie(at: Vector3, mouth: Vector3) -> void:
	match foe.state:
		SliceFoe.CHASE:
			if _state == SliceFoe.IDLE:
				Sound.bell(0.2, 660.0, mouth)
				Sound.play(&"squeak", mouth)
		SliceFoe.TELL:
			Sound.play(&"squeak", mouth, 1.0, 0.9)
			Sound.play(&"charge", mouth, 0.8, 1.25)
		SliceFoe.STRIKE:
			Sound.swing(true, mouth)
			Sound.play(&"thud", at + foe._look * 1.5, 0.7)
		SliceFoe.DEAD:
			Sound.play(&"squeak", mouth, 1.0, 0.55)
			Sound.bell(0.2, 523.0, mouth)
