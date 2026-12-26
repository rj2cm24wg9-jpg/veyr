extends RefCounted
## The spoil tub (web/src/game/world/seam-sound.ts): iron wheels over the rail joints, rock landing in planks, and the
## box going over at the tip. Make one for each tub and feed it what the tub does; all of it sounds from the tub.

const JOINT := 1.7
const SLEEPER := 0.42
const AXLE := 0.42
## When each stone of the load comes down, seconds from the start of the tip.
const STONES: Array[float] = [0.86, 1.0, 1.09, 1.15, 1.22, 1.27, 1.33, 1.41, 1.5, 1.62, 1.79, 2.02]
## The speed and fill the wheel cues were rendered at.
const WAY0 := 3.0 / 5.5
const FULL0 := 0.5

var at := Vector3.ZERO
var _fast := 0.0


func _passed(was: float, to: float, gap: float, off := 0.0) -> bool:
	return floori((was + off) / gap) != floori((to + off) / gap)


func _knock(surface: String, vol: float) -> void:
	Sound.step(surface, at + Vector3(0.0, 0.5, 0.0), false, vol)


## It went from `was` to `to` metres along the rail and is doing `v`; `full` 0 empty to 1.
func roll(was: float, to: float, v: float, full: float) -> void:
	var speed := absf(v)
	var braked := _fast > 1.2 and speed < 0.9
	_fast = 0.0 if braked else maxf(speed, _fast)
	var way := minf(1.0, speed / 5.5)
	if _passed(was, to, SLEEPER):
		var vol := (0.34 + 0.56 * way) * (1.0 + 0.35 * full) / ((0.34 + 0.56 * WAY0) * (1.0 + 0.35 * FULL0))
		Sound.play(&"tub_rumble", at, vol, (190.0 + 190.0 * way - 70.0 * full) / (190.0 + 190.0 * WAY0 - 70.0 * FULL0))
		if full > 0.3:
			Sound.play(&"tub_hum", at, full * (0.2 + 0.8 * way) / (FULL0 * (0.2 + 0.8 * WAY0)), (58.0 - 12.0 * full) / (58.0 - 12.0 * FULL0))
	for axle: float in [-AXLE, AXLE]:
		if _passed(was, to, JOINT, axle):
			Sound.play(&"tub_joint", at, (0.12 + 0.1 * way) / (0.12 + 0.1 * WAY0), (470.0 - 110.0 * full + axle * 60.0) / (470.0 - 110.0 * FULL0))
	if braked:
		Sound.play(&"tub_brake", at)


## Somebody steps up on the tail board, or down from it.
func foot(surface: String) -> void:
	_knock(surface, 0.9)


## A load comes down in the box, the `nth` in it: on bare planks first, then more and more on stone.
func land(nth: int) -> void:
	_knock("wood", 1.4 - 0.18 * nth)
	_knock("stone", 0.6 + 0.16 * nth)
	Sound.play(&"tub_land", at, 1.0, (146.0 - 12.0 * nth) / 134.0)


## The tip went on from `was` seconds to `to`.
func tip(was: float, to: float) -> void:
	if _at(was, to, 0.35):
		Sound.play(&"tub_hinge", at)
	if _at(was, to, 0.86):
		Sound.play(&"tub_slide", at)
	for i in STONES.size():
		if _at(was, to, STONES[i]):
			_knock("stone", 0.8 + 0.7 * fmod(i * 0.618, 1.0))
	if _at(was, to, 1.15):
		_knock("wood", 1.6)
		Sound.play(&"tub_tip", at)
	if _at(was, to, 2.9):
		# down on its frame again, empty
		_knock("wood", 1.3)
		Sound.play(&"tub_frame", at)


func _at(was: float, to: float, t: float) -> bool:
	return was < t and to >= t
