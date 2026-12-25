class_name HeroFeel
extends Node
## How a blow feels: the world holds still for a few hundredths of a second, the camera is kicked and the controller
## shakes. Runs in real time, also while the game is paused, so a held moment can never stick.

const LONGEST := 0.12
const SLOW := 0.08
const CLEAN := 0.35 ## how slowly the world goes after a clean roll
const CLEAN_FOR := 0.45
const FAR := 14.0 ## metres at which somebody else's blow is no longer felt

var hero: Hero
var shake := 0.0
## camera offset for this frame, metres
var offset := Vector2.ZERO
var dip := 0.0

var _ticks := 0
var _drift := 0 ## frames left of the slow moment after a clean roll
var _clock := 0.0
## true while the hero's own blow is being told, which is answered where it lands
var mine := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Events.impact.connect(_on_impact)


func _exit_tree() -> void:
	_ticks = 0
	Engine.time_scale = 1.0


func held() -> bool:
	return _ticks > 0


## Holds the moment. Never in a shared world: the others' time runs on.
func hold(seconds: float) -> void:
	if Game.online or seconds <= 0.0:
		return
	_ticks = maxi(_ticks, roundi(minf(seconds, LONGEST) * Engine.physics_ticks_per_second))
	Engine.time_scale = SLOW


## A blow rolled through: a slow half second to answer it in.
func clean_roll() -> void:
	if Game.online:
		return
	_drift = roundi(CLEAN_FOR * Engine.physics_ticks_per_second)
	Engine.time_scale = CLEAN


func kick(strength: float) -> void:
	shake = maxf(shake, strength * Settings.num("camera_shake") / 100.0)


## A blow of the hero's own, given or taken: told to everybody, answered here once.
func blow(weight: float, at: Vector3, stop: float, strength: float) -> void:
	hold(stop)
	kick(strength)
	mine = true
	Events.impact.emit(weight, at)
	mine = false


## Feet meeting the ground after a fall.
func land(speed: float) -> void:
	var w := clampf((speed - 5.0) / 12.0, 0.0, 1.0)
	dip = 0.1 + 0.25 * w
	Pad.rumble(0.15 + 0.65 * w, 0.2 * w, 0.08 + 0.12 * w)
	if w > 0.3:
		blow(w * 0.6, hero.global_position, 0.0, 0.12 * w)


func _on_impact(weight: float, at: Vector3) -> void:
	if mine or hero == null:
		return
	var near := 1.0 - hero.global_position.distance_to(at) / FAR
	if near > 0.0:
		kick(0.3 * weight * near)
		Pad.rumble(0.7 * weight * near, 0.3 * weight * near, 0.12)


func _physics_process(_dt: float) -> void:
	var real := 1.0 / Engine.physics_ticks_per_second
	if _ticks > 0:
		_ticks -= 1
		if _ticks == 0:
			Engine.time_scale = CLEAN if _drift > 0 else 1.0
	elif _drift > 0:
		_drift -= 1
		if _drift == 0:
			Engine.time_scale = 1.0
	_clock += real
	shake = maxf(0.0, shake - real * 1.6)
	dip = move_toward(dip, 0.0, real * 1.4)
	offset = Vector2(sin(_clock * 71.0) + sin(_clock * 43.0), sin(_clock * 59.0 + 1.0) + sin(_clock * 37.0)) * shake * 0.16
