class_name DetailGovernor
extends RefCounted
## Lowers the land's detail when frames stay late, and tries more again after a calm spell. Perf already shrinks the
## picture for a busy graphics card; this is for what that cannot mend, so it waits until the picture has had its turn.

const STEPS: Array[float] = [1.0, 0.8, 0.62]
const LATE := 1.12 ## of a frame's time; a screen locked to its refresh always sits near 1
const DOWN_AFTER := 1.5
const UP_AFTER := 12.0
const LONGEST_WAIT := 192.0

var step := 0
var _mean := 0.0
var _late := 0.0
var _calm := 0.0
var _wait := UP_AFTER
var _trying := false


func detail() -> float:
	return STEPS[step]


## One frame. True when the detail has just changed.
func feed(ms: float, budget: float, picture_has_room: bool) -> bool:
	# one long frame is a hitch, not a trend
	ms = minf(ms, budget * 3.0)
	_mean = ms if _mean <= 0.0 else lerpf(_mean, ms, 0.05)
	var late := _mean > budget * LATE
	_late = _late + ms / 1000.0 if late and not picture_has_room else 0.0
	_calm = 0.0 if late else _calm + ms / 1000.0
	if _late > DOWN_AFTER and step < STEPS.size() - 1:
		# more detail was tried and did not hold: wait twice as long before the next try
		_wait = minf(_wait * 2.0, LONGEST_WAIT) if _trying else UP_AFTER
		_trying = false
		return _go(step + 1)
	if _calm > _wait and step > 0:
		_trying = true
		return _go(step - 1)
	return false


func _go(to: int) -> bool:
	step = to
	_mean = 0.0
	_late = 0.0
	_calm = 0.0
	return true
