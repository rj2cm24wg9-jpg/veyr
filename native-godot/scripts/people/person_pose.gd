class_name PersonPose
extends SkeletonModifier3D
## What a person does on top of standing and walking: a blow, a raised guard, a dodge. The legs go on walking under it,
## and take part once they stand still. It also turns the legs to where the feet go while the chest looks elsewhere, and
## carries the body softly from any pose to the next. Nothing of it runs while there is nothing to do.

## the tracks of every baked move (tools/heroes/bake.gd): a turn for each joint, the hips' place, then place and turn of the
## three things held
const JOINTS := 54
const HELD := 3
const HIPS := 0
## how far into a heavy blow, of the way to its strike, the weapon is highest
const WOUND := 0.42

## a held stance over the walk ("guard", "charge") and how much of it shows
var stance: Animation
var raised := 0.0
## one move from its beginning to its end
var move: Animation
var at := 0.0
var whole := false ## the move takes the legs along even while walking
## 0 while walking, 1 standing still: how much of the legs belongs to what the arms do
var still := 1.0
## how far the legs are turned from where the chest looks, radians
var turn := 0.0

## what a guard has gone through (poseHuman in the browser game's rig.ts), 0 to 1 each: how near it is to breaking, the shield
## throwing a parried blow aside, the weapon drawn back to answer it, and how far open a broken guard has thrown them
var strain := 0.0
var sweep := 0.0
var answer := 0.0
var open := 0.0
## the blow whose wind-up draws the weapon back, and whether that takes both arms
var drawn: Animation
var both := false

var _parents := PackedInt32Array()
var _right := PackedByteArray()
var _head := 0
var _arm_l := 0
var _arm_r := 0
var _time := 0.0
var _spine := 1
var _upper := PackedByteArray()
var _shown: Array[Quaternion] = []
var _place := PackedVector3Array()
var _from: Array[Quaternion] = []
var _from_place := PackedVector3Array()
var _left := 0.0
var _long := 1.0
var _was := false


func know(data: PersonData) -> void:
	var n := JOINTS + HELD
	_spine = data.joints.find("Spine")
	_parents = data.parents
	_head = data.joints.find("Head")
	_arm_l = data.joints.find("LeftArm")
	_arm_r = data.joints.find("RightArm")
	var shoulder := data.joints.find("RightShoulder")
	_right.resize(n)
	_upper.resize(n)
	for i: int in n:
		var up := i
		while up > 0 and up != _spine:
			up = data.parents[up]
		_upper[i] = 1 if up == _spine else 0
		up = i
		while up > 0 and up != shoulder:
			up = data.parents[up]
		_right[i] = 1 if up == shoulder else 0
	_shown.resize(n)
	_from.resize(n)
	_place.resize(1 + HELD)
	_from_place.resize(1 + HELD)
	_was = false


## Whatever comes next grows out of how the body stands now, over this many seconds.
func ease_over(seconds: float) -> void:
	var s := get_skeleton()
	if s == null or _upper.is_empty():
		return
	for i: int in JOINTS + HELD:
		_from[i] = _shown[i] if _was else s.get_bone_pose_rotation(i)
	for i: int in 1 + HELD:
		_from_place[i] = _place[i] if _was else s.get_bone_pose_position(_bone(i))
	_left = seconds
	_long = seconds


func busy() -> bool:
	return move != null or (stance != null and raised > 0.0) or _left > 0.0 or absf(turn) > 0.002 or _braced()


func _braced() -> bool:
	return strain + sweep + answer + open > 0.001


func _bone(place: int) -> int:
	return HIPS if place == 0 else JOINTS + place - 1


func _process_modification_with_delta(dt: float) -> void:
	_was = busy()
	if not _was:
		return
	var s := get_skeleton()
	_time += dt
	for i: int in JOINTS + HELD:
		_shown[i] = s.get_bone_pose_rotation(i)
	for i: int in 1 + HELD:
		_place[i] = s.get_bone_pose_position(_bone(i))
	if stance != null and raised > 0.0:
		_lay(stance, fmod(_time, stance.length), raised, still)
	if answer > 0.001 and move == null and drawn != null:
		if both:
			_lay(drawn, _wound(), answer, 0.0)
		else:
			_draw_back()
	if move != null:
		var main := float(move.get_meta(&"seconds", move.length))
		var k := 1.0 if at <= main or move.length <= main else 1.0 - (at - main) / (move.length - main)
		_lay(move, minf(at, move.length), clampf(k, 0.0, 1.0), 1.0 if whole else still)
	if _braced():
		_brace()
	if absf(turn) > 0.002:
		var way := Quaternion(Vector3.UP, turn)
		var chest := _shown[HIPS] * _shown[_spine]
		_shown[HIPS] = way * _shown[HIPS]
		_place[0] = way * _place[0]
		_shown[_spine] = _shown[HIPS].inverse() * chest
	if _left > 0.0:
		var k := smoothstep(0.0, 1.0, 1.0 - _left / _long)
		for i: int in JOINTS + HELD:
			_shown[i] = _from[i].slerp(_shown[i], k)
		for i: int in 1 + HELD:
			_place[i] = _from_place[i].lerp(_place[i], k)
		_left -= dt
	for i: int in JOINTS + HELD:
		s.set_bone_pose_rotation(i, _shown[i])
	for i: int in 1 + HELD:
		s.set_bone_pose_position(_bone(i), _place[i])


## Lays `much` of a move over the body; `legs`: the hips' and legs' share of that.
func _lay(a: Animation, time: float, much: float, legs: float) -> void:
	var low := much * legs
	var hips := a.rotation_track_interpolate(HIPS, time)
	var chest := (_shown[HIPS] * _shown[_spine]).slerp(hips * a.rotation_track_interpolate(_spine, time), much)
	for i: int in JOINTS:
		var k := much if _upper[i] == 1 else low
		if k >= 1.0:
			_shown[i] = a.rotation_track_interpolate(i, time)
		elif k > 0.0:
			_shown[i] = _shown[i].slerp(a.rotation_track_interpolate(i, time), k)
	_place[0] = _place[0].lerp(a.position_track_interpolate(JOINTS, time), low)
	# the chest looks where the move has it look, however the hips under it swing
	_shown[_spine] = _shown[HIPS].inverse() * chest
	for i: int in HELD:
		var track := JOINTS + 1 + i * 2
		_place[1 + i] = _place[1 + i].lerp(a.position_track_interpolate(track, time), much)
		_shown[JOINTS + i] = _shown[JOINTS + i].slerp(a.rotation_track_interpolate(track + 1, time), much)


## The weapon arm alone goes back over the shoulder; the shield stays where the guard has it.
func _draw_back() -> void:
	var time := _wound()
	for i: int in JOINTS:
		if _right[i] == 1:
			_shown[i] = _shown[i].slerp(drawn.rotation_track_interpolate(i, time), answer)
	for i: int in HELD:
		if _right[JOINTS + i] == 1:
			var track := JOINTS + 1 + i * 2
			_place[1 + i] = _place[1 + i].lerp(drawn.position_track_interpolate(track, time), answer)
			_shown[JOINTS + i] = _shown[JOINTS + i].slerp(drawn.rotation_track_interpolate(track + 1, time), answer)


func _wound() -> float:
	return float(drawn.get_meta(&"strike", 0.3)) * float(drawn.get_meta(&"seconds", drawn.length)) * WOUND


## Angles as the browser game has them, over whatever the body does.
func _brace() -> void:
	var back := 0.0 if move != null or both else answer
	_bend(_spine, Vector3(0.3 * strain + 0.12 * sweep - 0.45 * open, 0.55 * sweep - 0.5 * back + 0.35 * open, 0))
	_bend(_head, Vector3(0.2 * strain + 0.2 * open, 0, 0))
	_bend(_arm_l, Vector3(0.35 * strain - 0.65 * sweep, 0.9 * sweep + 0.7 * open, 0.9 * open))
	_bend(_arm_r, Vector3(0.4 * open, 0, -0.6 * open))


## Turns a joint, and all that hangs from it, about the body's own axes.
func _bend(joint: int, by: Vector3) -> void:
	if by.is_zero_approx():
		return
	var on := Quaternion.IDENTITY
	var up := _parents[joint]
	while up >= 0:
		on = _shown[up] * on
		up = _parents[up]
	_shown[joint] = on.inverse() * Quaternion.from_euler(by) * on * _shown[joint]
