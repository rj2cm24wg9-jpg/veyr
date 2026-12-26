class_name NetTrail
extends RefCounted
## Where somebody on another console was, a moment ago. What is drawn runs a little behind what arrives, so there is nearly
## always a place on either side to move between, and a late packet is not seen. How far behind follows from how often
## word comes, as in the web game (web/src/game/play/remote.ts).

const LATE := 1.6 ## times the usual gap between two reports
const LEAST := 0.11
const MOST := 0.45
const JUMP := 12.0 ## further than this between two reports is no walk: a fall home, a revival
const KEEP := 24

var last := Vector3.ZERO

var _gap := 0.066
var _at: Array[float] = []
var _pos: Array[Vector3] = []
var _yaw: Array[float] = []


func add(now: float, pos: Vector3, yaw: float) -> void:
	if not _at.is_empty():
		_gap += (minf(0.4, now - _at[-1]) - _gap) * 0.2
	if not _pos.is_empty() and _pos[-1].distance_to(pos) > JUMP:
		clear()
	last = pos
	_at.append(now)
	_pos.append(pos)
	_yaw.append(yaw)
	if _at.size() > KEEP:
		_at.pop_front()
		_pos.pop_front()
		_yaw.pop_front()


func clear() -> void:
	_at.clear()
	_pos.clear()
	_yaw.clear()


func is_empty() -> bool:
	return _at.is_empty()


## How many seconds behind the newest word it is drawn.
func late() -> float:
	return clampf(_gap * LATE, LEAST, MOST)


## {pos, yaw} as it stood late() seconds before `now`.
func where(now: float) -> Dictionary:
	var t := now - late()
	for i in range(_at.size() - 1, -1, -1):
		if _at[i] <= t:
			if i == _at.size() - 1:
				break
			var part := (t - _at[i]) / maxf(0.0001, _at[i + 1] - _at[i])
			return {"pos": _pos[i].lerp(_pos[i + 1], part), "yaw": lerp_angle(_yaw[i], _yaw[i + 1], part)}
	return {"pos": _pos[0], "yaw": _yaw[0]} if t < _at[0] else {"pos": _pos[-1], "yaw": _yaw[-1]}
